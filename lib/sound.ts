// Procedural UI sounds, synthesized with the Web Audio API so no audio
// assets are needed.
//
// Voiced to match the site: dark, dry and quiet, closer to a film camera
// than to a keyboard. Nothing here rings or carries a pitch you could hum —
// these sit under the page the way grain sits under the photographs.
//
// Two gestures, one sound. playTick() is a strike, for text resolving
// under the scramble. playHover() is the same strike, for arriving
// somewhere, so the page speaks with one sound throughout.

let ctx: AudioContext | null = null;
// Everything connects here; the chain behind it runs to the destination.
let bus: AudioNode | null = null;
// The master gain behind the bus, for the one sound that skips the lowpass.
let master: GainNode | null = null;

function ensureContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    ctx ??= new AudioContext();
    return ctx;
  } catch {
    return null;
  }
}

// Browsers only allow audio after the first real interaction (click or
// keypress — hover doesn't count); unlock the context on the first one so
// hover sounds are audible from then on.
if (typeof window !== "undefined") {
  const unlock = () => {
    const ac = ensureContext();
    if (ac && ac.state === "suspended") void ac.resume();
  };
  window.addEventListener("pointerdown", unlock, { once: true });
  window.addEventListener("keydown", unlock, { once: true });
}

// Sound is on by default but has to be refusable, and the choice has to
// survive a reload. Hovering a word is not a request for audio, so the mute
// is the thing that makes the rest of this defensible.
const MUTE_KEY = "sound-muted";

let muted: boolean | null = null;
// The mute lives in this module, not in React state; SoundToggle subscribes
// here (useSyncExternalStore) so its icon tracks the real value.
const muteListeners = new Set<() => void>();

export function subscribeMuted(onChange: () => void): () => void {
  muteListeners.add(onChange);
  return () => {
    muteListeners.delete(onChange);
  };
}

export function isMuted(): boolean {
  if (muted === null) {
    try {
      muted = localStorage.getItem(MUTE_KEY) === "1";
    } catch {
      // Safari throws on localStorage in private mode rather than returning
      // null; stay audible rather than taking playback down with it.
      muted = false;
    }
  }
  return muted;
}

export function setMuted(next: boolean) {
  muted = next;
  try {
    localStorage.setItem(MUTE_KEY, next ? "1" : "0");
  } catch {}
  muteListeners.forEach((onChange) => onChange());
}

function ready(): AudioContext | null {
  // Checked before ensureContext so a muted visitor never has an
  // AudioContext built for them at all.
  if (typeof window === "undefined" || isMuted()) return null;

  const ac = ensureContext();
  if (!ac) return null;
  if (ac.state !== "running") {
    // Try to recover (e.g. the tab regained focus); this one stays silent
    // but the next plays.
    void ac.resume();
    return null;
  }
  return ac;
}

function ensureBus(ac: AudioContext): AudioNode {
  if (!bus) {
    // One shared lowpass, kept below where a click lives, is what kills the
    // brittle top end; the master gain caps a dense run of overlapping sounds.
    master = ac.createGain();
    master.gain.value = 0.75;
    master.connect(ac.destination);

    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1600;
    filter.Q.value = 0.5;
    filter.connect(master);

    bus = filter;
  }
  return bus;
}

// Every sound is scheduled this far past currentTime rather than at it.
// currentTime is the start of the block the audio thread last rendered, so
// "now" is already slightly in the past by the time the graph sees the call:
// the start lands late, the first few ms of the attack ramp are skipped, and
// the sound begins at full level — a hard click, louder than intended, and
// only sometimes, depending on where in the block the call fell. A few ms of
// headroom makes every attack play whole. Too short to hear as lag.
const SCHEDULE_AHEAD_S = 0.012;

// A GainNode is born at gain 1, and the automation below only pins it to 0
// *at* the start time. When that time falls between two samples, the source
// gets one sample out before the gain catches up — one sample of noise at
// full level, which the lowpass smears into a sharp, identical click on top
// of an otherwise soft sound. Starting every envelope from 0, on a whole
// sample, closes that gap.
function silentGain(ac: AudioContext): GainNode {
  const g = ac.createGain();
  g.gain.value = 0;
  return g;
}

function startTime(ac: AudioContext): number {
  return (
    Math.ceil((ac.currentTime + SCHEDULE_AHEAD_S) * ac.sampleRate) /
    ac.sampleRate
  );
}

