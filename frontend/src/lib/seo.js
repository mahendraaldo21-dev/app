export const SITE_URL = "https://lawanglimo.shop";
export const DEFAULT_TITLE = "Toko Lawanglimo Ambarawa - Alat Rumah Tangga";
export const DEFAULT_DESCRIPTION =
  "Toko Lawanglimo Ambarawa menyediakan alat rumah tangga dan kebutuhan harian berkualitas. Belanja langsung di toko Ambarawa atau pesan mudah lewat WhatsApp.";

export function slugify(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function productPath(product) {
  if (!product?.id) return "/shop";
  const slug = slugify(product.name);
  return slug ? `/produk/${slug}--${product.id}` : `/produk/${product.id}`;
}

export function extractProductId(slugOrId) {
  const raw = String(slugOrId || "").trim();
  if (!raw) return "";
  const idx = raw.lastIndexOf("--");
  return idx >= 0 ? raw.slice(idx + 2) : raw;
}

function upsertMeta(attrName, attrValue, content) {
  if (typeof document === "undefined") return;
  let el = document.head.querySelector(`meta[${attrName}="${attrValue}"]`);
  if (!content) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertCanonical(href) {
  if (typeof document === "undefined") return;
  let el = document.head.querySelector('link[rel="canonical"]');
  if (!href) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", "canonical");
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

function upsertJsonLd(data) {
  if (typeof document === "undefined") return;
  const existing = document.getElementById("ll-jsonld");
  if (!data) {
    if (existing) existing.remove();
    return;
  }
  const el = existing || document.createElement("script");
  el.id = "ll-jsonld";
  el.type = "application/ld+json";
  el.textContent = JSON.stringify(data);
  if (!existing) document.head.appendChild(el);
}

/** Update document title, meta description, OpenGraph, canonical URL, and JSON-LD. */
export function applyPageSeo({
  title = DEFAULT_TITLE,
  description = DEFAULT_DESCRIPTION,
  canonicalPath = "",
  image = "",
  type = "website",
  jsonLd = null,
} = {}) {
  if (typeof document === "undefined") return () => {};
  const url = canonicalPath ? `${SITE_URL}${canonicalPath}` : "";
  document.title = title;
  upsertMeta("name", "description", description);
  upsertMeta("property", "og:title", title);
  upsertMeta("property", "og:description", description);
  upsertMeta("property", "og:type", type);
  upsertMeta("property", "og:url", url);
  upsertMeta("property", "og:image", image);
  upsertCanonical(url);
  upsertJsonLd(jsonLd);

  return () => {
    document.title = DEFAULT_TITLE;
    upsertMeta("name", "description", DEFAULT_DESCRIPTION);
    upsertMeta("property", "og:title", "");
    upsertMeta("property", "og:description", "");
    upsertMeta("property", "og:type", "");
    upsertMeta("property", "og:url", "");
    upsertMeta("property", "og:image", "");
    upsertCanonical("");
    upsertJsonLd(null);
  };
}
