#!/usr/bin/env node
/**
 * SEO acceptance checks for van.joyforest.tw
 * Run against local files (default) or live site with --live
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { SITE_ORIGIN } from "./seo-url-helpers.mjs";
import { SKIP_HTML, buildPageRecord, extractMeta, fileToRoute, walkHtml } from "./seo-page-helpers.mjs";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const LIVE = process.argv.includes("--live");
const BASE = LIVE ? SITE_ORIGIN : null;

const results = { pass: [], fail: [], warn: [] };
const pass = (m) => results.pass.push(m);
const fail = (m) => results.fail.push(m);
const warn = (m) => results.warn.push(m);

async function fetchText(urlPath) {
  const url = `${BASE}${urlPath}`;
  const res = await fetch(url, { redirect: "manual" });
  return { status: res.status, headers: res.headers, html: await res.text(), url };
}

async function readLocal(rel) {
  const html = await fs.readFile(path.join(ROOT, rel), "utf8");
  return { status: 200, html, url: `${SITE_ORIGIN}${fileToRoute(rel)}` };
}

async function checkSitemap(expected) {
  const xml = LIVE ? (await fetchText("/sitemap.xml")).html
    : await fs.readFile(path.join(ROOT, "sitemap.xml"), "utf8");
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  let redirectCount = 0;
  if (new Set(locs).size !== locs.length) fail("Duplicate URLs in sitemap");
  for (const loc of expected) {
    if (!locs.includes(loc)) fail(`Indexable canonical missing from sitemap: ${loc}`);
  }
  if (!LIVE) {
    for (const loc of locs) {
      if (!expected.has(loc)) fail(`Non-indexable or unknown URL in sitemap: ${loc}`);
    }
  }

  for (const loc of locs) {
    if (loc.includes(".html")) {
      fail(`Sitemap contains .html URL: ${loc}`);
      continue;
    }
    if (LIVE) {
      const res = await fetch(loc, { redirect: "manual" });
      if (res.status >= 300 && res.status < 400) {
        redirectCount++;
        fail(`Sitemap URL redirects (${res.status}): ${loc}`);
      } else if (res.status !== 200) {
        fail(`Sitemap URL not 200 (${res.status}): ${loc}`);
      }
    } else {
      pass(`Sitemap URL format OK: ${loc}`);
    }
  }

  if (redirectCount === 0 && !locs.some((l) => l.includes(".html"))) {
    pass(`Sitemap: ${locs.length} URLs, 0 .html entries`);
  }
}

async function checkHtmlFile(rel) {
  if (rel.startsWith("components/")) return;
  const pagePath = fileToRoute(rel);
  const { html, url, status } = LIVE ? await fetchText(pagePath) : await readLocal(rel);
  if (status !== 200) {
    fail(`Indexable page returned ${status}: ${pagePath}`);
    return;
  }
  const head = html.match(/<head\b[^>]*>[\s\S]*?<\/head>/i)?.[0] || "";

  const meta = (key) => extractMeta(head, key);
  if (/noindex/i.test(meta("robots"))) fail(`Published page is noindex: ${rel}`);
  if (/content="[^"\n]*<meta/i.test(html)) fail(`Malformed nested meta tag: ${rel}`);

  const canonicalM = html.match(/<link\s+rel="canonical"\s+href="([^"]+)"/i);
  const canonical = canonicalM?.[1];
  if (!canonical) {
    if (!rel.includes("404") && !rel.includes("guide")) fail(`Missing canonical: ${rel}`);
    return;
  }
  if (canonical.includes(".html")) fail(`Canonical has .html: ${rel} → ${canonical}`);
  if (canonical !== url) fail(`Canonical mismatch: ${rel} canonical=${canonical} expected=${url}`);
  else pass(`Canonical OK: ${pagePath}`);

  {
    const title = html.match(/<title>([^<]+)<\/title>/i)?.[1]?.trim();
    const description = meta("description");
    const lang = html.match(/<html\s+lang="([^"]+)"/i)?.[1] || "";
    if (!title) fail(`Missing title: ${rel}`);
    if (!description) fail(`Missing description: ${rel}`);
    if (rel.startsWith("en/") ? !/^en(?:-|$)/i.test(lang) : !/^zh-Hant(?:-|$)/i.test(lang)) {
      fail(`Incorrect html lang (${lang || "missing"}): ${rel}`);
    }
    for (const key of ["og:title", "og:description", "og:url", "og:type", "og:image"]) {
      const count = [...html.matchAll(new RegExp(`(?:name|property)="${key}"`, "gi"))].length;
      if (!meta(key)) fail(`Missing ${key}: ${rel}`);
      if (count !== 1) fail(`${key} count ${count}, expected 1: ${rel}`);
    }
    for (const key of ["twitter:card", "twitter:title", "twitter:description", "twitter:image"]) {
      const count = [...html.matchAll(new RegExp(`(?:name|property)="${key}"`, "gi"))].length;
      if (!meta(key)) fail(`Missing ${key}: ${rel}`);
      if (count !== 1) fail(`${key} count ${count}, expected 1: ${rel}`);
    }
    const descriptionCount = [...html.matchAll(/<meta\s+name="description"/gi)].length;
    if (descriptionCount !== 1) fail(`description count ${descriptionCount}, expected 1: ${rel}`);
    if (meta("twitter:card") !== "summary_large_image") fail(`Wrong twitter:card: ${rel}`);
    if (meta("og:url") !== canonical) fail(`og:url differs from canonical: ${rel}`);
    if (!html.includes('name="theme-color"')) fail(`Missing theme-color: ${rel}`);
    if (!html.includes('rel="manifest"')) fail(`Missing manifest link: ${rel}`);
    if (!html.includes('href="/favicon.ico"')) fail(`Missing favicon.ico link: ${rel}`);
    if (!html.includes('href="/assets/images/shared/favicon.svg"')) fail(`Missing SVG favicon link: ${rel}`);
    if (!html.includes('rel="apple-touch-icon"')) fail(`Missing apple-touch-icon: ${rel}`);
  }

  const h1s = [...html.matchAll(/<h1\b[^>]*>/gi)];
  if (h1s.length !== 1) fail(`H1 count ${h1s.length}: ${rel}`);
  else pass(`H1 count OK: ${rel}`);

  const hrefs = [...html.matchAll(/\bhref="([^"]+)"/gi)].map((m) => m[1]);
  for (const href of hrefs) {
    const pathPart = href.split("#")[0];
    if (!pathPart.includes("van.joyforest.tw") && !pathPart.startsWith("/")) continue;
    if (pathPart.endsWith(".html") || pathPart.includes("/index.html")) {
      fail(`Internal .html href in ${rel}: ${href}`);
    }
  }

  const hreflangs = [...html.matchAll(/<link\s+rel="alternate"\s+hreflang="([^"]+)"\s+href="([^"]+)"/gi)];
  if (hreflangs.length > 0) {
    for (const [, , href] of hreflangs) {
      if (href.includes(".html")) fail(`hreflang .html in ${rel}: ${href}`);
    }
    const langs = hreflangs.map((m) => m[1]);
    if (!langs.includes("zh-Hant") || !langs.includes("en") || !langs.includes("x-default")) {
      warn(`Incomplete hreflang trio in ${rel}`);
    }
  }

  const ldBlocks = [...html.matchAll(/<script\s+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)];
  const schemaTypes = new Set();
  for (const [, json] of ldBlocks) {
    try {
      const parsed = JSON.parse(json);
      const collect = (value) => {
        if (!value || typeof value !== "object") return;
        if (typeof value["@type"] === "string") schemaTypes.add(value["@type"]);
        for (const nested of Object.values(value)) {
          if (Array.isArray(nested)) nested.forEach(collect);
          else collect(nested);
        }
      };
      collect(parsed);
      if (json.includes(".html")) fail(`JSON-LD .html URL in ${rel}`);
    } catch {
      fail(`Invalid JSON-LD in ${rel}`);
    }
  }
  if (!schemaTypes.has("WebPage")) fail(`Missing WebPage schema: ${rel}`);

  const headings = [...html.matchAll(/<h([1-6])\b[^>]*>/gi)].map((m) => Number(m[1]));
  for (let i = 1; i < headings.length; i++) {
    if (headings[i] > headings[i - 1] + 1) warn(`Heading level jump h${headings[i - 1]}→h${headings[i]}: ${rel}`);
  }

  const images = [...html.matchAll(/<img\b[^>]*>/gi)];
  for (const match of images) {
    const tag = match[0];
    if (!/\salt="[^"]*"/i.test(tag)) fail(`Image missing alt: ${rel}`);
    if (!/\swidth="\d+"/i.test(tag) || !/\sheight="\d+"/i.test(tag)) {
      fail(`Image missing intrinsic width/height: ${rel}`);
    }
    if (/class="[^"]*(?:hero|trip-article-cover)[^"]*"/i.test(tag) && /\sloading="lazy"/i.test(tag)) {
      fail(`Hero image must not be lazy-loaded: ${rel}`);
    }
  }
}

async function checkOgImages(pages) {
  const urls = new Map();
  const contents = new Map();
  for (const page of pages) {
    const { file, ogImage, canonical } = page;
    const { html } = LIVE ? await fetchText(new URL(canonical).pathname) : await readLocal(file);
    const head = html.match(/<head\b[^>]*>[\s\S]*?<\/head>/i)?.[0] || "";
    const og = extractMeta(head, "og:image");
    const tw = extractMeta(head, "twitter:image");
    if (!og.startsWith(`${SITE_ORIGIN}/assets/images/og/`) || og !== tw) {
      fail(`Invalid dedicated OG/Twitter image: ${file}`);
      continue;
    }
    if (!LIVE && og !== ogImage) fail(`SEO map differs from the HTML share image: ${file}`);
    if (urls.has(og)) fail(`Shared OG URL: ${file} and ${urls.get(og)}`);
    urls.set(og, file);
    try {
      const imagePath = decodeURIComponent(new URL(og).pathname.slice(1));
      let image;
      if (LIVE) {
        const response = await fetch(og, { redirect: "manual" });
        if (response.status !== 200 || !response.headers.get("content-type")?.startsWith("image/jpeg")) {
          fail(`OG image returned ${response.status} or invalid MIME type: ${og}`);
          continue;
        }
        image = Buffer.from(await response.arrayBuffer());
      } else {
        image = await fs.readFile(path.join(ROOT, imagePath));
      }
      const { width, height, format } = await sharp(image).metadata();
      if (format !== "jpeg" || width !== 1200 || height !== 630) {
        fail(`OG image must be JPEG 1200×630: ${file} (${format}, ${width}×${height})`);
      }
      const hash = createHash("sha256").update(image).digest("hex");
      if (contents.has(hash)) fail(`Identical OG file content: ${file} and ${contents.get(hash)}`);
      contents.set(hash, file);
    } catch {
      fail(`OG image inaccessible or unreadable: ${file} → ${og}`);
    }
  }
  pass(`Read ${contents.size} distinct OG JPEG images`);
}

async function main() {
  console.log(`[validate-seo] Mode: ${LIVE ? "live" : "local files"}\n`);
  const pages = [];
  const seen = { canonical: new Map(), title: new Map(), description: new Map() };
  const map = JSON.parse(await fs.readFile(path.join(ROOT, "seo-map.json"), "utf8"));
  const records = new Map(map.pages.map((page) => [page.file, page]));
  for (const rel of (await walkHtml(ROOT)).filter((file) => !SKIP_HTML.has(file)).sort()) {
    const { html } = await readLocal(rel);
    const page = buildPageRecord(rel, html);
    const entry = records.get(rel);
    if (!entry || page.noindex !== entry.noindex) fail(`Missing or stale SEO record: ${rel}`);
    else if (entry.canonical !== page.canonical || entry.title !== page.title || entry.description !== page.description) {
      fail(`The static HTML SEO fields differ from the map: ${rel}`);
    }
    if (page.noindex) continue;
    pages.push(page);
    for (const [field, values] of Object.entries(seen)) {
      const value = page[field];
      if (values.has(value)) fail(`Duplicate ${field}: ${rel} and ${values.get(value)}`);
      values.set(value, rel);
    }
  }
  await checkSitemap(new Set(seen.canonical.keys()));
  for (const page of pages) await checkHtmlFile(page.file);
  await checkOgImages(pages);

  console.log(`\n=== PASS: ${results.pass.length} ===`);
  console.log(`=== FAIL: ${results.fail.length} ===`);
  console.log(`=== WARN: ${results.warn.length} ===`);
  if (results.warn.length) {
    console.log("\nWarnings:");
    results.warn.slice(0, 40).forEach((item) => console.log("  !", item));
  }
  if (results.fail.length) {
    console.log("\nFailures:");
    results.fail.slice(0, 40).forEach((f) => console.log("  ✗", f));
    if (results.fail.length > 40) console.log(`  … and ${results.fail.length - 40} more`);
    process.exit(1);
  }
  console.log("\nAll checks passed.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
