"use client";

import { useEffect, useState } from "react";
import { ExperienceList } from "@/components/experience-list";
import { Signature } from "@/components/signature";
import { PanelVideo } from "@/components/panel-video";
import {
  ScrambleButton,
  ScrambleInline,
  UnderlineBars,
} from "@/components/scramble-link";
import { Controls } from "@/components/controls";
import { Photo } from "@/components/photo";
import { prefetchVideos, useIdle } from "@/lib/prefetch";
import { playHover, playHoverOnFocus } from "@/lib/sound";
import { TOTAL, joinVisitor, peekVisitor } from "@/lib/visitor";

import beijing from "@/public/panels/beijing.jpg";
import vancouver from "@/public/panels/vancouver.jpg";
import waterloo from "@/public/panels/waterloo-ion.jpg";
import community from "@/public/panels/community.jpg";
import ccs from "@/public/panels/ccs.jpg";
import iot from "@/public/panels/iot.jpg";
import iotDoorPoster from "@/public/panels/iot-door.jpg";

const panels = {
  beijing: {
    image: beijing,
    alt: "Crowds in front of the Forbidden City in Beijing",
  },
  vancouver: {
    image: vancouver,
    alt: "Sunset over English Bay in Vancouver, ships on the horizon",
  },
  waterloo: {
    image: waterloo,
    alt: "An ION light rail train passing through Waterloo",
  },
  iot: {
    image: iot,
    alt: "A workbench of half-disassembled smart home sensors, a breadboard, and hand tools",
  },
  smartHomes: {
    video: "/panels/iot-door.mp4",
    videoAv1: "/panels/iot-door-av1.mp4",
    poster: iotDoorPoster,
    alt: "A bedroom door swinging itself open, pulled by a motor I built and mounted at its base",
  },
  community: {
    image: community,
    alt: "Friends gathered around pool tables at a bar",
  },
  ccs: {
    image: ccs,
    alt: "Yellow chairs around a table by a window at the College for Creative Studies in Detroit",
  },
} as const;

type Panel = keyof typeof panels | "contact";
type PanelContent = (typeof panels)[keyof typeof panels];

// Landscape media hangs from the top of the column at a fixed width. Portrait
// media is pinned to the column's height instead: at 280px wide it would
// outgrow the paragraphs and shove the experience list down on hover. Going
// out of flow is what lets it match that height, since an in-flow item would
// feed its own height back into the grid row it is trying to measure against.
// Stacked below the text there is no column to match, so it just picks a
// height. h-full is load-bearing: with only top/bottom pinned, a replaced
// element keeps its intrinsic height instead of stretching. The cap keeps a
// long intro from blowing a portrait up past the landscape panels' size.
const LANDSCAPE_PANEL = "w-[280px] h-auto rounded-[2px]";
const PORTRAIT_PANEL =
  "h-[300px] w-auto rounded-[2px] lg:absolute lg:inset-y-0 lg:left-0 lg:h-full lg:max-h-[300px]";

function PanelMedia({ panel }: { panel: PanelContent }) {
  if ("video" in panel)
    return <PanelVideo {...panel} className={PORTRAIT_PANEL} />;

  const portrait = panel.image.height > panel.image.width;

  return (
    <Photo
      src={panel.image}
      alt={panel.alt}
      placeholder="blur"
      sizes={portrait ? "240px" : "280px"}
      className={portrait ? PORTRAIT_PANEL : LANDSCAPE_PANEL}
    />
  );
}

// Panels only mount on hover, so a fresh visitor pays the whole network
// round-trip at the moment of the reveal — the image pops in a beat after
// the scramble. Fetching every panel's media once the page goes idle means
// the reveal reads from cache instead. Hidden copies request the exact
// same renditions as PanelMedia (same sizes attribute and <picture>), and eager
// loading is what makes a display:none image fetch at all.
function PrefetchPanelMedia() {
  const idle = useIdle();

  useEffect(() => {
    if (!idle) return;
    prefetchVideos(
      Object.values(panels).flatMap((p) => ("video" in p ? p : [])),
    );
  }, [idle]);

  if (!idle) return null;

  return (
    <div className="hidden" aria-hidden="true">
      {Object.entries(panels).map(([key, panel]) =>
        "video" in panel ? (
          // Just the poster — that's what shows instantly; the clip streams.
          // eslint-disable-next-line @next/next/no-img-element
          <img key={key} src={panel.poster.src} alt="" />
        ) : (
          <Photo
            key={key}
            src={panel.image}
            alt=""
            loading="eager"
            fetchPriority="low"
            sizes={panel.image.height > panel.image.width ? "240px" : "280px"}
          />
        ),
      )}
    </div>
  );
}

