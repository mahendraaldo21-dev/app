// Persentase diskon dari harga asli (dicoret) dan harga jual. 0 kalau tidak ada diskon.
export function discountPercent(original, price) {
  const o = Number(original) || 0;
  const p = Number(price) || 0;
  if (o <= 0 || p < 0 || o <= p) return 0;
  return Math.round(((o - p) / o) * 100);
}

// Info harga untuk kartu produk.
// - Produk tanpa varian: memakai price dan original_price milik produk.
// - Produk dengan varian: tampil rentang harga varian; coretan memakai varian termurah.
// Produk lama yang belum punya original_price dianggap tanpa diskon.
export function getPriceInfo(product) {
  const variants = Array.isArray(product.variants) ? product.variants : [];
  if (variants.length > 0) {
    const prices = variants.map((v) => Number(v.price) || 0);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const cheapest = variants.find((v) => (Number(v.price) || 0) === min);
    const original = Number(cheapest && cheapest.original_price) || 0;
    const percent = discountPercent(original, min);
    return { min, max, showRange: min !== max, original: percent > 0 ? original : 0, percent };
  }
  const price = Number(product.price) || 0;
  const original = Number(product.original_price) || 0;
  const percent = discountPercent(original, price);
  return { min: price, max: price, showRange: false, original: percent > 0 ? original : 0, percent };
}
