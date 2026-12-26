#!/usr/bin/env node
/** Generate stable, page-specific JPEG share images from the site's own media. */
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { BRAND, decodeHtml, escapeHtml, extractMainMedia, resolveRelativeImage } from "./seo-page-helpers.mjs";
import { SITE_ORIGIN } from "./seo-url-helpers.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MAP_PATH = path.join(ROOT, "seo-map.json");
const OG_DIR = "/assets/images/og/";
const WIDTH = 1200;
const HEIGHT = 630;
const BACKGROUND = "#edf4ef";

function slugFor(file) {
  if (file === "index.html") return "zh--home";
  if (file === "en/index.html") return "en--home";
  return file.replace(/\/index\.html$/i, "").replace(/\.html$/i, "").replace(/\//g, "--");
}

function localPath(url) {
  if (!url) return "";
  const parsed = new URL(url, SITE_ORIGIN);
  if (parsed.origin !== SITE_ORIGIN) return "";
  return path.join(ROOT, decodeURIComponent(parsed.pathname).replace(/^\/+/, ""));
}

async function readIfPresent(file) {
  if (!file) return null;
  try {
    return await fs.readFile(file);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

function getMediaAlt(html, page, url) {
  for (const [tag, src] of html.matchAll(/<(?:img|video)\b[^>]*\s(?:src|poster)="([^"]+)"[^>]*>/gi)) {
    if (resolveRelativeImage(src, page.file) === url) {
      const alt = tag.match(/\s(?:alt|aria-label)="([^"]+)"/i)?.[1];
      if (alt) return decodeHtml(alt);
    }
  }
  return "";
}

function shareCard(page, photo) {
  const english = page.file.startsWith("en/");
  const brand = english ? BRAND.en : BRAND.zh;
  const title = decodeHtml(page.title).split("｜")[0].replace(/\p{Extended_Pictographic}/gu, "").trim();
  const words = title.split(/\s+/);
  const units = english ? words : Array.from(title);
  const max = photo ? (english ? 21 : 10) : (english ? 40 : 20);
  const lines = [];
  let line = "";
  for (const unit of units) {
    const joined = line && english ? `${line} ${unit}` : line + unit;
    if (line && joined.length > max) {
      lines.push(line);
      line = unit;
    } else {
      line = joined;
    }
  }
  if (line) lines.push(line);
  const trimmed = lines.length > 4 ? [...lines.slice(0, 3), `${lines[3]}…`] : lines;
  const x = photo ? 62 : 88;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">
    <rect width="1200" height="630" fill="${BACKGROUND}"/>
    <path d="M${x} 124h72" stroke="#276445" stroke-width="6"/>
    <g fill="#163e31" font-family="sans-serif">
      <text x="${x}" y="188" font-size="26">${escapeHtml(brand)}</text>
      ${trimmed.map((text, index) => `<text x="${x}" y="${285 + index * 61}" font-size="44" font-weight="700">${escapeHtml(text)}</text>`).join("")}
      <text x="${x}" y="567" font-size="22">van.joyforest.tw</text>
    </g>
  </svg>`);
}

async function render(page, source, metadata, needsCard) {
  const jpeg = { quality: 84, progressive: true, mozjpeg: true };
  if (source && !needsCard && metadata.width >= WIDTH) {
    return sharp(source).rotate().resize(WIDTH, HEIGHT, { fit: "cover", position: page.file === "index.html" ? "south" : "attention" })
      .flatten({ background: BACKGROUND }).jpeg(jpeg).toBuffer();
  }

  const background = shareCard(page, Boolean(source));
  if (!source) return sharp(background).jpeg(jpeg).toBuffer();
  const photo = await sharp(source).rotate().resize(628, 514, { fit: "inside", withoutEnlargement: true })
    .flatten({ background: BACKGROUND }).png().toBuffer({ resolveWithObject: true });
  return sharp(background).composite([{
    input: photo.data,
    left: 520 + Math.floor((628 - photo.info.width) / 2),
    top: Math.floor((HEIGHT - photo.info.height) / 2)
  }]).jpeg(jpeg).toBuffer();
}

async function main() {
  const map = JSON.parse(await fs.readFile(MAP_PATH, "utf8"));
  const outputDir = localPath(OG_DIR);
  await fs.mkdir(outputDir, { recursive: true });

  const pages = [];
  const sources = new Map();
  const missing = [];
  for (const page of map.pages) {
    if (page.noindex) continue;
    const html = await fs.readFile(path.join(ROOT, page.file), "utf8");
    const destination = `${SITE_ORIGIN}${OG_DIR}${slugFor(page.file)}.jpg`;
    const legacyGenerated = page.ogImage === destination && !page.ogImageGenerated;
    const supplied = page.ogImageSourceOverride || (page.ogImageOverride && !legacyGenerated ? page.ogImage : "");
    const previousPreview = !page.ogImageGenerated && !page.ogImage?.includes(OG_DIR) ? page.ogImage : "";
    const candidates = [supplied, page.heroImage, page.ogImageSource, previousPreview, extractMainMedia(html, page.file)]
      .filter((url) => url && !/\/(?:default[^/]*|favicon[^/]*)\./i.test(url));
    let selected = null;
    for (const url of new Set(candidates)) {
      const source = await readIfPresent(localPath(url));
      if (!source) continue;
      const metadata = await sharp(source).metadata().catch(() => null);
      if (metadata?.width && metadata?.height) {
        selected = { url: resolveRelativeImage(url, page.file), source, metadata };
        break;
      }
    }
    if (supplied && selected?.url !== resolveRelativeImage(supplied, page.file)) {
      throw new Error(`Explicit OG image is missing or unsupported: ${page.file} (${supplied})`);
    }
    if (selected) {
      sources.set(selected.url, (sources.get(selected.url) || 0) + 1);
    } else {
      missing.push(page.file);
    }
    pages.push({ page, html, selected, destination, supplied });
  }

  let changed = 0;
  for (const { page, html, selected, destination, supplied } of pages) {
    const output = localPath(destination);
    const sharedSource = Boolean(selected && sources.get(selected.url) > 1);
    const remakeKey = createHash("sha256")
      .update(JSON.stringify({ version: 1, title: page.title, destination, sharedSource, supplied }))
      .update(selected?.source || "")
      .digest("hex");
    const previous = await readIfPresent(output);
    if (page.ogImageKey !== remakeKey || !previous) {
      // Keep checked-in previews stable across environments with different installed fonts.
      const image = supplied && !sharedSource && selected.metadata.format === "jpeg"
          && selected.metadata.width === WIDTH && selected.metadata.height === HEIGHT
        ? selected.source
        : await render(page, selected?.source, selected?.metadata, !selected || sharedSource);
      if (!previous?.equals(image)) {
        await fs.writeFile(output, image);
        changed++;
      }
    }
    page.ogImageKey = remakeKey;
    page.ogImage = destination;
    page.ogImageGenerated = true;
    delete page.ogImageOverride;
    if (supplied) page.ogImageSourceOverride = resolveRelativeImage(supplied, page.file);
    if (selected) page.ogImageSource = selected.url;
    else delete page.ogImageSource;
    page.ogImageAlt = page.ogImageSourceAlt || (selected && getMediaAlt(html, page, selected.url)) || page.title;
  }

  map.ogImageStrategy = {
    rule: "curated source override, page hero, main photo or video poster, then a page-title card",
    preferredSize: "1200x630",
    mustBeAbsoluteUrl: true,
    uniquenessRequired: true
  };
  map.todo = (map.todo || []).filter((item) => !/^(OG source missing:|分享圖待補原始照片:|補上真正的 favicon\.ico)/.test(String(item)));
  map.todo.push(...missing.map((file) => `分享圖待補原始照片: ${file}`));
  await fs.writeFile(MAP_PATH, `${JSON.stringify(map, null, 2)}\n`, "utf8");
  console.log(`[generate-og-images] ${pages.length} page images, ${changed} updated, ${missing.length} title cards with no photo`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
