export const pointsText = (n) => Number(n || 0).toLocaleString("id-ID") + " poin";
export const dateText = (iso) =>
  new Date(iso).toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }) + " WIB";
export const errorText = (err) => {
  const msg = err.response?.data?.detail;
  return typeof msg === "string"
    ? msg
    : err.response?.status === 422
      ? "Periksa data yang kamu isi."
      : "Koneksi terputus. Coba lagi dengan data yang sama.";
};
export function newId() {
  if (window.crypto.randomUUID) return window.crypto.randomUUID();
  const bytes = window.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return hex.replace(/(.{8})(.{4})(.{4})(.{4})(.+)/, "$1-$2-$3-$4-$5");
}
export const kinds = {
  pulsa: "Pulsa HP",
  pln: "Token listrik",
  barang: "Barang di toko",
  lainnya: "Lainnya",
};
export const targets = {
  pulsa: "Nomor HP tujuan",
  pln: "Nomor meter atau ID pelanggan PLN",
  lainnya: "Keterangan tujuan (opsional)",
};
export const pointCard = "rounded-2xl border border-border bg-card p-4 sm:p-6 soft-shadow";
