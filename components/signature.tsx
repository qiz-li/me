// A made-up signature, drawn by hand as five pen strokes: the N, "athan" in
// one run, the cross of the t, "Li", and the dot of the i.
const STROKES = [
  "M10 54 C13 40 19 22 25 9 C27 5 30 7 30 13 C31 27 35 44 41 55 C44 40 49 22 56 6",
  "M68 44 C64 38 56 40 55 47 C54 53 61 54 65 48 C67 45 68 42 68 42 C67 48 68 53 72 52 C76 50 80 38 84 20 C82 32 80 46 82 51 C84 55 88 52 90 48 C94 40 99 24 100 14 C100 8 96 9 95 16 C93 28 93 42 93 53 C95 44 100 39 103 42 C106 45 104 51 107 53 C111 54 118 48 118 43 C114 38 108 43 110 49 C111 54 117 51 119 44 C118 50 119 54 123 53 C127 52 128 42 132 42 C136 42 133 53 138 53 C146 53 157 49 168 44",
  "M75 30 C84 28 93 27 103 26",
  "M176 12 C172 8 166 12 169 18 C172 24 180 20 181 12 C182 22 176 44 172 54 C168 62 160 60 162 54 C164 48 176 50 186 55 C192 58 198 56 202 52 C204 46 206 42 207 40 C206 46 205 52 209 53 C213 54 219 50 225 45",
  "M210.5 31 l0.3 0.3",
];

export function Signature() {
  return (
    <svg
      viewBox="0 0 222 66"
      width="84"
      height="25"
      role="img"
      aria-label="Nathan Li's signature"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="text-muted"
    >
      {/* The strokes are drawn upright; the slant is one skew over all. */}
      <g transform="translate(1.5 0) skewX(-11)">
        {STROKES.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
    </svg>
  );
}
