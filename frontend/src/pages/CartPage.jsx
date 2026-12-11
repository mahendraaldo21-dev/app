import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useCart } from "@/lib/cart";
import { api, formatRupiah, resolveImageUrl, STORE_INFO } from "@/lib/api";
import { calcDiscount, describeCoupon } from "@/lib/discount";
import ImageZoomDialog, { getProductImages } from "@/components/ImageZoomDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Minus, Plus, Trash2, MessageCircle, BadgePercent, ShoppingBag, Truck, ImageOff, ZoomIn } from "lucide-react";
import { toast } from "sonner";

// Baris kupon di ringkasan: potongan, penjelasan kalau belum memenuhi syarat,
// dan catatan kalau potongan mencapai batas maksimal kupon.
export function DiscountRows({ appliedDiscount, discountInfo, discountAmount }) {
  if (!appliedDiscount) return null;
  return (
    <>
      <div className="flex justify-between text-brand">
        <span>Kupon ({appliedDiscount.code} · {describeCoupon(appliedDiscount)})</span>
        <span data-testid="summary-discount">-{formatRupiah(discountAmount)}</span>
      </div>
      {discountInfo.reason ? (
        <p data-testid="discount-reason" className="text-xs text-[#9B1C1C]">
          {discountInfo.reason}
        </p>
      ) : null}
      {discountInfo.capped ? (
        <p data-testid="discount-capped" className="text-xs text-[#4A5568]">
          Potongan sudah mencapai batas maksimal kupon.
        </p>
      ) : null}
    </>
  );
}

