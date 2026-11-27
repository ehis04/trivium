import type { MetadataRoute } from "next";

export const dynamic = "force-static";

const PAGES = ["/", "/teams/", "/matches/", "/tournaments/", "/matchup/", "/pitch/", "/graphs/", "/compare/", "/ask/", "/how/", "/methods/", "/tables/", "/privacy/", "/credits/"];

export default function sitemap(): MetadataRoute.Sitemap {
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://trivium-web-delta.vercel.app";
  return PAGES.map((page) => ({ url: `${site}${page}` }));
}
