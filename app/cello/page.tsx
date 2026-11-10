import { SoloHome, soloMetadata } from "@/components/SoloHome";

// the cello list: the violin explorer with the cello's config and catalogue (hidden until launch: lib/sections.ts)
export const metadata = soloMetadata("cello");

export default function CelloHome() {
  return <SoloHome section="cello" />;
}
