"use client";

import { createContext, useContext, type ReactNode } from "react";
import { DEFAULT_SOLO, SOLO, type SoloConfig } from "@/lib/solo/config";
import type { SoloKey } from "@/lib/sections";

const Scope = createContext<SoloKey | null>(null);

/**
 * Which solo section the rows, details and lists inside read as (their labels, links and searches). Outside any scope they
 * read as the default section; `scoped` leaves its pages without one, so they render exactly as before.
 */
export function SoloScope({ section, children }: { section: SoloKey; children: ReactNode }) {
  return <Scope.Provider value={section}>{children}</Scope.Provider>;
}

export const useSolo = (): SoloConfig => SOLO[useContext(Scope) ?? DEFAULT_SOLO];
