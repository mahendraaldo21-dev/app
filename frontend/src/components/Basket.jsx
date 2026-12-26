import React, { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { api, formatRupiah } from "@/lib/api";
import { errorText } from "@/lib/points";
import { cartLines } from "@/lib/discount";

// A preview is valid for one exact basket, code and order. Never reuse a late response.
export function useQuote(items, code, original = null) {
  const [state, set] = useState(null);
  const lines = cartLines(items);
  const key = JSON.stringify({ items: lines, code: code.trim().toUpperCase() });
  const unchanged =
    original && JSON.stringify(lines) === JSON.stringify(cartLines(original.pricing.items));
  const path = original ? `/admin/orders/${original.id}/return-quote` : "/staff/quote";
  const empty = !lines.length;
  useEffect(() => {
    if (unchanged || empty) {
      set(null);
      return;
    }
    let live = true;
    const timer = setTimeout(() => {
      api
        .post(path, JSON.parse(key))
        .then(({ data }) => {
          if (live) set({ key, quote: data });
        })
        .catch((e) => {
          if (live) set({ key, error: errorText(e) });
        });
    }, 280);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [path, key, unchanged, empty]);
  if (unchanged) return { quote: original.pricing };
  if (empty) return {};
  return state?.key === key ? state : { loading: true };
}

export function Breakdown({ quote: q }) {
  if (!q) return null;
  return (
    <div
      className="rounded-xl border border-border bg-accent/50 p-3 text-sm space-y-2 tabular-nums"
      data-testid="staff-breakdown"
    >
      <div className="flex justify-between gap-2">
        <span>Subtotal</span>
        {formatRupiah(q.subtotal)}
      </div>
      {q.excluded_subtotal > 0 && (
        <div className="flex justify-between gap-2 text-muted-foreground">
          <span>Bisa didiskon pakai kode</span>
          {formatRupiah(q.eligible_subtotal)}
        </div>
      )}
      {q.rule && (
        <div className="flex justify-between gap-2 text-brand-ink">
          <span>
            {q.rule.kind === "affiliate" ? "Affiliate" : "Kupon toko"} · {q.rule.code}
          </span>
          −{formatRupiah(q.discount)}
        </div>
      )}
      <div className="flex justify-between gap-2 font-bold border-t pt-2">
        <span>Total setelah diskon</span>
        {formatRupiah(q.total)}
      </div>
      {q.rule?.kind === "affiliate" && (
        <p className="text-xs">
          Komisi pemilik kode setelah pesanan selesai · {formatRupiah(q.commission)}
        </p>
      )}
    </div>
  );
}

export function Basket({ items, onChange, preview, original, locked = false }) {
  const [catalogue, setCatalogue] = useState([]);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (locked || original) return;
    api
      .get("/products")
      .then(({ data }) =>
        setCatalogue(
          data.flatMap((p) =>
            (p.variants?.length ? p.variants : [null]).map((v) => ({
              product_id: p.id,
              name: p.name,
              variant_name: v?.name || null,
              price: v?.price ?? p.price,
              no_code_discount: !!p.no_code_discount,
              qty: 1,
            })),
          ),
        ),
      )
      .catch(() => setError("Katalog tidak termuat. Buka kembali formulir."));
  }, [locked, original]);
  const matching = search.trim()
    ? catalogue
        .filter((i) =>
          [i.name, i.variant_name].join(" ").toLowerCase().includes(search.trim().toLowerCase()),
        )
        .slice(0, 8)
    : [];
  const same = (a, b) => a.product_id === b.product_id && a.variant_name === b.variant_name;
  const changeQty = (idx, qty) =>
    onChange(items.map((it, i) => (i === idx ? { ...it, qty } : it)).filter((it) => it.qty > 0));
  const add = (row) => {
    const idx = items.findIndex((i) => same(i, row));
    if (idx < 0) onChange([...items, row]);
    else changeQty(idx, items[idx].qty + 1);
    setSearch("");
  };
  const label = (it) => it.name + (it.variant_name ? " · " + it.variant_name : "");
  return (
    <div className="space-y-3 min-w-0 text-sm">
      {!locked && !original && (
        <>
          <label className="block">
            Barang dari katalog
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama produk atau varian"
              className="mt-1"
              data-testid="catalogue-search"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (matching.length === 1) add(matching[0]);
                }
              }}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          {search.trim() && (
            <div className="rounded-xl border border-border divide-y max-h-52 overflow-y-auto">
              {!matching.length && <div className="p-2">Tidak ada hasil</div>}
              {matching.map((it) => (
                <button
                  type="button"
                  key={JSON.stringify([it.product_id, it.variant_name])}
                  onClick={() => add(it)}
                  className="w-full flex items-center gap-2 text-left p-2 hover:bg-accent"
                >
                  <Plus size={14} />
                  <span className="flex-1">
                    {label(it)}
                    {it.no_code_discount && (
                      <small className="block text-gold-ink">Tanpa diskon kode</small>
                    )}
                  </span>
                  {formatRupiah(it.price)}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {items.map((it, i) => (
        <div className="flex gap-2 items-center" key={JSON.stringify([it.product_id, it.variant_name])}>
          <div className="min-w-0 flex-1 break-words">
            <strong>{label(it)}</strong>
            <p className="text-xs text-muted-foreground">
              {formatRupiah(it.price)} {it.no_code_discount ? " · Tanpa diskon kode" : ""}
            </p>
          </div>
          {locked ? (
            <span>× {it.qty}</span>
          ) : (
            <>
              <Input
                aria-label={"Jumlah " + label(it)}
                className="w-20"
                type="number"
                min="1"
                step="1"
                max={original?.pricing.items.find((o) => same(o, it))?.qty || 100000}
                value={it.qty || ""}
                onChange={(e) =>
                  onChange(items.map((v, j) => (i === j ? { ...v, qty: Number(e.target.value) } : v)))
                }
                required
              />
              <Button
                variant="outline"
                size="icon"
                type="button"
                disabled={!!original && items.length === 1}
                aria-label={"Hapus " + label(it)}
                onClick={() => changeQty(i, 0)}
              >
                <X size={14} />
              </Button>
            </>
          )}
        </div>
      ))}
      <div aria-live="polite">
        {preview.loading && <p>Menghitung harga…</p>}
        {preview.error && (
          <p role="alert" className="text-danger-ink">
            {preview.error}
          </p>
        )}
        <Breakdown quote={preview.quote} />
      </div>
    </div>
  );
}
