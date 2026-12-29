import CodeNotice from "@/components/CodeNotice";
import React, { useEffect, useState } from "react";
import "./CommercePages.css";
import { Link } from "react-router-dom";
import { memberApi } from "@/lib/memberApi";
import { newId } from "@/lib/points";
import { useCart } from "@/lib/cart";
import { useReferral, useReferralDiscount } from "@/lib/referral";
import { api, formatRupiah, resolveImageUrl, STORE_INFO } from "@/lib/api";
import { cartLines, eligibleSubtotal, calcDiscount, describeCoupon } from "@/lib/discount";
import { productPath } from "@/lib/seo";
import ImageZoomDialog, { getProductImages } from "@/components/ImageZoomDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BadgePercent,
  ImageOff,
  MessageCircle,
  Minus,
  Plus,
  ReceiptText,
  ShoppingBag,
  Store,
  Trash2,
  Truck,
  ZoomIn,
} from "lucide-react";
import { toast } from "sonner";

// Baris kupon di ringkasan: potongan, penjelasan kalau belum memenuhi syarat,
// dan catatan kalau potongan mencapai batas maksimal kupon.
export function DiscountRows({ appliedDiscount, discountInfo, discountAmount }) {
  if (!appliedDiscount) return null;
  return (
    <>
      <div className="flex justify-between text-brand-ink">
        <span>
          {appliedDiscount.kind === "affiliate" ? "Affiliate" : "Kupon toko"} · {appliedDiscount.code} (
          {describeCoupon(appliedDiscount)})
        </span>
        <span data-testid="summary-discount">-{formatRupiah(discountAmount)}</span>
      </div>
      {discountInfo.reason ? (
        <p data-testid="discount-reason" className="text-xs text-danger-ink">
          {discountInfo.reason}
        </p>
      ) : null}
      {discountInfo.capped ? (
        <p data-testid="discount-capped" className="text-xs text-muted-foreground">
          Potongan sudah mencapai batas maksimal kupon.
        </p>
      ) : null}
    </>
  );
}