export default function CartPage() {
  const { items, updateQty, removeItem, subtotal, clearCart, syncProducts } = useCart();
  const [discountCode, setDiscountCode] = useState("");
  const [appliedDiscount, setAppliedDiscount] = useState(null); // aturan kupon dari server
  const [checking, setChecking] = useState(false);
  const [deliveryMethod, setDeliveryMethod] = useState("pickup"); // "pickup" atau "delivery"
  const [customerName, setCustomerName] = useState("");
  const [address, setAddress] = useState("");
  const [zoomState, setZoomState] = useState(null);
  const [notes, setNotes] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("ll_cart_notes") || "{}");
    } catch (e) {
      return {};
    }
  });
  const hasItems = items.length > 0;

  useEffect(() => {
    if (!hasItems) return;
    api
      .get("/products")
      .then((r) => syncProducts(r.data || []))
      .catch(() => {});
  }, [hasItems, syncProducts]);
  const setNote = (id, value) => {
    setNotes((prev) => {
      const next = { ...prev, [id]: value };
      try {
        localStorage.setItem("ll_cart_notes", JSON.stringify(next));
      } catch (e) {
        /* abaikan */
      }
      return next;
    });
  };

  const discountInfo = calcDiscount(appliedDiscount, subtotal);
  const discountAmount = discountInfo.amount;
  const total = Math.max(0, subtotal - discountAmount);

  const applyDiscount = async () => {
    if (!discountCode.trim()) return;
    setChecking(true);
    try {
      const res = await api.post("/discounts/validate", {
        code: discountCode.trim(),
        subtotal,
      });
      setAppliedDiscount(res.data);
      toast.success(`Kupon ${res.data.code} (${describeCoupon(res.data)}) diterapkan`);
    } catch (e) {
      toast.error(e.response?.data?.detail || "Kode kupon tidak valid");
      setAppliedDiscount(null);
    } finally {
      setChecking(false);
    }
  };

  const removeDiscount = () => {
    setAppliedDiscount(null);
    setDiscountCode("");
  };

  const buildWaMessage = () => {
    let msg = `Halo ${STORE_INFO.name}! Saya ingin memesan:\n\n`;
    items.forEach((it, i) => {
      const variantText = it.variant_name ? ` [${it.variant_label || "Varian"}: ${it.variant_name}]` : "";
      msg += `${i + 1}. ${it.name}${variantText} x${it.qty} — ${formatRupiah(it.price * it.qty)}\n`;
      const note = (notes[it.id] || "").trim();
      if (note) msg += `   Catatan: ${note}\n`;
    });
    msg += `\nSubtotal: ${formatRupiah(subtotal)}`;
    if (appliedDiscount && discountAmount > 0) {
      msg += `\nKupon: ${appliedDiscount.code} (${describeCoupon(appliedDiscount)})`;
      msg += `\nPotongan: -${formatRupiah(discountAmount)}`;
    }
    msg += `\nTotal: ${formatRupiah(total)}\n`;
    if (deliveryMethod === "delivery") {
      msg += `\nPengiriman: Diantar`;
      msg += `\nNama: ${customerName.trim()}`;
      msg += `\nAlamat: ${address.trim()}`;
    } else {
      msg += `\nPengiriman: Ambil di toko`;
      if (customerName.trim()) msg += `\nNama: ${customerName.trim()}`;
    }
    msg += `\n\nMohon info ketersediaannya, terima kasih!`;
    return msg;
  };

  const checkout = () => {
    if (items.length === 0) return;
    if (deliveryMethod === "delivery" && (!customerName.trim() || !address.trim())) {
      toast.error("Isi nama dan alamat pengiriman dulu");
      return;
    }
    const url = `https://wa.me/${STORE_INFO.phone_wa}?text=${encodeURIComponent(buildWaMessage())}`;
    window.open(url, "_blank");
  };

  if (items.length === 0) {
    return (
      <div data-testid="cart-page" className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center">
        <ShoppingBag className="mx-auto h-12 w-12 text-[#4A5568]/50" />
        <h2 className="font-heading text-3xl font-semibold mt-4">Keranjang masih kosong</h2>
        <p className="mt-2 text-[#4A5568]">Yuk pilih barang dulu sebelum checkout.</p>
        <Link to="/shop">
          <Button data-testid="empty-cart-shop-btn" className="mt-6 rounded-full bg-brand hover:bg-[#172554] text-white">
            Mulai Belanja
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div data-testid="cart-page" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="store-checkout-heading">
        <h1 className="font-heading text-3xl sm:text-4xl font-semibold tracking-tight">Keranjang Belanja</h1>
        <Link to="/shop" className="store-page-focus">← Lanjut belanja</Link>
      </div>

      <div className="mt-8 grid lg:grid-cols-[1.5fr_1fr] gap-8 items-start">
        {/* Items */}
        <div className="space-y-3">
          {items.map((it) => (
            <div
              key={it.id}
              data-testid={`cart-item-${it.id}`}
              className="bg-white rounded-2xl border border-[#E2E8F0] soft-shadow p-4 flex gap-4"
            >
              <CartItemThumb
                item={it}
                onZoom={(index) => setZoomState({ product: it, index })}
              />
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-[#1A202C] line-clamp-1">{it.name}</h3>
                {it.variant_name && (
                  <div className="mt-0.5 text-xs text-[#4A5568]">
                    {it.variant_label || "Varian"}: <span className="font-medium text-[#1A202C]">{it.variant_name}</span>
                  </div>
                )}
                <div className="mt-1 font-heading font-bold">{formatRupiah(it.price)}</div>
                <div className="mt-2 flex items-center gap-2">
                  <button
                    data-testid={`qty-dec-${it.id}`}
                    onClick={() => updateQty(it.id, it.qty - 1)}
                    className="h-8 w-8 rounded-full border border-[#E2E8F0] inline-flex items-center justify-center hover:border-[#1A202C]"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span data-testid={`qty-${it.id}`} className="w-8 text-center font-medium">{it.qty}</span>
                  <button
                    data-testid={`qty-inc-${it.id}`}
                    onClick={() => updateQty(it.id, it.qty + 1)}
                    className="h-8 w-8 rounded-full border border-[#E2E8F0] inline-flex items-center justify-center hover:border-[#1A202C]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    data-testid={`remove-item-${it.id}`}
                    onClick={() => removeItem(it.id)}
                    className="ml-auto text-[#4A5568] hover:text-brand inline-flex items-center gap-1 text-sm"
                  >
                    <Trash2 className="h-4 w-4" /> Hapus
                  </button>
                </div>
                <input
                  type="text"
                  data-testid={`note-input-${it.id}`}
                  placeholder="Catatan barang ini (warna, ukuran, dll.)"
                  value={notes[it.id] || ""}
                  onChange={(e) => setNote(it.id, e.target.value)}
                  maxLength={150}
                  className="mt-3 w-full rounded-full border border-[#E2E8F0] bg-[#FAF9F6] px-4 py-2 text-sm outline-none focus:border-[#1A202C]"
                />
              </div>
            </div>
          ))}

          <button
            data-testid="clear-cart-btn"
            onClick={clearCart}
            className="mt-2 text-sm text-[#4A5568] hover:text-brand"
          >
            Kosongkan keranjang
          </button>
        </div>

        {/* Summary */}
        <div className="bg-white rounded-3xl border border-[#E2E8F0] soft-shadow p-6 lg:sticky lg:top-32">
          <h2 className="font-heading text-xl font-semibold">Ringkasan</h2>

          <div className="mt-5">
            <label className="text-xs uppercase tracking-widest text-[#4A5568] flex items-center gap-1.5">
              <BadgePercent className="h-3.5 w-3.5" />
              Kode Kupon
            </label>
            <div className="mt-2 flex gap-2">
              <Input
                data-testid="discount-input"
                placeholder="Masukkan kode"
                value={discountCode}
                onChange={(e) => setDiscountCode(e.target.value.toUpperCase())}
                className="rounded-full bg-[#FAF9F6] border-[#E2E8F0]"
                disabled={!!appliedDiscount}
              />
              {appliedDiscount ? (
                <Button
                  data-testid="remove-discount-btn"
                  onClick={removeDiscount}
                  variant="outline"
                  className="rounded-full"
                >
                  Hapus
                </Button>
              ) : (
                <Button
                  data-testid="apply-discount-btn"
                  onClick={applyDiscount}
                  disabled={checking}
                  className="rounded-full bg-[#1A202C] hover:bg-black text-white"
                >
                  {checking ? "Cek…" : "Pakai"}
                </Button>
              )}
            </div>
          </div>

          <div className="mt-6 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-[#4A5568]">Subtotal</span>
              <span data-testid="summary-subtotal" className="font-medium">{formatRupiah(subtotal)}</span>
            </div>
            <DiscountRows
              appliedDiscount={appliedDiscount}
              discountInfo={discountInfo}
              discountAmount={discountAmount}
            />
            <div className="border-t border-[#E2E8F0] pt-3 flex justify-between text-base">
              <span className="font-heading font-semibold">Total</span>
              <span data-testid="summary-total" className="font-heading font-bold text-lg">{formatRupiah(total)}</span>
            </div>
          </div>

          <div className="mt-6">
            <label className="text-xs uppercase tracking-widest text-[#4A5568] flex items-center gap-1.5">
              <Truck className="h-3.5 w-3.5" />
              Pengambilan Barang
            </label>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="delivery-pickup-btn"
                onClick={() => setDeliveryMethod("pickup")}
                className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
                  deliveryMethod === "pickup"
                    ? "bg-brand text-white border-transparent"
                    : "border-[#E2E8F0] text-[#1A202C] hover:border-[#1A202C]"
                }`}
              >
                Ambil di toko
              </button>
              <button
                type="button"
                data-testid="delivery-send-btn"
                onClick={() => setDeliveryMethod("delivery")}
                className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
                  deliveryMethod === "delivery"
                    ? "bg-brand text-white border-transparent"
                    : "border-[#E2E8F0] text-[#1A202C] hover:border-[#1A202C]"
                }`}
              >
                Diantar
              </button>
            </div>
            <Input
              data-testid="customer-name-input"
              placeholder={deliveryMethod === "delivery" ? "Nama penerima" : "Nama (opsional)"}
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="mt-3 rounded-full bg-[#FAF9F6] border-[#E2E8F0]"
            />
            {deliveryMethod === "delivery" && (
              <>
                <textarea
                  data-testid="address-input"
                  placeholder="Alamat lengkap pengiriman"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  rows={3}
                  className="mt-3 w-full rounded-2xl bg-[#FAF9F6] border border-[#E2E8F0] px-4 py-3 text-sm outline-none focus:border-[#1A202C]"
                />
                <p className="mt-1 text-[11px] text-[#4A5568]">
                  Ongkos kirim akan dikonfirmasi admin lewat WhatsApp.
                  <a
                    href="/kalkulator-ongkir.html"
                    target="_blank"
                    rel="noreferrer"
                    data-testid="ongkir-calc-link"
                    className="mt-1 block text-xs font-medium text-brand underline underline-offset-2"
                  >
                    Hitung perkiraan ongkir
                  </a>
                </p>
              </>
            )}
          </div>
          <Button
            data-testid="checkout-wa-btn"
            onClick={checkout}
            className="mt-6 w-full h-12 rounded-full bg-[#167342] hover:bg-[#105A33] text-white font-semibold text-base"
          >
            <MessageCircle className="mr-2 h-5 w-5" />
            Checkout via WhatsApp
          </Button>
          <p className="mt-3 text-[11px] text-[#4A5568] text-center">
            Pesananmu akan dikirim ke admin via WhatsApp untuk konfirmasi.
          </p>
        </div>
      </div>

      <ImageZoomDialog state={zoomState} onClose={() => setZoomState(null)} />
    </div>
  );
}

