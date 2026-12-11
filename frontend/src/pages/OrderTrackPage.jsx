import React, { useEffect, useState } from "react";
import { api, formatRupiah, STORE_INFO } from "@/lib/api";
import { VerifiedReviewForm } from "@/components/StarRating";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Check, Search, Info, Star } from "lucide-react";

// Urutan tahap berbeda untuk pesanan diantar dan diambil di toko
const STEPS = {
  pickup: ["Diterima", "Diproses", "Dikemas", "Siap diambil", "Selesai"],
  delivery: ["Diterima", "Diproses", "Dikemas", "Dikirim", "Selesai"],
};

const STATUS_HINT = {
  "Diterima": "Pesananmu sudah kami catat.",
  "Diproses": "Pesananmu sedang kami siapkan.",
  "Dikemas": "Barang sedang dikemas.",
  "Dikirim": "Pesananmu sedang dalam pengiriman.",
  "Siap diambil": "Pesananmu sudah siap diambil di toko.",
  "Selesai": "Pesanan sudah selesai. Terima kasih sudah berbelanja!",
  "Dibatalkan": "Pesanan ini dibatalkan. Hubungi kami kalau ada yang ingin ditanyakan.",
};

function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

async function fetchOrder(code) {
  const res = await api.get(`/orders/track/${encodeURIComponent(code)}`);
  return res.data;
}

function errorMessage(e) {
  const status = e && e.response ? e.response.status : null;
  if (status === 404) return "Kode pesanan tidak ditemukan. Periksa lagi kodenya.";
  if (status === 429) {
    return (e.response.data && e.response.data.detail) || "Terlalu banyak percobaan. Coba lagi beberapa menit lagi.";
  }
  return "Belum bisa terhubung ke server. Server mungkin sedang bangun, coba lagi sebentar lagi.";
}

function StatusBadge({ status }) {
  const style =
    status === "Dibatalkan"
      ? "bg-[#FDECEC] text-[#9B1C1C]"
      : status === "Selesai"
      ? "bg-[#E6F4EA] text-[#1E6B3A]"
      : "bg-[#E4EBFA] text-[#172554]";
  return (
    <span
      data-testid="order-status"
      className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-semibold ${style}`}
    >
      {status}
    </span>
  );
}

export function OrderResult({ order }) {
  const method = order.delivery_method === "delivery" ? "delivery" : "pickup";
  const steps = STEPS[method];
  const cancelled = order.status === "Dibatalkan";
  const idx = steps.indexOf(order.status);
  const finished = order.status === "Selesai";
  const history = Array.isArray(order.history) ? [...order.history].reverse() : [];
  const [products, setProducts] = useState([]);
  const [reviewedIds, setReviewedIds] = useState(() =>
    Array.isArray(order.reviewed_product_ids) ? order.reviewed_product_ids : []
  );

  useEffect(() => {
    setReviewedIds(Array.isArray(order.reviewed_product_ids) ? order.reviewed_product_ids : []);
  }, [order]);

  useEffect(() => {
    if (!finished) return;
    api
      .get("/products")
      .then((r) => setProducts(r.data || []))
      .catch(() => {});
  }, [finished]);

  return (
    <div
      data-testid="order-result"
      className="mt-8 rounded-3xl border border-[#E2E8F0] bg-white soft-shadow p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-widest text-[#4A5568]">Kode pesanan</div>
          <div data-testid="order-code" className="mt-1 font-mono text-lg font-semibold text-[#1A202C]">
            {order.code}
          </div>
          {order.customer_first_name ? (
            <div className="mt-1 text-sm text-[#4A5568]">Atas nama {order.customer_first_name}</div>
          ) : null}
        </div>
        <StatusBadge status={order.status} />
      </div>

      {cancelled ? (
        <div className="mt-6 rounded-2xl bg-[#FDECEC] p-4 text-sm text-[#9B1C1C]">
          {STATUS_HINT["Dibatalkan"]}
        </div>
      ) : idx >= 0 ? (
        <ol data-testid="order-steps" className="mt-6">
          {steps.map((s, i) => {
            const done = i < idx || (i === idx && finished);
            const current = i === idx && !finished;
            const last = i === steps.length - 1;
            return (
              <li key={s} className={`relative flex gap-3 ${last ? "" : "pb-6"}`}>
                {last ? null : (
                  <span
                    className={`absolute left-[11px] top-6 bottom-0 w-px ${
                      i < idx ? "bg-[#1E3A8A]" : "bg-[#E2E8F0]"
                    }`}
                  />
                )}
                <span
                  className={`relative z-10 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full border ${
                    done
                      ? "border-[#1E3A8A] bg-[#1E3A8A] text-white"
                      : current
                      ? "border-2 border-[#1E3A8A] bg-white"
                      : "border-[#E2E8F0] bg-white"
                  }`}
                >
                  {done ? <Check className="h-3.5 w-3.5" /> : null}
                  {current ? <span className="h-2 w-2 rounded-full bg-[#1E3A8A]" /> : null}
                </span>
                <div className="-mt-0.5">
                  <div
                    className={`text-sm font-medium ${
                      i <= idx ? "text-[#1A202C]" : "text-[#4A5568]/70"
                    }`}
                  >
                    {s}
                  </div>
                  {i === idx ? (
                    <div className="text-xs text-[#4A5568]">{STATUS_HINT[s]}</div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="mt-6 text-sm text-[#4A5568]">{STATUS_HINT[order.status] || ""}</p>
      )}

      <dl className="mt-8 space-y-3 border-t border-[#E2E8F0] pt-6 text-sm">
        <div>
          <dt className="text-[#4A5568]">Barang</dt>
          <dd className="mt-0.5 whitespace-pre-line font-medium text-[#1A202C]">{order.items_summary}</dd>
        </div>
        {order.total > 0 ? (
          <div className="flex justify-between gap-4">
            <dt className="text-[#4A5568]">Total</dt>
            <dd className="font-heading font-bold text-[#1A202C]">{formatRupiah(order.total)}</dd>
          </div>
        ) : null}
        <div className="flex justify-between gap-4">
          <dt className="text-[#4A5568]">Pengambilan</dt>
          <dd className="font-medium text-[#1A202C]">
            {method === "delivery" ? "Diantar" : "Ambil di toko"}
          </dd>
        </div>
        {order.updated_at ? (
          <div className="flex justify-between gap-4">
            <dt className="text-[#4A5568]">Terakhir diperbarui</dt>
            <dd className="text-[#1A202C]">{formatDate(order.updated_at)}</dd>
          </div>
        ) : null}
      </dl>

      {order.note ? (
        <div className="mt-6 flex gap-3 rounded-2xl bg-[#EEF2FB] p-4 text-sm text-[#26385F]">
          <Info className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <p className="whitespace-pre-line">{order.note}</p>
        </div>
      ) : null}

      {history.length > 0 ? (
        <div className="mt-8">
          <h2 className="font-heading text-base font-semibold">Riwayat</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {history.map((h, i) => (
              <li key={i} className="flex justify-between gap-4">
                <span className="font-medium text-[#1A202C]">{h.status}</span>
                <span className="text-[#4A5568]">{formatDate(h.at)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {finished && products.length > 0 ? (
        <div
          data-testid="order-review-card"
          className="mt-8 rounded-2xl border border-[#E2E8F0] bg-[#FAF9F6] p-5"
        >
          <div className="flex items-center gap-2 font-heading text-base font-semibold text-[#1A202C]">
            <Star className="h-4 w-4 text-[#D97706] fill-[#D97706]" />
            Sudah terima barang? Beri ulasan produk
          </div>
          <p className="mt-1 text-xs text-[#4A5568]">
            Ulasan akan tampil di halaman produk yang kamu pilih dengan badge Pembeli Terverifikasi.
          </p>
          <div className="mt-4">
            <VerifiedReviewForm
              products={products}
              reviewedProductIds={reviewedIds}
              fixedOrderCode={order.code}
              defaultName={order.customer_first_name || ""}
              onSuccess={(created) => {
                if (created?.product_id) {
                  setReviewedIds((prev) =>
                    prev.includes(created.product_id) ? prev : [...prev, created.product_id]
                  );
                }
              }}
            />
          </div>
        </div>
      ) : null}

      <p className="mt-8 text-sm text-[#4A5568]">
        Ada pertanyaan tentang pesananmu?{" "}
        <a
          href={`https://wa.me/${STORE_INFO.phone_wa}`}
          target="_blank"
          rel="noreferrer"
          className="font-medium text-brand underline underline-offset-2"
        >
          Hubungi kami via WhatsApp
        </a>
      </p>
    </div>
  );
}

