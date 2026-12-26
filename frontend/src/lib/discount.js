import { formatRupiah } from "@/lib/api";

// Menghitung potongan kupon:
// - persen dari subtotal,
// - dibatasi "maksimal potongan" kalau kupon punya batas,
// - hanya berlaku kalau minimal belanja terpenuhi,
// - dibulatkan ke bawah ke rupiah utuh.
export function calcDiscount(coupon, subtotal) {
  if (!coupon) return { amount: 0, capped: false, reason: "" };
  const sub = Number(subtotal) || 0;
  if (sub <= 0)
    return { amount: 0, capped: false, reason: "Tidak ada produk yang bisa didiskon pakai kode." };
  const min = Number(coupon.min_purchase) || 0;
  if (min > 0 && sub < min) {
    return {
      amount: 0,
      capped: false,
      reason: `Minimal ${formatRupiah(min)} khusus barang yang bisa didiskon.`,
    };
  }
  const raw = (sub * (Number(coupon.discount_percent) || 0)) / 100;
  const cap = Number(coupon.max_discount) || 0;
  const capped = cap > 0 && raw > cap;
  const amount = Math.floor(Math.min(capped ? cap : raw, sub));
  return { amount: Math.max(amount, 0), capped, reason: "" };
}

// Teks singkat aturan kupon, contoh: "10%, maks. Rp 20.000"
export function describeCoupon(coupon) {
  if (!coupon) return "";
  let text = `${coupon.discount_percent}%`;
  const cap = Number(coupon.max_discount) || 0;
  if (cap > 0) text += `, maks. ${formatRupiah(cap)}`;
  return text;
}

export const cartLines = (items) =>
  items.map((i) => ({
    product_id: i.product_id || String(i.id).split("::")[0],
    variant_name: i.variant_name || null,
    qty: i.qty,
  }));
export const eligibleSubtotal = (items) =>
  items.reduce((sum, i) => sum + (i.no_code_discount ? 0 : i.price * i.qty), 0);