function CartItemThumb({ item, onZoom }) {
  const images = getProductImages(item);
  const [imgIndex, setImgIndex] = useState(0);
  const [failed, setFailed] = useState(false);
  const safeIndex = images.length > 0 ? Math.min(imgIndex, images.length - 1) : 0;
  const activeImage = images[safeIndex] || "";
  const resolvedSrc = activeImage ? resolveImageUrl(activeImage) : "";

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  return (
    <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden bg-[#F3F1EC] flex-shrink-0 relative group">
      {!resolvedSrc || failed ? (
        <div className="w-full h-full flex items-center justify-center text-[#4A5568]/50">
          <ImageOff className="h-4 w-4" strokeWidth={1.5} />
        </div>
      ) : (
        <>
          <button
            type="button"
            data-testid={`cart-image-zoom-trigger-${item.id}`}
            onClick={() => onZoom(safeIndex)}
            aria-label={`Perbesar gambar ${item.name}`}
            className="block w-full h-full cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] focus-visible:ring-inset"
          >
            <img
              src={resolvedSrc}
              alt={item.name}
              onError={() => setFailed(true)}
              className="w-full h-full object-cover"
            />
          </button>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1.5 right-1.5 inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#1F1B16]/65 text-white opacity-85 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity duration-150"
          >
            <ZoomIn className="h-3 w-3" strokeWidth={1.75} />
          </span>
        </>
      )}

      {images.length > 1 && (
        <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 flex items-center gap-1 rounded-full bg-[#1F1B16]/55 px-1.5 py-0.5 backdrop-blur-[2px]">
          {images.map((_, idx) => (
            <button
              key={idx}
              type="button"
              data-testid={`cart-image-dot-${item.id}-${idx}`}
              aria-label={`Lihat gambar ${idx + 1} ${item.name}`}
              onClick={(e) => {
                e.stopPropagation();
                setImgIndex(idx);
              }}
              className={`h-1 rounded-full transition-all duration-150 ${
                idx === safeIndex
                  ? "w-3 bg-white"
                  : "w-1 bg-white/60 hover:bg-white/90"
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
