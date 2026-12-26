/** Shared SEO extraction / mutation helpers for static HTML pages */
import fs from "node:fs/promises";
import path from "node:path";
import { SITE_ORIGIN, toCleanPath } from "./seo-url-helpers.mjs";

export const BRAND = {
  zh: "揪好森露營車出租",
  en: "JoyForest CamperVan Rental",
  themeColor: "#1f6b52"
};

export const SKIP_HTML = new Set([
  "components/header.html",
  "components/footer.html",
  "components/header-en.html",
  "components/footer-en.html"
]);

export const escapeHtml = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export async function walkHtml(root, base = "") {
  const out = [];
  for (const e of await fs.readdir(path.join(root, base || "."), { withFileTypes: true })) {
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isDirectory()) {
      if (e.name.startsWith(".") || e.name === "node_modules") continue;
      out.push(...(await walkHtml(root, rel)));
    } else if (e.isFile() && e.name.endsWith(".html")) {
      out.push(rel);
    }
  }
  return out;
}

export function fileToRoute(rel) {
  if (rel === "index.html") return "/";
  if (rel === "en/index.html") return "/en/";
  if (rel.endsWith("/index.html")) {
    const dir = rel.slice(0, -"/index.html".length);
    return toCleanPath(`/${dir}/`);
  }
  return toCleanPath(`/${rel}`);
}

export function resolveRelativeImage(src, pageFile) {
  const raw = (src || "").trim();
  if (!raw || raw.startsWith("data:")) return "";
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw.split("?")[0];
  if (raw.startsWith("/")) return `${SITE_ORIGIN}${raw.split("?")[0]}`;

  const dirParts = pageFile.split("/").slice(0, -1);
  const out = [...dirParts];
  for (const part of raw.split("/")) {
    if (part === "..") out.pop();
    else if (part && part !== ".") out.push(part);
  }
  let pathname = `/${out.join("/")}`;
  // en/pages/* often uses ../../assets — normalize to site-root /assets or /images
  pathname = pathname.replace(/^\/en\/(assets|images)\//, "/$1/");
  return `${SITE_ORIGIN}${pathname}`;
}

export function extractHeroImage(html, pageFile) {
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] || "";
  const patterns = [
    [html, /class="hero[^"]*"[^>]*style="[^"]*background-image:\s*url\(['"]?([^'")]+)/i],
    [html, /<img\b(?=[^>]*class="[^"]*trip-article-cover)[^>]*src="([^"]+)"/i],
    [html, /class="hero__media"[^>]*>[\s\S]*?<img[^>]+src="([^"]+)"/i],
    [html, /<link\s+rel="preload"\s+as="image"\s+href="([^"]+)"/i],
    [main, /<figure class="fbs-hero"[^>]*>\s*<img[^>]+src="([^"]+)"/i]
  ];
  for (const [source, pattern] of patterns) {
    const match = source.match(pattern);
    if (match?.[1]) return resolveRelativeImage(match[1], pageFile);
  }
  return "";
}

export function extractMainMedia(html, pageFile) {
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1];
  if (!main) return "";
  const media = [...main.matchAll(/<(?:img|video)\b[^>]*\s(?:src|poster)="([^"]+)"[^>]*>/gi)];
  const first = media.find(([, src]) => !/(?:logo|icon|qr-code|thumbnail)/i.test(src)) || media[0];
  return resolveRelativeImage(first?.[1], pageFile);
}

export function decodeHtml(value) {
  const entities = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " };
  const text = String(value || "");
  return text.replace(/&amp;(?=(?:amp|quot|apos|lt|gt|nbsp|#\d+|#x[0-9a-f]+);)/gi, "&").replace(/&(#x[0-9a-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi,
    (entity, key) => {
      if (!key.startsWith("#")) return entities[key.toLowerCase()];
      const value = /^#x/i.test(key) ? parseInt(key.slice(2), 16) : Number(key.slice(1));
      return value <= 0x10ffff ? String.fromCodePoint(value) : entity;
    });
}

export function extractMeta(html, name) {
  const re = new RegExp(
    `<meta\\s+(?:name|property)="${name}"\\s+content="([^"]*)"`,
    "i"
  );
  return decodeHtml(html.match(re)?.[1]);
}

export function extractTitle(html) {
  return decodeHtml(html.match(/<title>([^<]*)<\/title>/i)?.[1]);
}

export function extractCanonical(html) {
  return html.match(/<link\s+rel="canonical"\s+href="([^"]+)"/i)?.[1] ?? "";
}

export function extractOgImageAlt(html) {
  return extractMeta(html, "og:image:alt");
}

export function extractLang(html) {
  return html.match(/<html\s+lang="([^"]+)"/i)?.[1] ?? "zh-Hant";
}

