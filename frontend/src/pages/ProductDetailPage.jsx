import CodeNotice from "@/components/CodeNotice";
import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, formatRupiah, resolveImageUrl, STORE_INFO } from "@/lib/api";
import { useCart } from "@/lib/cart";
import { discountPercent, getPriceInfo } from "@/lib/pricing";
import { applyPageSeo, extractProductId, productPath, SITE_URL } from "@/lib/seo";
import ImageZoomDialog, { getProductImages } from "@/components/ImageZoomDialog";
import { StarDisplay, VerifiedReviewForm } from "@/components/StarRating";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  ImageOff,
  MapPin,
  MessageSquarePlus,
  Minus,
  Pin,
  Plus,
  Share2,
  ShoppingCart,
  Star,
  ZoomIn,
} from "lucide-react";
import { toast } from "sonner";

function findCachedProduct(productId) {
  try {
    const list = JSON.parse(localStorage.getItem("products_cache") || "[]");
    return Array.isArray(list) ? list.find((p) => p.id === productId) || null : null;
  } catch {
    return null;
  }
}

export default function ProductDetailPage() {
  const { slug } = useParams();
  const productId = extractProductId(slug);
  const navigate = useNavigate();
  const { addItem } = useCart();

  const [product, setProduct] = useState(() => findCachedProduct(productId));
  const [loading, setLoading] = useState(() => !findCachedProduct(productId));
  const [notFound, setNotFound] = useState(false);
  const [imgIndex, setImgIndex] = useState(0);
  const [failedImg, setFailedImg] = useState(false);
  const [selectedVariant, setSelectedVariant] = useState(null);
  const [qty, setQty] = useState(1);
  const [zoomState, setZoomState] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [ratingAvg, setRatingAvg] = useState(0);
  const [reviewCount, setReviewCount] = useState(0);
  const [showReviewForm, setShowReviewForm] = useState(false);

  useEffect(() => {
    let active = true;
    const cached = findCachedProduct(productId);
    setProduct(cached);
    setLoading(!cached);
    setNotFound(false);
    setImgIndex(0);
    setSelectedVariant(null);
    setQty(1);
    setReviews([]);
    setRatingAvg(Number(cached?.rating_avg) || 0);
    setReviewCount(Number(cached?.review_count) || 0);
    setShowReviewForm(false);

    if (!productId) {
      setLoading(false);
      setNotFound(true);
      return () => {
        active = false;
      };
    }

    api
      .get(`/products/${encodeURIComponent(productId)}`)
      .then((r) => {
        if (!active) return;
        setProduct(r.data);
        setNotFound(false);
      })
      .catch((err) => {
        if (!active) return;
        if (err?.response?.status === 404 || !cached) {
          setNotFound(true);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    api
      .get(`/products/${encodeURIComponent(productId)}/reviews`)
      .then((r) => {
        if (!active) return;
        setReviews(r.data?.reviews || []);
        setRatingAvg(Number(r.data?.rating_avg) || 0);
        setReviewCount(Number(r.data?.review_count) || 0);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [productId]);

  const images = getProductImages(product);
  const safeImgIndex = images.length > 0 ? Math.min(imgIndex, images.length - 1) : 0;
  const activeImageUrl = images[safeImgIndex] ? resolveImageUrl(images[safeImgIndex]) : "";

  useEffect(() => {
    setFailedImg(false);
  }, [activeImageUrl]);

  useEffect(() => {
    if (!product) return undefined;
    const priceInfo = getPriceInfo(product);
    const canonical = productPath(product);
    const rawDesc = String(product.description || "").trim();
    const desc =
      rawDesc.length > 0
        ? rawDesc.slice(0, 155)
        : `${product.name} tersedia di ${STORE_INFO.name} Ambarawa dengan harga ${formatRupiah(priceInfo.min)}. Bisa ambil di toko atau pesan lewat WhatsApp.`;

    const absoluteImages = getProductImages(product).map((img) => {
      const r = resolveImageUrl(img);
      return r.startsWith("http") ? r : `${SITE_URL}${r.startsWith("/") ? "" : "/"}${r}`;
    });

    const variants = Array.isArray(product.variants) ? product.variants : [];
    const inStock =
      variants.length > 0
        ? variants.some((v) => (Number(v.stock) || 0) > 0)
        : (Number(product.stock) || 0) > 0;

    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "Product",
      name: product.name,
      description: rawDesc || desc,
      category: product.category || "Alat Rumah Tangga",
      image: absoluteImages,
      brand: {
        "@type": "Brand",
        name: STORE_INFO.name,
      },
      offers: {
        "@type": "Offer",
        url: `${SITE_URL}${canonical}`,
        priceCurrency: "IDR",
        price: String(priceInfo.min || 0),
        availability: inStock
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
        seller: {
          "@type": "LocalBusiness",
          name: `${STORE_INFO.name} Ambarawa`,
          address: {
            "@type": "PostalAddress",
            addressLocality: "Ambarawa",
            addressRegion: "Jawa Tengah",
            addressCountry: "ID",
          },
        },
      },
    };

    if (reviewCount > 0 && ratingAvg > 0) {
      jsonLd.aggregateRating = {
        "@type": "AggregateRating",
        ratingValue: String(ratingAvg),
        reviewCount: String(reviewCount),
      };
      if (reviews.length > 0) {
        jsonLd.review = reviews.slice(0, 5).map((rev) => ({
          "@type": "Review",
          author: { "@type": "Person", name: rev.reviewer_name || "Pembeli" },
          reviewRating: {
            "@type": "Rating",
            ratingValue: String(rev.rating || 5),
            bestRating: "5",
            worstRating: "1",
          },
          reviewBody: rev.comment || "",
        }));
      }
    }

    return applyPageSeo({
      title: `${product.name} - ${STORE_INFO.name} Ambarawa`,
      description: desc,
      canonicalPath: canonical,
      image: absoluteImages[0] || `${SITE_URL}/assets/logo.png`,
      type: "product",
      jsonLd,
    });
  }, [product, ratingAvg, reviewCount, reviews]);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid md:grid-cols-2 gap-8 animate-pulse">
          <div className="aspect-square rounded-2xl bg-muted" />
          <div className="space-y-4 py-4">
            <div className="h-4 w-28 rounded bg-muted" />
            <div className="h-8 w-3/4 rounded bg-muted" />
            <div className="h-6 w-40 rounded bg-muted" />
            <div className="h-24 w-full rounded bg-muted" />
          </div>
        </div>
      </div>
    );
  }

  if (notFound || !product) {
    return (
      <div data-testid="product-not-found" className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center text-foreground">
        <h1 className="font-heading text-2xl sm:text-3xl font-medium">Produk tidak ditemukan</h1>
        <p className="mt-2 text-muted-foreground">Barang ini mungkin sudah dihapus atau link berubah.</p>
        <Link to="/shop">
          <Button className="mt-6 rounded-[10px] bg-brand hover:bg-brand-hover text-white">
            <ArrowLeft className="mr-2 h-4 w-4" /> Kembali ke Katalog
          </Button>
        </Link>
      </div>
    );
  }

  const variants = Array.isArray(product.variants) ? product.variants : [];
  const hasVariants = variants.length > 0;
  const variantLabel = product.variant_label || "Varian";
  const info = getPriceInfo(product);

  const activePrice = selectedVariant ? selectedVariant.price : info.min;
  const activeOriginal = selectedVariant ? selectedVariant.original_price : info.original;
  const activePercent = selectedVariant
    ? discountPercent(selectedVariant.original_price, selectedVariant.price)
    : info.percent;
  const showRange = !selectedVariant && info.showRange;

  const ensureReady = () => {
    if (hasVariants && !selectedVariant) {
      toast.error(`Pilih ${variantLabel.toLowerCase()} dulu`);
      return false;
    }
    if (hasVariants && (selectedVariant.stock ?? 0) <= 0) {
      toast.error(`${variantLabel} ${selectedVariant.name} sedang habis`);
      return false;
    }
    return true;
  };

  const handleAdd = () => {
    if (!ensureReady()) return;
    addItem(product, qty, selectedVariant);
    toast.success(
      `${product.name}${selectedVariant ? ` (${selectedVariant.name})` : ""} ditambahkan ke keranjang`
    );
  };

  const handleBuy = () => {
    if (!ensureReady()) return;
    addItem(product, qty, selectedVariant);
    navigate("/cart");
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}${productPath(product)}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${product.name} - ${STORE_INFO.name}`,
          url: shareUrl,
        });
        return;
      } catch {
        // Pengguna membatalkan atau browser tidak mendukung -> fallback salin
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success("Link produk disalin");
    } catch {
      toast.error("Gagal menyalin link");
    }
  };

  return (
    <div data-testid="product-detail-page" className="store-wrap py-5 sm:py-8">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-[13px] text-muted-foreground mb-6">
        <Link to="/" className="hover:text-foreground">Beranda</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <Link to="/shop" className="hover:text-foreground">Belanja</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="text-foreground font-medium line-clamp-1">{product.name}</span>
      </nav>

      <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-4 lg:gap-8 items-start">
        {/* Galeri gambar */}
        <div>
          <div className="relative aspect-square rounded-2xl bg-muted border border-border overflow-hidden group">
            {activeImageUrl && !failedImg ? (
              <button
                type="button"
                data-testid="detail-image-zoom-trigger"
                onClick={() => setZoomState({ product, index: safeImgIndex })}
                aria-label={`Perbesar gambar ${product.name}`}
                className="block w-full h-full cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              >
                <img
                  src={activeImageUrl}
                  alt={product.name}
                  onError={() => setFailedImg(true)}
                  className="w-full h-full object-cover"
                />
              </button>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-muted-foreground">
                <ImageOff className="h-6 w-6 opacity-70" strokeWidth={1.5} />
                <span className="text-[13px]">
                  {failedImg ? "Gambar belum tersedia" : "Tanpa gambar"}
                </span>
              </div>
            )}

            {product.is_pinned && (
              <span className="pointer-events-none absolute top-3 left-3 inline-flex items-center gap-1 bg-brand text-white text-[11px] font-medium px-2.5 py-1 rounded-[6px] shadow-sm">
                <Pin className="h-3 w-3 fill-current" strokeWidth={1.75} />
                Rekomendasi
              </span>
            )}

            {activePercent > 0 && (
              <span className="pointer-events-none absolute top-3 right-3 inline-flex items-center bg-destructive text-white text-[11px] font-medium px-2.5 py-1 rounded-[6px] tabular-nums">
                Diskon {activePercent}%
              </span>
            )}

            {activeImageUrl && !failedImg && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-[#1F1B16]/70 text-white text-[12px] px-3 py-1 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
              >
                <ZoomIn className="h-3.5 w-3.5" />
                Perbesar
              </span>
            )}
          </div>

          {images.length > 1 && (
            <div className="mt-3 flex items-center gap-3">
              {images.map((img, idx) => (
                <button
                  key={idx}
                  type="button"
                  data-testid={`detail-thumb-${idx}`}
                  onClick={() => setImgIndex(idx)}
                  aria-label={`Lihat gambar ${idx + 1}`}
                  className={`w-20 h-20 rounded-xl overflow-hidden border-2 bg-muted transition-all ${
                    idx === safeImgIndex
                      ? "border-ring ring-2 ring-ring/20"
                      : "border-transparent opacity-70 hover:opacity-100"
                  }`}
                >
                  <img
                    src={resolveImageUrl(img)}
                    alt={`${product.name} (${idx + 1})`}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Detail produk */}
        <div className="bg-card rounded-2xl border border-border p-4 sm:p-7 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[13px] font-medium text-muted-foreground">
              {product.category || "Alat Rumah Tangga"}
            </span>
            <button
              type="button"
              data-testid="detail-share-btn"
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground hover:text-brand-ink transition-colors"
            >
              <Share2 className="h-4 w-4" />
              Bagikan
            </button>
          </div>

          <h1 className="mt-2 font-heading text-[26px] sm:text-[32px] font-medium tracking-[-0.02em] leading-[1.18] text-foreground">
            {product.name}
          </h1>
          <CodeNotice product={product} />

          {reviewCount > 0 && (
            <a
              href="#ulasan-pembeli"
              className="mt-2 inline-flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-brand-ink transition-colors"
            >
              <Star className="h-4 w-4 text-gold-ink fill-gold-ink" />
              <span className="font-medium text-foreground">{ratingAvg}</span>
              <span>({reviewCount} ulasan)</span>
            </a>
          )}

          <div className="mt-4">
            <div data-testid="detail-price" className="font-heading text-[26px] font-medium text-foreground tabular-nums">
              {showRange ? (
                <>
                  {formatRupiah(info.min)}{" "}
                  <span className="text-[16px] font-normal text-muted-foreground">
                    – {formatRupiah(info.max)}
                  </span>
                </>
              ) : (
                formatRupiah(activePrice)
              )}
            </div>
            {activePercent > 0 && (
              <div className="mt-1 flex items-center gap-2 text-[13px] tabular-nums">
                <span className="text-muted-foreground line-through">
                  {formatRupiah(activeOriginal)}
                </span>
                <span className="rounded-[6px] bg-danger-soft px-2 py-0.5 font-medium text-danger-ink">
                  Hemat {activePercent}%
                </span>
              </div>
            )}
          </div>

          {/* Pilihan varian */}
          {hasVariants && (
            <div className="mt-6 pt-5 border-t border-border">
              <div className="text-[13px] font-medium text-muted-foreground mb-2.5">
                Pilih {variantLabel}
              </div>
              <div className="flex flex-wrap gap-2">
                {variants.map((v, i) => {
                  const active = selectedVariant?.name === v.name;
                  const out = (v.stock ?? 0) <= 0;
                  return (
                    <button
                      key={i}
                      type="button"
                      data-testid={`detail-variant-${v.name}`}
                      disabled={out}
                      onClick={() => setSelectedVariant(v)}
                      className={`h-9 px-3.5 rounded-[8px] text-[13px] font-medium border transition-colors ${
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
              {selectedVariant && (
                <div className="mt-2 text-[12px] text-muted-foreground tabular-nums">
                  Stok tersedia: {selectedVariant.stock ?? 0}
                </div>
              )}
            </div>
          )}

          {!hasVariants && (
            <div className="mt-3 text-[13px] text-muted-foreground tabular-nums">
              Stok: {product.stock ?? 0}
            </div>
          )}

          {/* Jumlah & Tombol Aksi */}
          <div className="mt-6 pt-5 border-t border-border space-y-3">
            <div className="flex items-center gap-3">
              <span className="text-[13px] text-muted-foreground">Jumlah</span>
              <div className="inline-flex items-center rounded-[10px] border border-border bg-background">
                <button
                  type="button"
                  data-testid="detail-qty-dec"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  aria-label="Kurangi jumlah"
                  className="h-9 w-9 inline-flex items-center justify-center text-foreground hover:bg-muted rounded-l-[10px]"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span data-testid="detail-qty-value" className="w-10 text-center text-[14px] font-medium tabular-nums">
                  {qty}
                </span>
                <button
                  type="button"
                  data-testid="detail-qty-inc"
                  onClick={() => setQty((q) => q + 1)}
                  aria-label="Tambah jumlah"
                  className="h-9 w-9 inline-flex items-center justify-center text-foreground hover:bg-muted rounded-r-[10px]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <Button
                type="button"
                data-testid="detail-add-cart-btn"
                onClick={handleAdd}
                variant="outline"
                className="h-11 rounded-[10px] sm:flex-1 bg-muted hover:bg-muted border-border text-foreground text-[14px] font-medium"
              >
                <ShoppingCart className="h-4 w-4 mr-2 text-muted-foreground" strokeWidth={1.5} />
                Tambah ke Keranjang
              </Button>
              <Button
                type="button"
                data-testid="detail-buy-now-btn"
                onClick={handleBuy}
                className="h-11 rounded-[10px] sm:flex-1 bg-brand hover:bg-brand-hover text-white text-[14px] font-medium"
              >
                Beli Sekarang
                <ArrowRight className="h-4 w-4 ml-2" strokeWidth={1.5} />
              </Button>
            </div>
          </div>

          {/* Deskripsi lengkap */}
          <div className="mt-6 pt-5 border-t border-border">
            <h2 className="text-[13px] font-medium uppercase tracking-wider text-muted-foreground">
              Deskripsi Produk
            </h2>
            <p className="mt-2 text-[14px] text-foreground leading-relaxed whitespace-pre-line">
              {product.description?.trim() ||
                `${product.name} tersedia di ${STORE_INFO.name} Ambarawa. Hubungi kami lewat WhatsApp jika butuh informasi ukuran, stok, atau detail lainnya.`}
            </p>
          </div>

          <div className="mt-5 rounded-xl bg-background border border-border p-3.5 flex items-start gap-2.5 text-[13px] text-muted-foreground">
            <MapPin className="h-4 w-4 mt-0.5 shrink-0 text-brand-ink" strokeWidth={1.75} />
            <div>
              Tersedia di <strong className="font-medium text-foreground">{STORE_INFO.name} Ambarawa</strong>,
              Kabupaten Semarang — bisa ambil langsung di toko atau diantar.
            </div>
          </div>
        </div>
      </div>

      {/* Ulasan Pembeli (Khusus Produk Ini) */}
      <section
        id="ulasan-pembeli"
        data-testid="product-reviews-section"
        className="mt-10 bg-card rounded-2xl border border-border p-4 sm:p-7 shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-heading text-xl sm:text-2xl font-medium text-foreground">
              Ulasan Pembeli
            </h2>
            <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
              {reviewCount > 0 ? (
                <>
                  <StarDisplay rating={ratingAvg} size="md" />
                  <span className="font-semibold text-foreground">{ratingAvg} / 5</span>
                  <span>· {reviewCount} ulasan untuk produk ini</span>
                </>
              ) : (
                <span>Belum ada ulasan untuk produk ini.</span>
              )}
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            data-testid="toggle-review-form-btn"
            onClick={() => setShowReviewForm((s) => !s)}
            className="rounded-[10px] border-border bg-background hover:bg-muted text-foreground"
          >
            <MessageSquarePlus className="h-4 w-4 mr-2 text-brand-ink" />
            {showReviewForm ? "Tutup Form" : "Tulis Ulasan"}
          </Button>
        </div>

        {showReviewForm && (
          <div className="mt-6 rounded-xl border border-border bg-background p-4 sm:p-5">
            <div className="text-sm font-medium text-foreground mb-3">
              Kirim Ulasan Pembeli Terverifikasi
            </div>
            <VerifiedReviewForm
              productId={product.id}
              onSuccess={(created) => {
                setReviews((prev) => {
                  const next = [created, ...prev];
                  const nextCount = next.length;
                  const nextAvg =
                    Math.round(
                      (next.reduce((sum, r) => sum + (Number(r.rating) || 0), 0) / nextCount) * 10
                    ) / 10;
                  setReviewCount(nextCount);
                  setRatingAvg(nextAvg);
                  return next;
                });
                setShowReviewForm(false);
              }}
            />
          </div>
        )}

        {reviews.length > 0 && (
          <div className="mt-6 divide-y divide-border">
            {reviews.map((rev) => (
              <div key={rev.id} data-testid={`review-item-${rev.id}`} className="py-4 first:pt-2 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-[14px] text-foreground">
                      {rev.reviewer_name}
                    </span>
                    {rev.verified && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-medium text-success-ink">
                        <CheckCircle2 className="h-3 w-3" />
                        Pembeli Terverifikasi
                      </span>
                    )}
                  </div>
                  <span className="text-[12px] text-muted-foreground">
                    {rev.created_at
                      ? new Date(rev.created_at).toLocaleDateString("id-ID", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })
                      : ""}
                  </span>
                </div>
                <div className="mt-1">
                  <StarDisplay rating={rev.rating} />
                </div>
                <p className="mt-2 text-[14px] text-foreground leading-relaxed whitespace-pre-line">
                  {rev.comment}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      <ImageZoomDialog state={zoomState} onClose={() => setZoomState(null)} />
    </div>
  );
}
