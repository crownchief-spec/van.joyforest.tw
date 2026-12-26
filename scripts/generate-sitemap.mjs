#!/usr/bin/env node
/** Generate sitemap.xml with only final 200 canonical URLs */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SKIP_HTML, buildPageRecord, walkHtml } from "./seo-page-helpers.mjs";
import { SITE_ORIGIN } from "./seo-url-helpers.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITEMAP = path.join(ROOT, "sitemap.xml");

async function main() {
  const files = await walkHtml(ROOT);
  const urls = new Set();
  for (const rel of files) {
    if (SKIP_HTML.has(rel)) continue;
    const html = await fs.readFile(path.join(ROOT, rel), "utf8");
    const page = buildPageRecord(rel, html);
    if (!page.noindex && page.canonical.startsWith(`${SITE_ORIGIN}/`)) urls.add(page.canonical);
  }
  const sorted = [...urls].sort((a, b) => a.localeCompare(b));
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
  ];

  for (const loc of sorted) {
    lines.push("  <url>");
    lines.push(`    <loc>${loc.replace(/&/g, "&amp;")}</loc>`);
    lines.push("  </url>");
  }

  lines.push("</urlset>", "");
  await fs.writeFile(SITEMAP, lines.join("\n"), "utf8");
  console.log(`[generate-sitemap] Wrote ${sorted.length} URLs`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
