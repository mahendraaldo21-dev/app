import React, { useEffect, useMemo, useRef, useState } from "react";
import "./CommercePages.css";
import { Link, useNavigate } from "react-router-dom";
import { api, formatRupiah, resolveImageUrl } from "@/lib/api";
import { useCart } from "@/lib/cart";
import { getPriceInfo, discountPercent } from "@/lib/pricing";
import { applyPageSeo, productPath } from "@/lib/seo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { ArrowRight, ImageOff, LayoutGrid, PackageSearch, Pin, Search, ShoppingBag, ShoppingCart, Star, ZoomIn } from "lucide-react";
import ImageZoomDialog, { getProductImages } from "@/components/ImageZoomDialog";
import { toast } from "sonner";

const getMinPrice = (p) => {
  const prices =
    Array.isArray(p.variants) && p.variants.length > 0
      ? p.variants.map((v) => Number(v.price))
      : [Number(p.price)];
  const m = Math.min(...prices);
  return Number.isFinite(m) ? m : 0;
};

export default function ShopPage() {
  const [products, setProducts] = useState(() => {
    try {
      const cached = JSON.parse(localStorage.getItem("products_cache"));
      return Array.isArray(cached) ? cached : [];
    } catch {
      return [];
    }
  });
  const [categories, setCategories] = useState([]);
  const [catalogStatus, setCatalogStatus] = useState("loading");
  const [activeCat, setActiveCat] = useState("");
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState("price-asc");
  const [variantPicker, setVariantPicker] = useState(null);
  const [zoomState, setZoomState] = useState(null);
  const { addItem } = useCart();
  const navigate = useNavigate();

  useEffect(() => {
    return applyPageSeo({
      title: "Katalog Alat Rumah Tangga - Toko Lawanglimo Ambarawa",
      description:
        "Cari alat rumah tangga dan kebutuhan harian di Toko Lawanglimo Ambarawa. Bisa ambil di toko atau pesan lewat WhatsApp.",
      canonicalPath: "/shop",
    });
  }, []);

  useEffect(() => {
    api
      .get("/products")
      .then((r) => {
        if (!Array.isArray(r.data)) throw new Error("Invalid product catalog");
        setProducts(r.data);
        setCatalogStatus("ready");
        try {
          localStorage.setItem("products_cache", JSON.stringify(r.data));
        } catch {
          // The catalog still works without browser storage.
        }
      })
      .catch(() => setCatalogStatus("error"));
    api
      .get("/categories")
      .then((r) => setCategories(Array.isArray(r.data) ? r.data : []))
      .catch(() => {});
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = products.filter((p) => {
      if (activeCat && p.category !== activeCat) return false;
      if (q && !String(p.name || "").toLowerCase().includes(q)) return false;
      return true;
    });

    list.sort((a, b) => {
      const pinDiff = (b.is_pinned ? 1 : 0) - (a.is_pinned ? 1 : 0);
      if (pinDiff !== 0) return pinDiff;
      if (sortBy === "price-asc") return getMinPrice(a) - getMinPrice(b);
      if (sortBy === "price-desc") return getMinPrice(b) - getMinPrice(a);
      if (sortBy === "name-asc") {
        return String(a.name || "").localeCompare(String(b.name || ""), "id");
      }
      return 0;
    });
    return list;
  }, [products, activeCat, query, sortBy]);

  const hasVariants = (p) => Array.isArray(p.variants) && p.variants.length > 0;

  const doAdd = (p, variant = null) => {
    addItem(p, 1, variant);
    toast.success(
      `${p.name}${variant ? ` (${variant.name})` : ""} ditambahkan ke keranjang`
    );
  };

  const handleAdd = (p) => {
    if (hasVariants(p)) {
      setVariantPicker({ product: p, action: "cart" });
    } else {
      doAdd(p);
    }
  };

  const handleBuyNow = (p) => {
    if (hasVariants(p)) {
      setVariantPicker({ product: p, action: "buy" });
    } else {
      addItem(p, 1);
      navigate("/cart");
    }
  };

  const onVariantConfirm = (variant) => {
    const { product, action } = variantPicker;
    doAdd(product, variant);
    setVariantPicker(null);
    if (action === "buy") navigate("/cart");
  };

  return (
    <div data-testid="shop-page" className="store-wrap commerce-page">
      <header className="commerce-hero">
        <div>
          <p className="commerce-hero-location">Toko Lawanglimo · Ambarawa</p>
          <h1>Katalog produk</h1>
          <p className="commerce-hero-description">Cari alat dapur dan perlengkapan rumah dari toko kami.</p>
        </div>
        <Link to="/cart" className="commerce-hero-link">
          <ShoppingBag size={18} aria-hidden="true" /> Lihat keranjang
        </Link>
      </header>

      <div className="catalog-layout">
        <aside className="catalog-categories" aria-label="Kategori katalog">
          <h2>Kategori</h2>
          <div data-testid="category-filter" className="catalog-category-list" role="group" aria-label="Kategori produk">
            <button type="button" data-testid="filter-all" aria-pressed={!activeCat} onClick={() => setActiveCat("")}>
              <LayoutGrid size={15} aria-hidden="true" /> Semua produk
            </button>
            {categories.map((c) => (
              <button type="button" key={c.id} data-testid={`filter-${c.name}`}
                onClick={() => setActiveCat(c.name)} aria-pressed={activeCat === c.name}>
                {c.name}
              </button>
            ))}
          </div>
        </aside>

        <section className="catalog-results" aria-label="Hasil katalog">
          <div className="catalog-toolbar">
            <div className="catalog-search">
              <Search size={18} aria-hidden="true" />
              <Input data-testid="search-input" type="search" aria-label="Cari produk"
                placeholder="Cari nama produk" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            <label className="catalog-sort">
              <span>Urutkan</span>
              <select id="sort-select" data-testid="sort-select" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                <option value="price-asc">Termurah ke termahal</option>
                <option value="price-desc">Termahal ke termurah</option>
                <option value="name-asc">Nama A–Z</option>
              </select>
            </label>
          </div>

          <div className="catalog-results-title">
            <h2>{activeCat || "Semua produk"}</h2>
            <span aria-live="polite">
              {(products.length > 0 || catalogStatus === "ready") && (filtered.length + " produk")}
            </span>
          </div>

          {filtered.length > 0 ? (
            <div className="catalog-grid">
              {filtered.map((p) => (
                <ProductCard key={p.id} product={p} onAdd={() => handleAdd(p)}
                  onBuy={() => handleBuyNow(p)} onZoom={(index) => setZoomState({ product: p, index })} />
              ))}
            </div>
          ) : (
            <div data-testid="empty-state" className="catalog-empty">
              <PackageSearch size={29} aria-hidden="true" />
              <p role="status">
                {products.length === 0 && catalogStatus === "loading" && "Memuat katalog…"}
                {products.length === 0 && catalogStatus === "error" && "Katalog belum bisa dimuat. Muat ulang halaman untuk mencoba lagi."}
                {(products.length > 0 || catalogStatus === "ready") && "Barang tidak ditemukan. Coba ubah kategori atau kata kunci."}
              </p>
              {products.length > 0 && (query || activeCat) && (
                <Button variant="outline" onClick={() => { setQuery(""); setActiveCat(""); }}>
                  Hapus filter
                </Button>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Variant Picker Dialog */}
      <VariantPickerDialog
        state={variantPicker}
        onClose={() => setVariantPicker(null)}
        onConfirm={onVariantConfirm}
      />

      {/* Image Zoom Lightbox */}
      <ImageZoomDialog
        state={zoomState}
        onClose={() => setZoomState(null)}
      />
    </div>
  );
}

function LazyProductImage({ src, alt }) {
  const containerRef = useRef(null);
  const [inView, setInView] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  const resolvedSrc = src ? resolveImageUrl(src) : "";

  useEffect(() => {
    setLoaded(false);
    setFailed(false);
  }, [resolvedSrc]);

  useEffect(() => {
    if (!resolvedSrc || inView) return;
    const node = containerRef.current;
    if (!node) return;

    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: "120px 0px", threshold: 0.01 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [resolvedSrc, inView]);

  return (
    <div ref={containerRef} className="w-full h-full relative bg-muted">
      {!resolvedSrc || failed ? (
        <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-muted-foreground px-3 text-center">
          <ImageOff className="h-4 w-4 opacity-70" strokeWidth={1.5} />
          <span className="text-[12px]">
            {failed ? "Gambar belum tersedia" : "Tanpa gambar"}
          </span>
        </div>
      ) : (
        <>
          {!loaded && (
            <div
              className="absolute inset-0 bg-muted"
              aria-hidden="true"
            />
          )}
          {inView && (
            <img
              src={resolvedSrc}
              alt={alt}
              loading="lazy"
              decoding="async"
              onLoad={() => setLoaded(true)}
              onError={() => setFailed(true)}
              className={`w-full h-full object-cover transition-opacity duration-300 ease-out ${
                loaded ? "opacity-100" : "opacity-0"
              }`}
            />
          )}
        </>
      )}
    </div>
  );
}

function ProductCard({ product, onAdd, onBuy, onZoom }) {
  const variants = Array.isArray(product.variants) ? product.variants : [];
  const hasVariants = variants.length > 0;
  const info = getPriceInfo(product);
  const images = getProductImages(product);
  const [imgIndex, setImgIndex] = useState(0);
  const safeIndex = images.length > 0 ? Math.min(imgIndex, images.length - 1) : 0;
  const activeImage = images[safeIndex] || "";

  return (
    <div
      data-testid={`product-card-${product.id}`}
      className="store-product-card bg-card rounded-2xl border border-border hover:border-input shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors duration-150 overflow-hidden flex flex-col"
    >
      <div className="catalog-product-media relative aspect-square bg-muted overflow-hidden group">
        {activeImage ? (
          <button
            type="button"
            data-testid={`product-image-zoom-trigger-${product.id}`}
            onClick={() => onZoom(safeIndex)}
            aria-label={`Perbesar gambar ${product.name}`}
            className="block w-full h-full cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          >
            <LazyProductImage src={activeImage} alt={product.name} />
          </button>
        ) : (
          <LazyProductImage src="" alt={product.name} />
        )}

        {(product.is_pinned || hasVariants || info.percent > 0) && (
          <div className="catalog-card-tags">
            {product.is_pinned && (
              <span data-testid={`recommended-badge-${product.id}`} className="inline-flex items-center gap-1 rounded-md bg-brand px-1.5 py-0.5 text-[10px] font-bold text-white">
                <Pin className="h-3 w-3" aria-hidden="true" /> Rekomendasi
              </span>
            )}
            {info.percent > 0 && (
              <span data-testid={`discount-badge-${product.id}`} className="rounded-md bg-destructive px-1.5 py-0.5 text-[10px] font-bold text-white">
                Diskon {info.percent}%
              </span>
            )}
            {hasVariants && (
              <span className="rounded-md bg-[#111b32]/90 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                {variants.length} {product.variant_label || "varian"}
              </span>
            )}
          </div>
        )}

        {activeImage && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-2.5 right-2.5 inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#1F1B16]/65 text-white opacity-85 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity duration-150"
          >
            <ZoomIn className="h-3.5 w-3.5" strokeWidth={1.75} />
          </span>
        )}

        {images.length > 1 && (
          <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1.5 rounded-full bg-[#1F1B16]/55 px-2 py-1 backdrop-blur-[2px]">
            {images.map((_, idx) => (
              <button
                key={idx}
                type="button"
                data-testid={`product-image-dot-${product.id}-${idx}`}
                aria-label={`Lihat gambar ${idx + 1} ${product.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setImgIndex(idx);
                }}
                className={`h-1.5 rounded-full transition-all duration-150 ${
                  idx === safeIndex
                    ? "w-4 bg-white"
                    : "w-1.5 bg-white/55 hover:bg-white/85"
                }`}
              />
            ))}
          </div>
        )}
      </div>

      <div className="p-2.5 sm:p-4 flex flex-col flex-1">
        <div className="flex items-center justify-between gap-2 text-[12px] text-muted-foreground">
          <span className="truncate">{product.category || "Lain-lain"}</span>
          {(Number(product.review_count) || 0) > 0 && (
            <span
              data-testid={`card-rating-${product.id}`}
              className="inline-flex items-center gap-1 shrink-0 font-medium text-foreground tabular-nums"
            >
              <Star className="h-3 w-3 text-gold-ink fill-gold-ink" />
              {product.rating_avg}
              <span className="font-normal text-muted-foreground">({product.review_count})</span>
            </span>
          )}
        </div>

        <Link
          to={productPath(product)}
          data-testid={`product-detail-link-${product.id}`}
          className="group/link block"
        >
          <h3 className="catalog-card-name mt-1 font-heading leading-[1.25] line-clamp-2 text-foreground group-hover/link:text-brand-ink transition-colors">
            {product.name}
          </h3>

          {product.description && (
            <p className="mt-1 text-[13px] text-muted-foreground line-clamp-2 leading-snug">
              {product.description}
            </p>
          )}
        </Link>

        <div className="catalog-card-prices">
          <div className="store-product-price font-heading text-[18px] font-semibold tabular-nums">
            {info.showRange ? (
              <>
                {formatRupiah(info.min)}{" "}
                <span className="text-[13px] font-normal text-muted-foreground">
                  – {formatRupiah(info.max)}
                </span>
              </>
            ) : (
              formatRupiah(info.min)
            )}
          </div>
          {info.percent > 0 && (
            <div className="mt-1 flex items-center gap-2 text-[12px] tabular-nums">
              <span
                data-testid={`original-price-${product.id}`}
                className="text-muted-foreground line-through"
              >
                {formatRupiah(info.original)}
              </span>
              <span className="rounded-[6px] bg-danger-soft px-1.5 py-0.5 font-medium text-danger-ink">
                -{info.percent}%
              </span>
            </div>
          )}
        </div>

        <div className="catalog-card-actions">
          <Button
            data-testid={`add-cart-btn-${product.id}`}
            onClick={onAdd}
            variant="outline"
            size="sm"
            className="h-9 rounded-[8px] w-full sm:flex-1 bg-muted hover:bg-accent border-border text-foreground text-[12px] font-medium transition-colors duration-150 active:scale-[0.98]"
          >
            <ShoppingCart className="h-4 w-4 mr-1.5 text-muted-foreground" strokeWidth={1.5} />
            Keranjang
          </Button>
          <Button
            data-testid={`buy-now-btn-${product.id}`}
            onClick={onBuy}
            size="sm"
            className="h-9 rounded-[8px] bg-brand hover:bg-brand-hover text-white text-[13px] font-medium transition-colors duration-150 active:scale-[0.98]"
          >
            Beli
            <ArrowRight className="h-4 w-4 ml-1.5" strokeWidth={1.5} />
          </Button>
        </div>
      </div>
    </div>
  );
}

function VariantPickerDialog({ state, onClose, onConfirm }) {
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    setSelected(null);
  }, [state]);

  if (!state) return null;
  const { product, action } = state;
  const variants = product.variants || [];
  const label = product.variant_label || "Varian";

  const confirm = () => {
    if (!selected) {
      toast.error(`Pilih ${label.toLowerCase()} dulu`);
      return;
    }
    if ((selected.stock ?? 0) <= 0) {
      toast.error(`${label} ${selected.name} sedang habis`);
      return;
    }
    onConfirm(selected);
  };

  const selectedPercent = selected
    ? discountPercent(selected.original_price, selected.price)
    : 0;

  return (
    <Dialog open={!!state} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        data-testid="variant-picker-dialog"
        className="max-w-md rounded-2xl border-border bg-card text-foreground"
      >
        <DialogHeader>
          <DialogTitle className="font-heading text-[18px] font-medium text-foreground">
            {product.name}
          </DialogTitle>
          <DialogDescription className="text-[14px] text-muted-foreground">
            Pilih {label.toLowerCase()} sebelum {action === "buy" ? "membeli" : "menambahkan ke keranjang"}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-2">
          <div className="text-[13px] font-medium text-muted-foreground mb-3">{label}</div>
          <div className="flex flex-wrap gap-2">
            {variants.map((v, i) => {
              const active = selected?.name === v.name;
              const out = (v.stock ?? 0) <= 0;
              return (
                <button
                  key={i}
                  data-testid={`variant-option-${v.name}`}
                  disabled={out}
                  onClick={() => setSelected(v)}
                  className={`h-9 px-3.5 rounded-[8px] text-[13px] font-medium border transition-colors duration-150 ${
                    out
                      ? "bg-muted text-muted-foreground/60 border-border line-through cursor-not-allowed"
                      : active
                      ? "bg-brand text-white border-ring"
                      : "bg-card text-foreground border-border hover:bg-muted"
                  }`}
                >
                  {v.name}
                  {out && <span className="ml-1 text-[11px]">(habis)</span>}
                </button>
              );
            })}
          </div>
        </div>

        {selected && (
          <div className="mt-4 rounded-xl border border-border bg-background p-4">
            <div className="flex items-center justify-between gap-4">
              <span className="text-[14px] text-muted-foreground">
                {label}:{" "}
                <span className="font-medium text-foreground">{selected.name}</span>
              </span>
              <span className="text-right tabular-nums">
                <span className="block font-heading font-medium text-[18px] text-foreground">
                  {formatRupiah(selected.price)}
                </span>
                {selectedPercent > 0 && (
                  <span
                    data-testid="variant-original-price"
                    className="block text-[12px] text-muted-foreground"
                  >
                    <s>{formatRupiah(selected.original_price)}</s>{" "}
                    <span className="font-medium text-danger-ink">
                      -{selectedPercent}%
                    </span>
                  </span>
                )}
              </span>
            </div>
            <div className="mt-1 text-[12px] text-muted-foreground tabular-nums">
              Stok tersedia: {selected.stock ?? 0}
            </div>
          </div>
        )}

        <div className="mt-4">
          <Button
            data-testid="variant-confirm-btn"
            onClick={confirm}
            className="w-full h-11 rounded-[10px] bg-brand hover:bg-brand-hover text-white text-[14px] font-medium transition-colors duration-150 active:scale-[0.98]"
          >
            {action === "buy" ? "Beli Sekarang" : "Tambah ke Keranjang"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
