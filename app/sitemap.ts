import type { MetadataRoute } from "next";
import { composers, pieces, SITE_URL } from "@/lib/catalogue";
import { chamberOnly } from "@/lib/chamber/catalogue";
import { section, sectionOfId } from "@/lib/sections";
import { SOLO_CATALOGUES } from "@/lib/solo/catalogue";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}${section("violin").path}`, priority: 0.9 },
    { url: `${SITE_URL}/levels`, priority: 0.6 },
    { url: `${SITE_URL}/composers`, priority: 0.6 },
    ...composers.map((c) => ({ url: `${SITE_URL}/composer/${c.slug}`, priority: 0.5 })),
    ...pieces.map((p) => ({ url: `${SITE_URL}/piece/${p.id}/${p.slug}`, priority: 0.7 })),
    // the chamber section joins at launch (lib/sections.ts)
    ...(section("chamber").live ? chamberSitemap() : []),
    // and the cello section (its views of other sections' works never: their address is the owner's page)
    ...(section("cello").live ? celloSitemap() : []),
  ];
}

function celloSitemap(): MetadataRoute.Sitemap {
  const listed = new Set(composers.map((c) => c.slug));
  if (section("chamber").live) for (const p of chamberOnly) listed.add(p.composerSlug);
  const own = SOLO_CATALOGUES.cello.pieces.filter((p) => sectionOfId(p.id)?.key === "cello");
  const newComposers = new Set(own.map((p) => p.composerSlug).filter((s) => !listed.has(s)));
  return [
    { url: `${SITE_URL}${section("cello").path}`, priority: 0.9 },
    ...[...newComposers].map((slug) => ({ url: `${SITE_URL}/composer/${slug}`, priority: 0.5 })),
    ...own.map((p) => ({ url: `${SITE_URL}/piece/${p.id}/${p.slug}`, priority: 0.7 })),
  ];
}

function chamberSitemap(): MetadataRoute.Sitemap {
  const violinComposers = new Set(composers.map((c) => c.slug));
  const newComposers = new Set(chamberOnly.map((p) => p.composerSlug).filter((s) => !violinComposers.has(s)));
  return [
    // the site's address opens the chamber section (app/page.tsx)
    { url: `${SITE_URL}/chamber`, priority: 1 },
    ...[...newComposers].map((slug) => ({ url: `${SITE_URL}/composer/${slug}`, priority: 0.5 })),
    ...chamberOnly.map((p) => ({ url: `${SITE_URL}/piece/${p.id}/${p.slug}`, priority: 0.7 })),
  ];
}