export function extractRobotsNoindex(html) {
  const robots = extractMeta(html, "robots");
  return /noindex/i.test(robots);
}

export function extractSchemaTypes(html) {
  const types = new Set();
  for (const m of html.matchAll(/"@type"\s*:\s*"([^"]+)"/g)) types.add(m[1]);
  return [...types];
}

export function inferOgType(route, html) {
  if (route.includes("/trip-stories/")) return "article";
  if (route.includes("/pages/resources/") && !route.endsWith("/resources/")) return "article";
  return extractMeta(html, "og:type") || "website";
}

export function setMetaContent(html, attr, key, value) {
  const val = escapeHtml(value);
  const re = new RegExp(
    `(<meta\\s+(?:name|property)="${key}"\\s+content=")([^"]*)(")`,
    "i"
  );
  if (re.test(html)) {
    return html.replace(re, (_match, prefix, _oldValue, suffix) => `${prefix}${val}${suffix}`);
  }
  return html.replace(/<\/head>/i, () => `    <meta ${attr}="${key}" content="${val}" />\n  </head>`);
}

export function setLinkHref(html, rel, href) {
  const val = escapeHtml(href);
  const re = new RegExp(`(<link\\s+rel="${rel}"\\s+href=")([^"]*)(")`, "i");
  if (re.test(html)) {
    return html.replace(re, (_match, prefix, _oldValue, suffix) => `${prefix}${val}${suffix}`);
  }
  return html.replace(/<\/head>/i, () => `    <link rel="${rel}" href="${val}" />\n  </head>`);
}

export function setTitle(html, title) {
  return html.replace(/<title>[^<]*<\/title>/i, () => `<title>${escapeHtml(title)}</title>`);
}

export function ensureFaviconBlock(html) {
  const tags = [
    ['href="/favicon.ico"', '<link rel="icon" href="/favicon.ico" sizes="any" />'],
    ['href="/assets/images/shared/favicon.svg"', '<link rel="icon" href="/assets/images/shared/favicon.svg" type="image/svg+xml" />'],
    ['joyforest-campervan-rental-logo-icon-64.png', '<link rel="icon" href="/assets/images/shared/joyforest-campervan-rental-logo-icon-64.png" type="image/png" sizes="64x64" />'],
    ['rel="apple-touch-icon"', '<link rel="apple-touch-icon" href="/assets/images/shared/joyforest-campervan-rental-logo-icon-180.png" sizes="180x180" />'],
    ['rel="manifest"', '<link rel="manifest" href="/manifest.webmanifest" />']
  ];
  const missing = tags.filter(([needle]) => !html.includes(needle)).map(([, tag]) => `    ${tag}`);
  if (!missing.length) return html;
  return html.replace(/<\/head>/i, `${missing.join("\n")}\n  </head>`);
}

function ensureWebPageSchema(html, page, brandName) {
  if (page.noindex || extractSchemaTypes(html).includes("WebPage")) return html;
  const schema = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${page.canonical}#webpage`,
    url: page.canonical,
    name: page.title,
    description: page.description,
    inLanguage: page.route.startsWith("/en") ? "en" : "zh-Hant",
    isPartOf: {
      "@type": "WebSite",
      "@id": `${SITE_ORIGIN}/#website`,
      url: `${SITE_ORIGIN}/`,
      name: brandName
    },
    ...(page.ogImage
      ? {
          primaryImageOfPage: {
            "@type": "ImageObject",
            url: page.ogImage,
            width: 1200,
            height: 630
          }
        }
      : {})
  };
  const block = `    <script type="application/ld+json" data-seo-managed="webpage">\n${JSON.stringify(schema, null, 2)}\n    </script>\n`;
  return html.replace(/<\/head>/i, `${block}  </head>`);
}

export function applyPageSeo(html, page, brandName) {
  return html.replace(/<head\b[^>]*>[\s\S]*?<\/head>/i, (head) => applySeoHead(head, page, brandName));
}

