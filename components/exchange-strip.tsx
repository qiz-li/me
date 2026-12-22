"use client";

import { useEffect, useRef, useState } from "react";

// The exchange term as a block of dots, small enough to sit under the
// exchange entry's description: a week per column, Monday on top, one dot
// per day, coloured by the country the day was spent in. It starts on the
// first Monday (24 August) and ends on the last Sunday (20 December), so the
// seventeen weeks make a clean rectangle. Hovering or tapping a dot names
// the day and lights up the rest of that trip, which is all the explanation
// it carries.
//
// One entry per day, in order: [month, country, trip label]. Only the month
// is kept, not the date, and the label shows no more than that: which days
// a trip fell on is nobody's business. A day is placed by where its photos
// were taken, at city level and no finer. An empty label is a day at home
// in Copenhagen.
type Country =
  | "home"
  | "dk"
  | "se"
  | "pl"
  | "pt"
  | "us"
  | "no"
  | "uk"
  | "ma"
  | "it"
  | "fr"
  | "be"
  | "nl";
type Day = [month: number, country: Country, trip: string];

const DAYS: Day[] = [
  [8, "home", ""],
  [8, "home", ""],
  [8, "home", ""],
  [8, "home", ""],
  [8, "home", ""],
  [8, "home", ""],
  [8, "home", ""],
  [8, "home", ""],
  [9, "home", ""],
  [9, "home", ""],
  [9, "home", ""],
  [9, "home", ""],
  [9, "home", ""],
  [9, "home", ""],
  [9, "home", ""],
  [9, "home", ""],
  [9, "home", ""],
  [9, "se", "Stockholm"],
  [9, "se", "Stockholm"],
  [9, "se", "Stockholm"],
  [9, "home", ""],
  [9, "home", ""],
  [9, "home", ""],
  [9, "home", ""],
  [9, "home", ""],
  [9, "home", ""],
  [9, "home", ""],
  [9, "home", ""],
  [9, "pl", "Kraków"],
  [9, "pl", "Kraków"],
  [9, "home", ""],
  [9, "pt", "Lisbon"],
  [9, "us", "New York"],
  [9, "us", "New York"],
  [9, "us", "New York"],
  [9, "us", "New York"],
  [9, "us", "New York"],
  [9, "us", "New York"],
  [10, "us", "New York"],
  [10, "us", "New York"],
  [10, "us", "New York"],
  [10, "us", "New York"],
  [10, "home", ""],
  [10, "home", ""],
  [10, "home", ""],
  [10, "home", ""],
  [10, "home", ""],
  [10, "home", ""],
  [10, "home", ""],
  [10, "home", ""],
  [10, "home", ""],
  [10, "no", "Norway"],
  [10, "no", "Norway"],
  [10, "no", "Norway"],
  [10, "no", "Norway"],
  [10, "no", "Norway"],
  [10, "no", "Norway"],
  [10, "no", "Norway"],
  [10, "no", "Norway"],
  [10, "no", "Norway"],
  [10, "no", "Norway"],
  [10, "home", ""],
  [10, "dk", "Hillerød"],
  [10, "home", ""],
  [10, "home", ""],
  [10, "home", ""],
  [10, "home", ""],
  [10, "dk", "Billund"],
  [10, "home", ""],
  [11, "home", ""],
  [11, "home", ""],
  [11, "se", "Helsingborg"],
  [11, "home", ""],
  [11, "home", ""],
  [11, "dk", "Aarhus"],
  [11, "dk", "Aalborg"],
  [11, "dk", "Aalborg"],
  [11, "home", ""],
  [11, "home", ""],
  [11, "uk", "Manchester"],
  [11, "ma", "Morocco"],
  [11, "ma", "Morocco"],
  [11, "ma", "Morocco"],
  [11, "ma", "Morocco"],
  [11, "ma", "Morocco"],
  [11, "it", "Milan"],
  [11, "home", ""],
  [11, "home", ""],
  [11, "home", ""],
  [11, "fr", "Paris"],
  [11, "fr", "Paris"],
  [11, "fr", "Paris"],
  [11, "be", "Belgium"],
  [11, "be", "Belgium"],
  [11, "nl", "Amsterdam"],
  [11, "nl", "Amsterdam"],
  [11, "home", ""],
  [11, "home", ""],
  [11, "home", ""],
  [12, "home", ""],
  [12, "home", ""],
  [12, "home", ""],
  [12, "home", ""],
  [12, "home", ""],
  [12, "home", ""],
  [12, "home", ""],
  [12, "home", ""],
  [12, "home", ""],
  [12, "home", ""],
  [12, "home", ""],
  [12, "home", ""],
  [12, "home", ""],
  [12, "home", ""],
  [12, "home", ""],
  [12, "home", ""],
  [12, "home", ""],
  [12, "home", ""],
  [12, "home", ""],
  [12, "uk", "London"],
];