export default function OrderTrackPage() {
  // Jika halaman dibuka dari tautan berisi ?kode=LL-XXXXXXXX, kodenya langsung dicek
  const [initialCode] = useState(() =>
    (new URLSearchParams(window.location.search).get("kode") || "").trim().toUpperCase()
  );
  const [code, setCode] = useState(initialCode);
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!initialCode) return;
    setLoading(true);
    fetchOrder(initialCode)
      .then((data) => setOrder(data))
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [initialCode]);

  const lookup = async () => {
    const clean = code.trim().toUpperCase();
    if (!clean) {
      setError("Masukkan kode pesanan dulu.");
      setOrder(null);
      return;
    }
    setLoading(true);
    setError("");
    setOrder(null);
    try {
      const data = await fetchOrder(clean);
      setCode(clean);
      setOrder(data);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div data-testid="order-track-page" className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="text-xs uppercase tracking-widest text-[#4A5568]">Cek pesanan</div>
      <h1 className="mt-1 font-heading text-3xl sm:text-4xl font-semibold tracking-tight">
        Pantau progres pesananmu
      </h1>
      <p className="mt-3 leading-relaxed text-[#4A5568]">
        Masukkan kode pesanan yang dikirim admin lewat WhatsApp.
      </p>

      <form
        className="mt-6 flex flex-col gap-3 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          lookup();
        }}
      >
        <Input
          data-testid="order-code-input"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="Contoh: LL-7K4P9X2M"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          className="h-12 rounded-full border-[#E2E8F0] bg-white font-mono tracking-wide"
        />
        <Button
          data-testid="order-check-btn"
          type="submit"
          disabled={loading}
          className="h-12 rounded-full bg-brand px-7 font-semibold text-white hover:bg-[#172554]"
        >
          <Search className="mr-2 h-4 w-4" />
          {loading ? "Mengecek…" : "Cek Pesanan"}
        </Button>
      </form>

      {error ? (
        <div
          data-testid="order-error"
          role="alert"
          className="mt-4 rounded-2xl border border-[#F5C2C2] bg-[#FDECEC] px-4 py-3 text-sm text-[#9B1C1C]"
        >
          {error}
        </div>
      ) : null}

      {order ? <OrderResult order={order} /> : null}
    </div>
  );
}