export default function CartPage() {
  const { items, updateQty, removeItem, subtotal, clearCart, syncProducts } = useCart();
  const { code: incomingCode, clear: clearReferral } = useReferral();
  const [manualCode, setDiscountCode] = useState("");
  const [manualRule, setAppliedDiscount] = useState(null);
  const referral = manualCode || manualRule ? "" : incomingCode;
  const automatic = useReferralDiscount(referral, items);
  const discountCode = manualCode || referral;
  const appliedDiscount = manualRule || automatic.rule;
  const [checking, setChecking] = useState(false);
  const [deliveryMethod, setDeliveryMethod] = useState("pickup"); // "pickup" atau "delivery"
  const [memberName, setMemberName] = useState("");
  const [sending, setSending] = useState(false);
  const lastDraft = React.useRef(null);
  const [warning, setWarning] = useState("");
  useEffect(() => {
    let active = true;
    if (localStorage.getItem("ll_member_token")) {
      memberApi
        .get("/member/identity")
        .then((r) => {
          if (active) setMemberName((current) => current || r.data.member_id);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, []);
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

  const eligible = eligibleSubtotal(items);
  const discountInfo = calcDiscount(appliedDiscount, eligible);
  useEffect(() => {
    if (manualRule && discountInfo.amount === 0) {
      setAppliedDiscount(null);
      setWarning(eligible ? discountInfo.reason || "Potongan belum mencapai Rp1. Kode dilepas." : "");
    }
  }, [manualRule, discountInfo.amount, discountInfo.reason, eligible]);
  const matchesCart = (q) =>
    q.items.length === items.length &&
    q.subtotal === subtotal &&
    q.eligible_subtotal === eligible &&
    q.items.every(
      (i, k) =>
        i.price === items[k].price &&
        i.name === items[k].name &&
        i.no_code_discount === !!items[k].no_code_discount,
    );
  const syncCart = async () => syncProducts((await api.get("/products")).data || []);
  const showProblem = (err) => {
    const reason = err.response?.data?.detail;
    setWarning(
      typeof reason === "string" ? reason : "Gagal memeriksa keranjang. Periksa koneksi dan coba lagi.",
    );
    setAppliedDiscount(null);
    if (referral) automatic.retry();
    syncCart().catch(() => {});
  };
  const discountAmount = discountInfo.amount;
  const total = Math.max(0, subtotal - discountAmount);

  const applyDiscount = async () => {
    if (referral || !discountCode.trim() || appliedDiscount || checking || !eligible) return;
    setWarning("");
    setChecking(true);
    try {
      const res = await api.post("/discounts/validate", {
        code: discountCode.trim(),
        items: cartLines(items),
      });
      if (!matchesCart(res.data)) {
        await syncCart();
        setWarning("Harga atau aturan produk berubah. Cek lagi lalu tekan Pakai.");
        return;
      }
      setAppliedDiscount(res.data.rule);
      setDiscountCode(res.data.code);
      toast.success(`Kupon ${res.data.code} (${describeCoupon(res.data)}) diterapkan`);
    } catch (e) {
      showProblem(e);
    } finally {
      setChecking(false);
    }
  };

  const removeDiscount = () => {
    clearReferral();
    setWarning("");
    setAppliedDiscount(null);
    setDiscountCode("");
  };

  const buildWaMessage = (reference) => {
    let msg = `Halo ${STORE_INFO.name}! Saya ingin memesan:\n\n`;
    items.forEach((it, i) => {
      const variantText = it.variant_name
        ? ` [${it.variant_label || "Varian"}: ${it.variant_name}]`
        : "";
      msg += `${i + 1}. ${it.name}${variantText} x${it.qty} — ${formatRupiah(it.price * it.qty)}\n`;
      if (it.no_code_discount) msg += "   Tidak bisa didiskon pakai kode\n";
      const note = (notes[it.id] || "").trim();
      if (note) msg += `   Catatan: ${note}\n`;
    });
    msg += `\nSubtotal: ${formatRupiah(subtotal)}`;
    if (appliedDiscount && discountAmount > 0) {
      msg += `\nBarang yang bisa didiskon: ${formatRupiah(eligible)}`;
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
    msg += `\nReferensi: ${reference}`;
    if (memberName.trim()) msg += `\nUsername member: ${memberName.toLowerCase().trim()}`;
    msg += `\n\nMohon info ketersediaannya, terima kasih!`;
    return msg;
  };

  const checkout = async () => {
    if (sending || checking || automatic.pending) return;
    if (items.length === 0) return;
    if (deliveryMethod === "delivery" && (!customerName.trim() || !address.trim())) {
      toast.error("Isi nama dan alamat pengiriman dulu");
      return;
    }
    if (memberName.trim() && !/^[a-zA-Z0-9._-]{3,30}$/.test(memberName.trim()))
      return toast.error("Periksa username member atau kosongkan jika belum menjadi member.");
    if (appliedDiscount && !discountAmount) return;
    setSending(true);
    const payload = { items: cartLines(items), code: appliedDiscount?.code || "" };
    const key = JSON.stringify([payload, total, eligible]);
    if (lastDraft.current?.key !== key) {
      lastDraft.current = {
        key,
        reference: "WA-" + newId().replace(/-/g, "").slice(0, 16).toUpperCase(),
      };
    }
    const reference = lastDraft.current.reference;
    try {
      const { data: q } = await api.post("/checkout/prepare", { ...payload, reference });
      if (!matchesCart(q) || q.total !== total || JSON.stringify(q.rule) !== JSON.stringify(appliedDiscount)) {
        await syncCart();
        setAppliedDiscount(null);
        if (referral) automatic.retry();
        setWarning("Harga atau aturan berubah. Periksa lagi sebelum mengirim.");
        lastDraft.current = null;
        return;
      }
      const url = `https://wa.me/${STORE_INFO.phone_wa}?text=${encodeURIComponent(buildWaMessage(reference))}`;
      clearReferral();
      window.location.assign(url);
    } catch (err) {
      lastDraft.current = null;
      showProblem(err);
    } finally {
      setSending(false);
    }
  };

  if (items.length === 0) {
    return (
      <div
        data-testid="cart-page"
        className="store-wrap commerce-page"
        {...(sending || checking ? { inert: "" } : {})}
      >
        <section className="checkout-empty">
          <span className="checkout-icon">
            <ShoppingBag size={25} aria-hidden="true" />
          </span>
          <h1>Keranjang masih kosong</h1>
          {referral && (
            <p>Kode referral <strong>{referral}</strong> akan dicek setelah kamu menambahkan produk.{" "}
              <button type="button" className="underline" onClick={removeDiscount}>Hapus kode</button>
            </p>
          )}
          <p>Pilih barang di katalog untuk mulai belanja.</p>
          <Button asChild className="bg-brand hover:bg-brand-hover text-white">
            <Link to="/shop" data-testid="empty-cart-shop-btn">
              Lihat katalog <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </Button>
        </section>
      </div>
    );
  }

  const itemCount = items.reduce((sum, item) => sum + item.qty, 0);
  const isDelivery = deliveryMethod === "delivery";

  return (
    <div
      data-testid="cart-page"
      className="store-wrap commerce-page"
      {...(sending || checking ? { inert: "" } : {})}
    >
      <header className="commerce-hero">
        <div>
          <p className="commerce-hero-location">Pesanan Lawanglimo</p>
          <h1>Keranjang belanja</h1>
          <p className="commerce-hero-description">
            Periksa barang dan pilih cara pengambilan sebelum pesan lewat WhatsApp.
          </p>
        </div>
        <Link to="/shop" className="commerce-hero-link">
          <ArrowLeft size={18} aria-hidden="true" /> Lanjut belanja
        </Link>
      </header>

      <div className="checkout-layout">
        <div className="checkout-content">
          <section className="checkout-panel" aria-labelledby="checkout-items-title">
            <div className="checkout-panel-heading">
              <span className="checkout-icon">
                <ShoppingBag size={19} aria-hidden="true" />
              </span>
              <div>
                <h2 id="checkout-items-title">Barang pesanan</h2>
                <p>{itemCount} barang</p>
              </div>
            </div>

            <ul className="checkout-items">
              {items.map((it) => (
                <li key={it.id} data-testid={`cart-item-${it.id}`} className="checkout-item">
                  <CartItemThumb item={it} onZoom={(index) => setZoomState({ product: it, index })} />
                  <div className="checkout-item-info">
                    <Link
                      to={productPath({
                        id: it.product_id || String(it.id).split("::")[0],
                        name: it.name,
                      })}
                      className="checkout-item-name"
                    >
                      {it.name}
                    </Link>
                    {it.variant_name && (
                      <p>
                        {it.variant_label || "Varian"} · {it.variant_name}
                      </p>
                    )}
                    <p>{formatRupiah(it.price)} / barang</p>
                    <CodeNotice product={it} />
                  </div>
                  <span className="checkout-line-total">{formatRupiah(it.price * it.qty)}</span>
                  <div className="checkout-item-controls">
                    <div className="checkout-quantity" role="group" aria-label={`Jumlah ${it.name}`}>
                      <button
                        type="button"
                        data-testid={`qty-dec-${it.id}`}
                        aria-label="Kurangi jumlah"
                        onClick={() => updateQty(it.id, it.qty - 1)}
                      >
                        <Minus size={15} aria-hidden="true" />
                      </button>
                      <span data-testid={`qty-${it.id}`} aria-live="polite">
                        {it.qty}
                      </span>
                      <button
                        type="button"
                        data-testid={`qty-inc-${it.id}`}
                        aria-label="Tambah jumlah"
                        onClick={() => updateQty(it.id, it.qty + 1)}
                      >
                        <Plus size={15} aria-hidden="true" />
                      </button>
                    </div>
                    <button
                      type="button"
                      data-testid={`remove-item-${it.id}`}
                      onClick={() => removeItem(it.id)}
                      className="checkout-remove"
                      aria-label={`Hapus ${it.name}`}
                    >
                      <Trash2 size={15} aria-hidden="true" /> Hapus
                    </button>
                  </div>
                  <Input
                    type="text"
                    data-testid={`note-input-${it.id}`}
                    aria-label={`Catatan untuk ${it.name}`}
                    placeholder="Catatan barang (opsional)"
                    value={notes[it.id] || ""}
                    onChange={(e) => setNote(it.id, e.target.value)}
                    maxLength={150}
                    className="checkout-note"
                  />
                </li>
              ))}
            </ul>

            <button
              type="button"
              data-testid="clear-cart-btn"
              onClick={clearCart}
              className="checkout-clear"
            >
              Kosongkan keranjang
            </button>
          </section>

          <section className="checkout-panel" aria-labelledby="checkout-delivery-title">
            <div className="checkout-panel-heading">
              <span className="checkout-icon">
                <Truck size={19} aria-hidden="true" />
              </span>
              <h2 id="checkout-delivery-title">Pengambilan barang</h2>
            </div>
            <div className="checkout-methods" role="group" aria-label="Cara pengambilan">
              <button
                type="button"
                data-testid="delivery-pickup-btn"
                aria-pressed={!isDelivery}
                onClick={() => setDeliveryMethod("pickup")}
              >
                <Store size={19} aria-hidden="true" />
                <span>Ambil di toko</span>
              </button>
              <button
                type="button"
                data-testid="delivery-send-btn"
                aria-pressed={isDelivery}
                onClick={() => setDeliveryMethod("delivery")}
              >
                <Truck size={19} aria-hidden="true" />
                <span>Diantar</span>
              </button>
            </div>
            <label className="checkout-field">
              <span>{isDelivery ? "Nama penerima" : "Nama (opsional)"}</span>
              <Input
                data-testid="customer-name-input"
                autoComplete="name"
                aria-required={isDelivery}
                placeholder="Masukkan nama"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
              />
            </label>
            {isDelivery && (
              <>
                <label className="checkout-field">
                  <span>Alamat lengkap</span>
                  <textarea
                    data-testid="address-input"
                    placeholder="Nama jalan, nomor rumah, dan patokan"
                    aria-required="true"
                    autoComplete="street-address"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    rows={3}
                  />
                </label>
                <p className="checkout-hint">
                  Ongkir dikonfirmasi admin lewat WhatsApp.
                  <a
                    href="/kalkulator-ongkir.html"
                    target="_blank"
                    rel="noreferrer"
                    data-testid="ongkir-calc-link"
                  >
                    Hitung perkiraan ongkir <ArrowUpRight size={14} aria-hidden="true" />
                  </a>
                </p>
              </>
            )}
          </section>
        </div>

        <aside className="checkout-panel checkout-summary" aria-labelledby="checkout-summary-title">
          <div className="checkout-panel-heading">
            <span className="checkout-icon">
              <ReceiptText size={19} aria-hidden="true" />
            </span>
            <h2 id="checkout-summary-title">Ringkasan pesanan</h2>
          </div>

          <label className="checkout-field">
            <span>Username member (opsional)</span>
            <Input
              value={memberName}
              autoCapitalize="none"
              autoComplete="off"
              maxLength={30}
              placeholder="Contoh, budi123"
              onChange={(e) => setMemberName(e.target.value)}
              data-testid="cart-member"
            />
          </label>
          <p className="mt-2 text-xs text-muted-foreground">
            Username untuk riwayat belanja. Saldo hanya masuk ke pemilik kode affiliate setelah pesanan
            selesai.
          </p>
          <label htmlFor="checkout-coupon" className="checkout-coupon-label">
            <BadgePercent size={17} aria-hidden="true" /> Kupon toko atau kode affiliate
          </label>
          <div className="checkout-coupon">
            <Input
              id="checkout-coupon"
              data-testid="discount-input"
              placeholder="Masukkan kode"
              value={discountCode}
              onChange={(e) => {
                if (incomingCode) clearReferral();
                setWarning("");
                setDiscountCode(e.target.value.toUpperCase());
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") applyDiscount();
              }}
              disabled={!!appliedDiscount || !!referral || checking || !eligible || sending}
              maxLength={100}
            />
            {appliedDiscount || referral ? (
              <Button
                data-testid="remove-discount-btn"
                onClick={removeDiscount}
                disabled={sending}
                variant="outline"
              >
                Hapus
              </Button>
            ) : (
              <Button
                data-testid="apply-discount-btn"
                onClick={applyDiscount}
                disabled={checking || !eligible || !discountCode.trim() || sending}
                className="bg-brand hover:bg-brand-hover text-white"
              >
                {checking ? "Cek…" : "Pakai"}
              </Button>
            )}
          </div>

          {referral && eligible > 0 && (
            <div role="status" data-testid="referral-status"
              className="mt-2 text-sm rounded-lg bg-accent text-accent-foreground p-3">
              {automatic.pending ? "Memeriksa kode referral…" : automatic.error ? (
                <>
                  <p>{automatic.error}</p>
                  <p className="mt-1">Coba lagi, pilih kode lain, atau lanjutkan tanpa diskon.</p>
                  <button type="button" className="mt-2 font-semibold underline underline-offset-4"
                    onClick={() => { setWarning(""); automatic.retry(); }}>Cek lagi</button>
                </>
              ) : (
                <>Kode referral <strong>{referral}</strong> otomatis dipakai. Kamu hemat <strong>{formatRupiah(discountAmount)}</strong>.</>
              )}
            </div>
          )}
          <p className="mt-2 text-xs text-muted-foreground" data-testid="code-rule">
            {!eligible
              ? "Semua barang di keranjang ini tidak bisa didiskon pakai kode. Kamu tetap bisa memesan."
              : referral && !appliedDiscount
                ? "Kamu bisa menghapus kode referral untuk memilih kupon lain."
              : appliedDiscount
                ? "Hapus kode ini untuk menggunakan kode lain."
                : "Pilih satu kode per pesanan. Kupon toko dan affiliate tidak bisa digabung."}
          </p>
          {warning && <p role="alert" className="text-xs text-danger-ink mt-2">{warning}</p>}
          <div className="checkout-prices">
            <div className="checkout-subtotal">
              <span>Subtotal barang</span>
              <strong data-testid="summary-subtotal">{formatRupiah(subtotal)}</strong>
            </div>
            {eligible < subtotal && (
              <div className="checkout-subtotal text-xs">
                <span>Bisa didiskon pakai kode</span>
                <span data-testid="eligible">{formatRupiah(eligible)}</span>
              </div>
            )}
            <DiscountRows
              appliedDiscount={appliedDiscount}
              discountInfo={discountInfo}
              discountAmount={discountAmount}
            />
            <div className="checkout-total">
              <div>
                <strong>Total belanja</strong>
                {isDelivery && <p>Belum termasuk ongkir</p>}
              </div>
              <strong data-testid="summary-total" aria-live="polite">
                {formatRupiah(total)}
              </strong>
            </div>
          </div>

          <Button
            data-testid="checkout-wa-btn"
            disabled={sending || checking || automatic.pending}
            onClick={checkout}
            className="checkout-wa bg-wa text-white"
          >
            <MessageCircle size={19} aria-hidden="true" />{" "}
            {sending ? "Memeriksa harga…" : automatic.pending ? "Memeriksa kode…" :
              automatic.error ? "Pesan tanpa diskon" : "Pesan lewat WhatsApp"}
          </Button>
          <p className="checkout-summary-note">Admin akan mengonfirmasi pesanan lewat chat.</p>
        </aside>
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
    <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden bg-muted flex-shrink-0 relative group">
      {!resolvedSrc || failed ? (
        <div className="w-full h-full flex items-center justify-center text-muted-foreground/50">
          <ImageOff className="h-4 w-4" strokeWidth={1.5} />
        </div>
      ) : (
        <>
          <button
            type="button"
            data-testid={`cart-image-zoom-trigger-${item.id}`}
            onClick={() => onZoom(safeIndex)}
            aria-label={`Perbesar gambar ${item.name}`}
            className="block w-full h-full cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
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
                idx === safeIndex ? "w-3 bg-white" : "w-1 bg-white/60 hover:bg-white/90"
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
