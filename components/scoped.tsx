import type { ReactNode } from "react";
import { DEFAULT_SOLO } from "@/lib/solo/config";
import type { SoloKey } from "@/lib/sections";
import { SoloScope } from "./SoloScope";

/** A server page's content in its solo section's scope; the default section's pages get none (components/SoloScope.tsx). */
export const scoped = (section: SoloKey, node: ReactNode) =>
  section === DEFAULT_SOLO ? node : <SoloScope section={section}>{node}</SoloScope>;
