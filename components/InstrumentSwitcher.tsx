"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SECTIONS, sectionOfPath } from "@/lib/sections";

// the instruments still to come; one with a section of its own leaves this list once it shows in the menu
const SOON = ["Viola", "Cello", "Double bass", "Piano", "Flute", "Guitar"];

const Check = () => (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d="M3.5 8.5l3 3 6-7" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/**
 * One list: chamber music first, then violin and the instruments still to come. A section that has not launched
 * (lib/sections.ts `live`) is left out of the menu, except on its own pages.
 */
export function InstrumentSwitcher() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = sectionOfPath(usePathname() ?? "/");
  const shown = SECTIONS.filter((s) => s.live || s === current);
  const soon = SOON.filter((name) => !shown.some((s) => s.label === name));
  // "Chamber music" shortens to "Chamber" on a narrow screen
  const [first, ...rest] = current.label.split(" ");
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div className="instrument" ref={ref}>
      <button className="instrument-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        {rest.length ? (
          <span>
            {first}
            <span className="instrument-full">{` ${rest.join(" ")}`}</span>
          </span>
        ) : (
          current.label
        )}
      </button>
      {open && (
        <div className="instrument-menu" role="menu" aria-label="Instrument">
          {shown.map((s) =>
            s === current ? (
              <div key={s.key} className="instrument-item current" role="menuitemradio" aria-checked="true">
                <span>{s.label}</span>
                <Check />
              </div>
            ) : (
              <Link
                key={s.key}
                className="instrument-item link"
                href={s.path}
                role="menuitemradio"
                aria-checked="false"
                onClick={() => setOpen(false)}
              >
                <span>{s.label}</span>
                {s.note && <small>{s.note}</small>}
              </Link>
            ),
          )}
          {soon.map((name) => (
            <div key={name} className="instrument-item" role="menuitemradio" aria-checked="false" aria-disabled="true">
              <span>{name}</span>
              <small>Coming soon</small>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
