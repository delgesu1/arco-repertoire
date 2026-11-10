import { SoloHome, soloMetadata } from "@/components/SoloHome";

// the violin list (the site's address, /, opens the chamber section)
export const metadata = soloMetadata("violin");

export default function Home() {
  return <SoloHome section="violin" />;
}