function makeNoise(ac: AudioContext, samples: number): AudioBuffer {
  const buf = ac.createBuffer(1, samples, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

// The scramble already sits out prefers-reduced-motion, so its ticks fall
// silent with it. Hover sounds have no such animation to hide behind and
// check for themselves, so the whole flourish stays consistent.
function motionAllowed(): boolean {
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// A gap this long counts as a new hover, so the run starts over at full level.
const PHRASE_GAP_S = 0.25;
// Ticks ease off across a run, so a resolving word settles rather than
// rattling at one level the whole way. Keep PHRASE_TICKS in step with the
// ticks a word actually fires (see TICK_INTERVAL_MS in scramble-link): set
// far above it and the run ends before the falloff has gone anywhere.
const PHRASE_TICKS = 10;
const PHRASE_FALLOFF = 0.45;
// When the main thread stalls (an image decoding, a theme swap), several
// rAF frames' worth of ticks arrive at once and would all be scheduled onto
// the same instant, stacking into one loud, smeared hit. Any tick closer
// than this to the last one is dropped instead: the word resolves a little
// quieter through the stall rather than lurching.
const MIN_TICK_GAP_S = 0.03;

let tickNoise: AudioBuffer | null = null;
// The one sound both gestures make. The hover is the tick at full level;
// the scramble's run eases it off across a word (see PHRASE_FALLOFF).
function strike(ac: AudioContext, t: number, level: number) {
  const out = ensureBus(ac);
  tickNoise ??= makeNoise(ac, 512);

  // The transient: a breath of noise, damped almost immediately. Eased in
  // rather than started cold — an instant onset is the edge the ear reads
  // as a click.
  //
  // Linear, not exponential: a ramp off a near-zero floor stays inaudible
  // most of its length then lunges at the target, which is the hard onset
  // this is trying not to have. Linear spends the whole 6ms arriving.
  const src = ac.createBufferSource();
  src.buffer = tickNoise;
  src.playbackRate.value = 0.8 + Math.random() * 0.4;

  const noiseGain = silentGain(ac);
  noiseGain.gain.setValueAtTime(0, t);
  noiseGain.gain.linearRampToValueAtTime(0.06 * level, t + 0.006);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);

  src.connect(noiseGain).connect(out);
  src.start(t);

  // The body: a low triangle, detuned a little each time so a run reads as
  // texture rather than a machine stamping. It decays before it can settle
  // into a note.
  //
  // The decay is the number that matters. Letters in a long word resolve
  // ~66ms apart, so anything ringing past that is still sounding when the
  // next tick lands and the word smears into one noise. Kept short enough to
  // leave clear air between ticks — the run should read as separate marks.
  const body = ac.createOscillator();
  body.type = "triangle";
  body.frequency.setValueAtTime(172 + Math.random() * 42, t);
  body.frequency.exponentialRampToValueAtTime(120, t + 0.04);

  const bodyGain = silentGain(ac);
  bodyGain.gain.setValueAtTime(0, t);
  bodyGain.gain.linearRampToValueAtTime(0.07 * level, t + 0.008);
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.042);

  body.connect(bodyGain).connect(out);
  body.start(t);
  body.stop(t + 0.05);
}

let step = 0;
let lastTickTime = -Infinity;

export function playTick() {
  const ac = ready();
  if (!ac) return;

  const t = startTime(ac);
  if (t - lastTickTime < MIN_TICK_GAP_S) return;

  if (t - lastTickTime > PHRASE_GAP_S) step = 0;
  lastTickTime = t;

  const level = 1 - PHRASE_FALLOFF * Math.min(step / PHRASE_TICKS, 1);
  step++;

  strike(ac, t, level);
}

// Pointers travel across a stack of links; this keeps that to one sound on
// arrival rather than one per link brushed past.
const HOVER_DEBOUNCE_S = 0.09;

let lastHoverTime = -Infinity;

export function playHover() {
  const ac = ready();
  if (!ac || !motionAllowed()) return;

  const t = startTime(ac);
  if (t - lastHoverTime < HOVER_DEBOUNCE_S) return;
  lastHoverTime = t;

  strike(ac, t, 1);
}

// Focus handler for hover-sound controls. A mouse click focuses a button in
// Chrome, which would play the hover sound a second time on top of the one
// mouseenter already played; only keyboard focus (focus-visible) is a real
// arrival.
export function playHoverOnFocus(e: { currentTarget: Element }) {
  if (e.currentTarget.matches(":focus-visible")) playHover();
}

// A camera shutter, for the photography link: the one place a sound is
// literal, and so the one recording — every synthesized attempt read as a
// tap or a blip, not a camera. The file is a CC0 shutter (OpenGameArt
// "Camera", from archive.org/details/CameraShutterSound) trimmed to just the
// click-clack. It skips the bus's lowpass, which would dull the snap, and
// goes straight to the master at a level that sits with the other sounds.
const SHUTTER_URL = "/sounds/shutter.mp3";
// Matched to the hover strike by K-weighted (BS.1770) energy, rendered
// offline: both land at the same loudness, so the shutter reads as this
// link's version of the hover sound rather than a louder one. Its peaks sit
// ~2dB under the strike's because the energy is split across two hits.
const SHUTTER_LEVEL = 0.067;

let shutterBytes: Promise<ArrayBuffer | null> | null = null;
let shutterBuffer: Promise<AudioBuffer | null> | null = null;

// Fetched ahead of the first hover (the link calls this on mount), so the
// first hover isn't the one spent waiting on the network.
export function preloadShutter() {
  if (typeof window === "undefined") return;
  shutterBytes ??= fetch(SHUTTER_URL)
    .then((r) => (r.ok ? r.arrayBuffer() : null))
    .catch(() => null);
}

function shutter(ac: AudioContext): Promise<AudioBuffer | null> {
  preloadShutter();
  shutterBuffer ??= shutterBytes!.then((bytes) =>
    // decodeAudioData detaches the buffer it's given, so hand it a copy.
    bytes ? ac.decodeAudioData(bytes.slice(0)).catch(() => null) : null,
  );
  return shutterBuffer;
}

// Shares playHover's debounce, so brushing from this icon onto its
// neighbours still makes one sound, not two.
export function playShutter() {
  const ac = ready();
  if (!ac || !motionAllowed()) return;

  const t = startTime(ac);
  if (t - lastHoverTime < HOVER_DEBOUNCE_S) return;
  lastHoverTime = t;

  void shutter(ac).then((buf) => {
    ensureBus(ac);
    if (!buf || !master) return;
    const src = ac.createBufferSource();
    src.buffer = buf;
    const g = ac.createGain();
    g.gain.value = SHUTTER_LEVEL;
    src.connect(g).connect(master);
    src.start(Math.max(t, ac.currentTime));
  });
}

export function playShutterOnFocus(e: { currentTarget: Element }) {
  if (e.currentTarget.matches(":focus-visible")) playShutter();
}