// Home recedes and the trips carry the colour. Home and the rest of Denmark
// are drawn from the theme so they hold up in both modes; the countries are
// fixed hues picked to read on white and on the dark background alike.
const COLORS: Record<Country, string> = {
  home: "color-mix(in srgb, var(--muted) 32%, transparent)",
  dk: "var(--foreground)",
  se: "#e2b93b",
  pl: "#b0457a",
  pt: "#2e9274",
  us: "#4a6bb5",
  no: "#22879b",
  uk: "#9470bb",
  ma: "#c8873a",
  it: "#6ba35a",
  fr: "#e38ca4",
  be: "#8f6c47",
  nl: "#ee6c2a",
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// The list starts on a Monday and has no gaps, so a day's position alone
// gives its column (week) and row (weekday).
const days = DAYS.map(([month, country, trip], index) => {
  return {
    index,
    country,
    place: trip || "Copenhagen",
    // Hovering a day lights up the rest of its trip.
    group: trip || country,
    label: MONTHS[month - 1],
  };
});
type StripDay = (typeof days)[number];

type Tip = { day: StripDay; x: number; y: number };

export function ExchangeStrip() {
  const [tip, setTip] = useState<Tip | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  // A tap pins the label, since touch never sends the pointerleave that
  // clears it; the next tap anywhere else, or a scroll, lets it go.
  useEffect(() => {
    if (!tip) return;
    const hide = (e: Event) => {
      if (e.type === "scroll" || !ref.current?.contains(e.target as Node))
        setTip(null);
    };
    document.addEventListener("pointerdown", hide);
    window.addEventListener("scroll", hide, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", hide);
      window.removeEventListener("scroll", hide);
    };
  }, [tip]);

  const show = (day: StripDay, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    setTip({ day, x: r.left + r.width / 2, y: r.top });
  };

  return (
    <div
      ref={ref}
      role="img"
      aria-label="The exchange term as a grid of dots, one per day, coloured by the country the day was spent in. Most are at home in Copenhagen."
      // 17 weeks of 8px dots, 4px apart: 200px wide and 80px tall, which
      // fits beside the photo without growing the entry. The top margin adds
      // to the 12px paragraph gap: at the bare gap the block crowded the
      // last line, since dots have no line-height of their own to pad them.
      className="mt-2 grid grid-rows-7 grid-flow-col gap-1 self-start"
      onPointerLeave={(e) => {
        if (e.pointerType !== "touch") setTip(null);
      }}
    >
      {days.map((d) => (
        <span
          key={d.index}
          onPointerEnter={(e) => show(d, e.currentTarget)}
          onClick={(e) => show(d, e.currentTarget)}
          // The ::after pads the hit area out to the neighbours, so the
          // pointer never falls between dots and drops the label.
          className={`relative size-2 rounded-full transition-opacity duration-200 after:absolute after:-inset-0.5 motion-reduce:transition-none ${tip && tip.day.group !== d.group ? "opacity-20" : ""}`}
          style={{ background: COLORS[d.country] }}
        />
      ))}
      {tip && (
        <span
          className="pointer-events-none fixed z-10 -translate-x-1/2 -translate-y-full rounded-[2px] bg-foreground px-2.5 py-1.5 text-[13px] leading-snug text-background whitespace-nowrap"
          style={{
            left: `clamp(64px, ${tip.x}px, calc(100vw - 64px))`,
            top: tip.y - 8,
          }}
        >
          <span className="block text-xs opacity-65">{tip.day.label}</span>
          {tip.day.place}
        </span>
      )}
    </div>
  );
}
