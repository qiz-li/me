"use client";

import { useEffect } from "react";

import { playShutter, playShutterOnFocus, preloadShutter } from "@/lib/sound";

// Out to the photography portfolio on Onda, styled like the icon toggles it
// sits beside.
export function PhotosLink() {
  useEffect(preloadShutter, []);

  return (
    <a
      href="https://onda.photos/nathan"
      target="_blank"
      rel="noopener noreferrer"
      onMouseEnter={playShutter}
      onFocus={playShutterOnFocus}
      aria-label="Photography on Onda (opens in a new tab)"
      title="Photography"
      className="text-muted hover:text-accent-hover transition-colors duration-150 flex items-center"
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
        <circle cx="8.5" cy="8.5" r="1.5" />
        <polyline points="21 15 16 10 5 21" />
      </svg>
    </a>
  );
}