function applySeoHead(html, page, brandName) {
  const {
    title,
    description,
    canonical,
    ogImage,
    ogImageAlt,
    ogType,
    noindex,
    route
  } = page;

  let out = html;
  if (title) out = setTitle(out, title);
  if (description) out = setMetaContent(out, "name", "description", description);

  const robots = noindex
    ? (extractRobotsNoindex(out) ? extractMeta(out, "robots") : "noindex,follow")
    : "index,follow,max-image-preview:large";
  out = setMetaContent(out, "name", "robots", robots);
  if (canonical) out = setLinkHref(out, "canonical", canonical);

  if (noindex) return out;

  const locale = route.startsWith("/en") ? "en_US" : "zh_TW";
  out = setMetaContent(out, "property", "og:type", ogType || "website");
  out = setMetaContent(out, "property", "og:locale", locale);
  out = setMetaContent(out, "property", "og:site_name", brandName);
  if (title) out = setMetaContent(out, "property", "og:title", title);
  if (description) out = setMetaContent(out, "property", "og:description", description);
  if (canonical) out = setMetaContent(out, "property", "og:url", canonical.replace(/#.*$/, ""));
  if (ogImage) {
    out = setMetaContent(out, "property", "og:image", ogImage);
    if (ogImageAlt) out = setMetaContent(out, "property", "og:image:alt", ogImageAlt);
    out = setMetaContent(out, "property", "og:image:width", "1200");
    out = setMetaContent(out, "property", "og:image:height", "630");
    out = setMetaContent(out, "property", "og:image:type", "image/jpeg");
  }

  out = setMetaContent(out, "name", "twitter:card", "summary_large_image");
  if (title) out = setMetaContent(out, "name", "twitter:title", title);
  if (description) out = setMetaContent(out, "name", "twitter:description", description);
  if (ogImage) {
    out = setMetaContent(out, "name", "twitter:image", ogImage);
    if (ogImageAlt) out = setMetaContent(out, "name", "twitter:image:alt", ogImageAlt);
  }

  out = ensureFaviconBlock(out);
  if (!extractMeta(out, "theme-color")) {
    out = setMetaContent(out, "name", "theme-color", BRAND.themeColor);
  }
  if (!out.includes("Analytics placeholder:")) {
    out = out.replace(
      /<\/head>/i,
      "    <!-- Analytics placeholder: add GA4/GTM only after the measurement ID and consent policy are confirmed. -->\n  </head>"
    );
  }
  out = ensureWebPageSchema(out, page, brandName);
  return out;
}

export function buildPageRecord(rel, html, mapEntry = {}, { fromHtml = false } = {}) {
  const head = html.match(/<head\b[^>]*>[\s\S]*?<\/head>/i)?.[0] || "";
  const route = fileToRoute(rel);
  const detectedHero = extractHeroImage(html, rel);
  const heroImage = mapEntry.heroImageOverride
    ? mapEntry.heroImage
    : detectedHero || mapEntry.heroImage || "";
  const redirectsToResources = route === "/blog/" || route === "/en/blog/";
  const isRedirect = redirectsToResources || /<meta\s+http-equiv="refresh"/i.test(head);
  const restricted = /^(?:en\/)?(?:404\.html|pages\/(?:admin|e-sign-contract)[^/]*\.html)$/.test(rel);
  const currentNoindex = extractRobotsNoindex(head);
  const noindex = Boolean(isRedirect || restricted || (fromHtml ? currentNoindex : mapEntry.noindex ?? currentNoindex));
  const currentCanonical = extractCanonical(head);
  const canonical = redirectsToResources
    ? `${SITE_ORIGIN}${route.replace(/blog\/$/, "pages/resources/")}`
    : (fromHtml ? currentCanonical : mapEntry.canonical || currentCanonical)
      || (!noindex ? `${SITE_ORIGIN}${route}` : "");
  const schemaType = extractSchemaTypes(head);
  if (!noindex && !schemaType.includes("WebPage")) schemaType.push("WebPage");

  return {
    file: rel,
    route,
    title: (!fromHtml && mapEntry.title && decodeHtml(mapEntry.title)) || extractTitle(head),
    description: (!fromHtml && mapEntry.description && decodeHtml(mapEntry.description)) || extractMeta(head, "description"),
    canonical: canonical ? `${SITE_ORIGIN}${new URL(canonical, SITE_ORIGIN).pathname}` : "",
    heroImage,
    ...(mapEntry.heroImageOverride ? { heroImageOverride: true } : {}),
    ogImage: noindex ? "" : mapEntry.ogImage || extractMeta(head, "og:image"),
    ...(mapEntry.ogImageSourceOverride ? { ogImageSourceOverride: mapEntry.ogImageSourceOverride } : {}),
    ...(mapEntry.ogImageSource ? { ogImageSource: mapEntry.ogImageSource } : {}),
    ...(mapEntry.ogImageOverride ? { ogImageOverride: true } : {}),
    ...(mapEntry.ogImageKey ? { ogImageKey: mapEntry.ogImageKey } : {}),
    ...(mapEntry.ogImageGenerated ? { ogImageGenerated: true } : {}),
    ogImageAlt: mapEntry.ogImageAlt || extractOgImageAlt(head),
    ...(mapEntry.ogImageSourceAlt ? { ogImageSourceAlt: mapEntry.ogImageSourceAlt } : {}),
    ogType: mapEntry.ogType || inferOgType(route, head),
    schemaType,
    noindex
  };
}
