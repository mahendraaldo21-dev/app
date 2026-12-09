import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, formatRupiah, resolveImageUrl } from "@/lib/api";
import { useCart } from "@/lib/cart";
import { getPriceInfo, discountPercent } from "@/lib/pricing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { ArrowRight, ChevronLeft, ChevronRight, ImageOff, Search, ShoppingCart, ZoomIn, ZoomOut } from "lucide-react";
import { toast } from "sonner";

const getMinPrice = (p) => {
  const prices =
    Array.isArray(p.variants) && p.variants.length > 0
      ? p.variants.map((v) => Number(v.price))
      : [Number(p.price)];
  const m = Math.min(...prices);
  return Number.isFinite(m) ? m : 0;
};

const getProductImages = (p) =>
  [p?.image_url, p?.image_url_2]
    .map((url) => (typeof url === "string" ? url.trim() : ""))
    .filter((url, idx, arr) => Boolean(url) && arr.indexOf(url) === idx);

export default function ShopPage() {
  const [products, setProducts] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("products_cache")) || [];
    } catch {
      return [];
    }
  });
  const [categories, setCategories] = useState([]);
  const [activeCat, setActiveCat] = useState("");
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState("price-asc");
  const [variantPicker, setVariantPicker] = useState(null);
  const [zoomState, setZoomState] = useState(null);
  const { addItem } = useCart();
  const navigate = useNavigate();

  useEffect(() => {
    api
      .get("/products")
      .then((r) => {
        const data = r.data || [];
        setProducts(data);
        localStorage.setItem("products_cache", JSON.stringify(data));
      })
      .catch(() => {});
    api
      .get("/categories")
      .then((r) => setCategories(r.data || []))
      .catch(() => {});
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = products.filter((p) => {
      if (activeCat && p.category !== activeCat) return false;
      if (q && !String(p.name || "").toLowerCase().includes(q)) return false;
      return true;
    });

    if (sortBy === "price-asc") {
      list.sort((a, b) => getMinPrice(a) - getMinPrice(b));
    } else if (sortBy === "price-desc") {
      list.sort((a, b) => getMinPrice(b) - getMinPrice(a));
    } else if (sortBy === "name-asc") {
      list.sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "id"));
    }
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
    <div data-testid="shop-page" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 text-[#1F1B16]">
      {/* Header & Search/Sort Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
        <div>
          <div className="text-[13px] font-medium text-[#7B7266]">
            Katalog Toko Lawanglimo
          </div>
          <h1 className="mt-1 font-heading text-[32px] sm:text-[40px] font-medium tracking-[-0.02em] leading-[1.12] text-[#1F1B16]">
            Pilih barang kebutuhanmu
          </h1>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full lg:w-auto">
          <div className="relative w-full sm:w-72">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#7B7266]"
              strokeWidth={1.5}
            />
            <Input
              data-testid="search-input"
              placeholder="Cari produk"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-9 h-10 rounded-[10px] bg-white border-[#1F1B16]/10 text-[14px] text-[#1F1B16] placeholder:text-[#7B7266] focus-visible:ring-[#1E3A8A]"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label
              htmlFor="sort-select"
              className="text-[13px] text-[#5E554A] whitespace-nowrap"
            >
              Urutkan
            </label>
            <select
              id="sort-select"
              data-testid="sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="h-10 rounded-[10px] border border-[#1F1B16]/10 bg-white px-3 text-[14px] text-[#1F1B16] outline-none focus:border-[#1E3A8A] transition-colors duration-150"
            >
              <option value="price-asc">Termurah ke termahal</option>
              <option value="price-desc">Termahal ke termurah</option>
              <option value="name-asc">Nama A-Z</option>
            </select>
          </div>
        </div>
      </div>

      {/* Category Filter Bar */}
      <div className="mt-6 pt-5 border-t border-[#1F1B16]/10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div data-testid="category-filter" className="flex flex-wrap gap-2">
          <button
            data-testid="filter-all"
            onClick={() => setActiveCat("")}
            className={`h-9 px-3.5 rounded-[8px] text-[13px] font-medium border transition-colors duration-150 active:scale-[0.98] ${
              !activeCat
                ? "bg-[#1E3A8A] text-white border-[#1E3A8A]"
                : "bg-white text-[#1F1B16] border-[#1F1B16]/10 hover:bg-[#F3F1EC]"
            }`}
          >
            Semua
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              data-testid={`filter-${c.name}`}
              onClick={() => setActiveCat(c.name)}
              className={`h-9 px-3.5 rounded-[8px] text-[13px] font-medium border transition-colors duration-150 active:scale-[0.98] ${
                activeCat === c.name
                  ? "bg-[#1E3A8A] text-white border-[#1E3A8A]"
                  : "bg-white text-[#1F1B16] border-[#1F1B16]/10 hover:bg-[#F3F1EC]"
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        <div className="text-[13px] text-[#7B7266] tabular-nums shrink-0">
          {filtered.length} produk
        </div>
      </div>

      {/* Product Grid */}
      {filtered.length === 0 ? (
        <div
          data-testid="empty-state"
          className="mt-12 rounded-2xl border border-dashed border-[#1F1B16]/15 bg-white py-16 px-6 text-center text-[#5E554A]"
        >
          <p className="text-[15px] font-medium text-[#1F1B16]">
            Barang tidak ditemukan
          </p>
          <p className="text-[14px] mt-1 text-[#7B7266]">
            Coba ubah kategori atau kata kunci pencarian
          </p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
          {filtered.map((p) => (
            <ProductCard
              key={p.id}
              product={p}
              onAdd={() => handleAdd(p)}
              onBuy={() => handleBuyNow(p)}
              onZoom={(index) => setZoomState({ product: p, index })}
            />
          ))}
        </div>
      )}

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
    <div ref={containerRef} className="w-full h-full relative bg-[#F3F1EC]">
      {!resolvedSrc || failed ? (
        <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-[#7B7266] px-3 text-center">
          <ImageOff className="h-4 w-4 opacity-70" strokeWidth={1.5} />
          <span className="text-[12px]">
            {failed ? "Gambar belum tersedia" : "Tanpa gambar"}
          </span>
        </div>
      ) : (
        <>
          {!loaded && (
            <div
              className="absolute inset-0 bg-[#EFE9DF]"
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
              className={`w-full h-full object-cover transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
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
      className="bg-white rounded-2xl border border-[#1F1B16]/10 hover:border-[#1F1B16]/20 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors duration-150 overflow-hidden flex flex-col"
    >
      <div className="relative aspect-square bg-[#F3F1EC] overflow-hidden group">
        {activeImage ? (
          <button
            type="button"
            data-testid={`product-image-zoom-trigger-${product.id}`}
            onClick={() => onZoom(safeIndex)}
            aria-label={`Perbesar gambar ${product.name}`}
            className="block w-full h-full cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] focus-visible:ring-inset"
          >
            <LazyProductImage src={activeImage} alt={product.name} />
          </button>
        ) : (
          <LazyProductImage src="" alt={product.name} />
        )}

        {hasVariants && (
          <span className="pointer-events-none absolute top-3 left-3 inline-flex items-center bg-[#1F1B16]/85 text-white text-[11px] font-medium px-2 py-0.5 rounded-[6px] tabular-nums">
            {variants.length} {product.variant_label || "varian"}
          </span>
        )}
        {info.percent > 0 && (
          <span
            data-testid={`discount-badge-${product.id}`}
            className="pointer-events-none absolute top-3 right-3 inline-flex items-center bg-[#9B1C1C] text-white text-[11px] font-medium px-2 py-0.5 rounded-[6px] tabular-nums"
          >
            Diskon {info.percent}%
          </span>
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

      <div className="p-4 flex flex-col flex-1">
        <div className="text-[12px] text-[#7B7266]">
          {product.category || "Lain-lain"}
        </div>

        <h3 className="mt-1 font-heading text-[15px] font-medium leading-[1.35] line-clamp-2 text-[#1F1B16]">
          {product.name}
        </h3>

        {product.description && (
          <p className="mt-1 text-[13px] text-[#5E554A] line-clamp-2 leading-snug">
            {product.description}
          </p>
        )}

        <div className="mt-3">
          <div className="font-heading text-[17px] font-medium text-[#1F1B16] tabular-nums">
            {info.showRange ? (
              <>
                {formatRupiah(info.min)}{" "}
                <span className="text-[13px] font-normal text-[#5E554A]">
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
                className="text-[#7B7266] line-through"
              >
                {formatRupiah(info.original)}
              </span>
              <span className="rounded-[6px] bg-[#FDECEC] px-1.5 py-0.5 font-medium text-[#9B1C1C]">
                -{info.percent}%
              </span>
            </div>
          )}
        </div>

        <div className="mt-auto pt-4 flex flex-col sm:flex-row gap-2">
          <Button
            data-testid={`add-cart-btn-${product.id}`}
            onClick={onAdd}
            variant="outline"
            size="sm"
            className="h-9 rounded-[8px] w-full sm:flex-1 bg-[#F3F1EC] hover:bg-[#EAE6DD] border-[#1F1B16]/10 text-[#1F1B16] text-[13px] font-medium transition-colors duration-150 active:scale-[0.98]"
          >
            <ShoppingCart className="h-4 w-4 mr-1.5 text-[#5E554A]" strokeWidth={1.5} />
            Keranjang
          </Button>
          <Button
            data-testid={`buy-now-btn-${product.id}`}
            onClick={onBuy}
            size="sm"
            className="h-9 rounded-[8px] w-full sm:flex-1 bg-[#1E3A8A] hover:bg-[#172554] text-white text-[13px] font-medium transition-colors duration-150 active:scale-[0.98]"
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
        className="max-w-md rounded-2xl border-[#1F1B16]/10 bg-white text-[#1F1B16]"
      >
        <DialogHeader>
          <DialogTitle className="font-heading text-[18px] font-medium text-[#1F1B16]">
            {product.name}
          </DialogTitle>
          <DialogDescription className="text-[14px] text-[#5E554A]">
            Pilih {label.toLowerCase()} sebelum {action === "buy" ? "membeli" : "menambahkan ke keranjang"}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-2">
          <div className="text-[13px] font-medium text-[#5E554A] mb-3">{label}</div>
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
                      ? "bg-[#F3F1EC] text-[#7B7266]/60 border-[#1F1B16]/10 line-through cursor-not-allowed"
                      : active
                      ? "bg-[#1E3A8A] text-white border-[#1E3A8A]"
                      : "bg-white text-[#1F1B16] border-[#1F1B16]/10 hover:bg-[#F3F1EC]"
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
          <div className="mt-4 rounded-xl border border-[#1F1B16]/10 bg-[#FAF9F6] p-4">
            <div className="flex items-center justify-between gap-4">
              <span className="text-[14px] text-[#5E554A]">
                {label}:{" "}
                <span className="font-medium text-[#1F1B16]">{selected.name}</span>
              </span>
              <span className="text-right tabular-nums">
                <span className="block font-heading font-medium text-[18px] text-[#1F1B16]">
                  {formatRupiah(selected.price)}
                </span>
                {selectedPercent > 0 && (
                  <span
                    data-testid="variant-original-price"
                    className="block text-[12px] text-[#7B7266]"
                  >
                    <s>{formatRupiah(selected.original_price)}</s>{" "}
                    <span className="font-medium text-[#9B1C1C]">
                      -{selectedPercent}%
                    </span>
                  </span>
                )}
              </span>
            </div>
            <div className="mt-1 text-[12px] text-[#7B7266] tabular-nums">
              Stok tersedia: {selected.stock ?? 0}
            </div>
          </div>
        )}

        <div className="mt-4">
          <Button
            data-testid="variant-confirm-btn"
            onClick={confirm}
            className="w-full h-11 rounded-[10px] bg-[#1E3A8A] hover:bg-[#172554] text-white text-[14px] font-medium transition-colors duration-150 active:scale-[0.98]"
          >
            {action === "buy" ? "Beli Sekarang" : "Tambah ke Keranjang"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ImageZoomDialog({ state, onClose }) {
  const images = state ? getProductImages(state.product) : [];
  const [index, setIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    setIndex(state?.index ?? 0);
    setZoomed(false);
  }, [state]);

  useEffect(() => {
    if (!state || images.length <= 1) return;
    const onKeyDown = (e) => {
      if (e.key === "ArrowLeft") {
        setIndex((i) => (i - 1 + images.length) % images.length);
        setZoomed(false);
      } else if (e.key === "ArrowRight") {
        setIndex((i) => (i + 1) % images.length);
        setZoomed(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [state, images.length]);

  if (!state || images.length === 0) return null;

  const { product } = state;
  const safeIndex = Math.min(index, images.length - 1);
  const currentUrl = resolveImageUrl(images[safeIndex]);

  const prev = () => {
    setIndex((i) => (i - 1 + images.length) % images.length);
    setZoomed(false);
  };

  const next = () => {
    setIndex((i) => (i + 1) % images.length);
    setZoomed(false);
  };

  return (
    <Dialog open={!!state} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        data-testid="image-zoom-dialog"
        className="max-w-3xl w-[95vw] p-4 sm:p-6 rounded-2xl border-[#1F1B16]/10 bg-white text-[#1F1B16]"
      >
        <DialogHeader className="pr-8">
          <DialogTitle className="font-heading text-[18px] font-medium text-[#1F1B16] line-clamp-1">
            {product.name}
          </DialogTitle>
          <DialogDescription className="text-[13px] text-[#7B7266]">
            {product.category || "Katalog Toko Lawanglimo"}
            {images.length > 1 ? ` · Gambar ${safeIndex + 1} dari ${images.length}` : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="relative rounded-xl bg-[#F3F1EC] overflow-hidden">
          <div
            className={`w-full h-[58vh] sm:h-[65vh] ${
              zoomed
                ? "overflow-auto p-3 sm:p-4"
                : "overflow-hidden flex items-center justify-center p-2 sm:p-4"
            }`}
          >
            <img
              src={currentUrl}
              alt={`${product.name} (${safeIndex + 1})`}
              onClick={() => setZoomed((z) => !z)}
              className={`rounded-lg select-none transition-all duration-200 ${
                zoomed
                  ? "w-[175%] max-w-none h-auto mx-auto cursor-zoom-out"
                  : "max-h-full max-w-full object-contain cursor-zoom-in"
              }`}
            />
          </div>

          <button
            type="button"
            data-testid="zoom-toggle-btn"
            onClick={() => setZoomed((z) => !z)}
            aria-label={zoomed ? "Perkecil gambar" : "Perbesar gambar lebih dekat"}
            className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-[#1F1B16]/75 hover:bg-[#1F1B16] text-white text-[12px] font-medium px-3 py-1.5 transition-colors"
          >
            {zoomed ? (
              <>
                <ZoomOut className="h-3.5 w-3.5" />
                Normal
              </>
            ) : (
              <>
                <ZoomIn className="h-3.5 w-3.5" />
                Zoom
              </>
            )}
          </button>

          {images.length > 1 && (
            <>
              <button
                type="button"
                data-testid="zoom-prev-btn"
                onClick={prev}
                aria-label="Gambar sebelumnya"
                className="absolute left-3 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/90 hover:bg-white text-[#1F1B16] shadow-sm border border-[#1F1B16]/10 transition-colors"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                data-testid="zoom-next-btn"
                onClick={next}
                aria-label="Gambar berikutnya"
                className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/90 hover:bg-white text-[#1F1B16] shadow-sm border border-[#1F1B16]/10 transition-colors"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}
        </div>

        {images.length > 1 && (
          <div className="flex items-center justify-center gap-2.5 pt-1">
            {images.map((img, idx) => (
              <button
                key={idx}
                type="button"
                data-testid={`zoom-thumb-${idx}`}
                onClick={() => {
                  setIndex(idx);
                  setZoomed(false);
                }}
                aria-label={`Pilih gambar ${idx + 1}`}
                className={`w-14 h-14 rounded-lg overflow-hidden border-2 transition-all ${
                  idx === safeIndex
                    ? "border-[#1E3A8A] ring-2 ring-[#1E3A8A]/20"
                    : "border-transparent opacity-65 hover:opacity-100"
                }`}
              >
                <img
                  src={resolveImageUrl(img)}
                  alt={`${product.name} thumbnail ${idx + 1}`}
                  className="w-full h-full object-cover"
                />
              </button>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