const contactLinks = [
  { label: "nathanliqz@gmail.com", href: "mailto:nathanliqz@gmail.com" },
  { label: "x.com/nli24_", href: "https://x.com/nli24_" },
  { label: "github.com/qiz-li", href: "https://github.com/qiz-li" },
  { label: "linkedin.com/in/li24", href: "https://www.linkedin.com/in/li24/" },
];

export default function Home() {
  // Clicking a word pins its panel open; hovering shows it transiently.
  const [activePanel, setActivePanel] = useState<Panel | null>(null);
  const [hoverPanel, setHoverPanel] = useState<Panel | null>(null);
  const shownPanel = hoverPanel ?? activePanel;

  // How many people have been here, live from /api/visitor. Null until it
  // resolves (the page is prerendered) and if the counter is unreachable, in
  // which case the phrase just doesn't show a number.
  const [visitorCount, setVisitorCount] = useState<number | null>(null);
  // Whether this browser is already in that count (see the tick-up below).
  const [joined, setJoined] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    peekVisitor().then((v) => {
      if (!live || !v) return;
      setVisitorCount(v.count);
      setJoined(v.joined);
    });
    return () => {
      live = false;
    };
  }, []);
  // Like the panel words: hovering shows the count, clicking (or tapping)
  // pins it. Inline rather than a panel, so it leaves the side panel alone.
  const [countPinned, setCountPinned] = useState(false);
  const [countHovered, setCountHovered] = useState(false);
  const countShown = countPinned || countHovered;

  // The first reveal counts you: the number shows as it was, then ticks to
  // the count that includes you. The delay means only someone who actually
  // looks gets counted; the server's cookie means it happens once per browser.
  useEffect(() => {
    if (!countShown || joined !== false || visitorCount === null) return;
    let live = true;
    const t = setTimeout(() => {
      joinVisitor().then((v) => {
        if (!live || !v) return;
        setVisitorCount(v.count);
        setJoined(true);
      });
    }, 600);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [countShown, joined, visitorCount]);

  const panelToggle = (panel: Panel) => ({
    active: activePanel === panel,
    onClick: () => setActivePanel(activePanel === panel ? null : panel),
    onHoverStart: () => setHoverPanel(panel),
    onHoverEnd: () => setHoverPanel(null),
  });

  return (
    // Flex columns (not block flow + margins) everywhere selectable text
    // spans siblings: browsers paint selection across the gaps between
    // blocks — WebKit fills whole sections — but skip flex containers.
    // max-w bounds any remaining painting to the text column; the side
    // panel escapes it via absolute positioning.
    <div className="flex flex-col gap-12">
      <section className="flex flex-col gap-6">
        <div className="grid lg:grid-cols-[440px_280px] gap-x-10 items-start max-w-[440px] lg:max-w-none">
          <div className="flex items-start justify-between">
            <div className="flex flex-col gap-5">
              <span className="size-8 bg-accent rounded-[2px] animate-roll-in" aria-hidden />
              <h1 className="text-2xl tracking-tight">
                <span className="font-light">the</span> Nathan li
              </h1>
            </div>
            <div className="lg:hidden">
              <Controls />
            </div>
          </div>
          <div className="hidden lg:flex justify-end">
            <Controls />
          </div>
        </div>
        <div className="grid lg:grid-cols-[440px_280px] gap-x-10 items-start max-w-[440px] lg:max-w-none">
          {/* The hover words are atomic inline-blocks, so a "," or "." after
              one is free to wrap onto a line of its own. Each is kept with
              its word in a nowrap span (the experience descriptions do the
              same from data). */}
          <div className="flex flex-col gap-4">
            <p>
              I am a <span className="accent-serif">software engineer</span>{" "}
              out here trying to live my best life. I grew up in{" "}
              <span className="whitespace-nowrap">
                <ScrambleInline text="Beijing" {...panelToggle("beijing")} />,
              </span>{" "}
              now living in{" "}
              <span className="whitespace-nowrap">
                <ScrambleInline text="Vancouver" {...panelToggle("vancouver")} />,
              </span>{" "}
              and currently wherever B2B SaaS takes me.
            </p>
            <p>
              When I was 12, I wanted to turn on the bedroom lights from my
              phone. Eventually, I turned on the{" "}
              <span className="whitespace-nowrap">
                <ScrambleInline text="lights" {...panelToggle("iot")} />,
              </span>{" "}
              then the{" "}
              <span className="whitespace-nowrap">
                <ScrambleInline text="door" {...panelToggle("smartHomes")} />,
              </span>{" "}
              and they told me this was called programming.
            </p>
            <p>
              I now study software engineering at{" "}
              <span className="whitespace-nowrap">
                <ScrambleInline text="Waterloo" {...panelToggle("waterloo")} />,
              </span>{" "}
              initially in search of money and prestige, but more recently just
              in search of a bunker before AGI. I also have deep interests in
              design, and previously spent a summer at the{" "}
              <span className="whitespace-nowrap">
                <ScrambleInline
                  text="College for Creative Studies"
                  {...panelToggle("ccs")}
                />
                .
              </span>
            </p>
            <p>
              I care a lot about people, friends, and{" "}
              <span className="whitespace-nowrap">
                <ScrambleInline text="community" {...panelToggle("community")} />.
              </span>{" "}
              I&apos;m writing a book that brings together{" "}
              <span className="whitespace-nowrap">
                <ScrambleInline
                  text="millions of people"
                  active={countPinned}
                  onClick={() => setCountPinned(!countPinned)}
                  onHoverStart={() => setCountHovered(true)}
                  onHoverEnd={() => setCountHovered(false)}
                />
                {!(countShown && visitorCount !== null) && "."}
              </span>
              {countShown && visitorCount !== null && (
                <>
                  {" "}
                  <span className="whitespace-nowrap">
                    (
                    {/* Red once it includes you — the moment it ticks. */}
                    <span className={joined ? "text-accent" : undefined}>
                      {visitorCount.toLocaleString()}
                    </span>
                    /
                    {TOTAL.toLocaleString()}
                    ).
                  </span>
                </>
              )}
            </p>
            <p>
              <ScrambleButton
                text="Contact me"
                expanded={activePanel === "contact"}
                onToggle={() =>
                  setActivePanel(activePanel === "contact" ? null : "contact")
                }
                onHoverStart={() => setHoverPanel("contact")}
                onHoverEnd={() => setHoverPanel(null)}
              />
            </p>
          </div>
          {shownPanel && (
            <div className="mt-4 lg:mt-0 lg:relative lg:self-stretch">
              {shownPanel === "contact" ? (
                <div className="flex flex-col items-start gap-2 text-muted">
                  {contactLinks.map(({ label, href }) => (
                    <a
                      key={href}
                      href={href}
                      {...(href.startsWith("mailto:")
                        ? {}
                        : { target: "_blank", rel: "noopener noreferrer" })}
                      onMouseEnter={playHover}
                      onFocus={playHoverOnFocus}
                      className="group relative no-underline hover:text-accent-hover transition-colors"
                    >
                      {label}
                      <UnderlineBars />
                    </a>
                  ))}
                </div>
              ) : (
                <PanelMedia panel={panels[shownPanel]} />
              )}
            </div>
          )}
        </div>
      </section>

      <ExperienceList />
      {/* Signed and dated, in the caption grey. The negative margins pull it
          in from the 48px section rhythm: a little closer to the last entry,
          and one page-margin (24px) off the end of the page instead of
          main's full bottom padding. The year's 3px lift puts its baseline
          on the signature's, which sits above the bottom of its own box. */}
      <footer className="-mt-4 -mb-10 flex items-end gap-3">
        <Signature />
        <span className="mb-[3px] text-[13px] leading-none text-muted">© 2027</span>
      </footer>
      <PrefetchPanelMedia />
    </div>
  );
}
