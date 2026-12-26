import React, { useEffect, useState, useRef } from "react";
import { Store, CheckCircle2, ReceiptText } from "lucide-react";
import { api, formatRupiah } from "@/lib/api";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { errorText, newId, pointsText, pointCard } from "@/lib/points";
import { toast } from "sonner";

export function useBuyer(username) {
  const normalized = username.trim().toLowerCase();
  const [result, setResult] = useState(null);
  useEffect(() => {
    setResult(null);
    if (normalized.length < 3) return;
    let live = true;
    const timer = setTimeout(() => {
      api
        .get("/staff/member", { params: { username: normalized } })
        .then((r) => {
          if (live) setResult(r.data);
        })
        .catch((e) => {
          if (live) setResult({ error: errorText(e), username: normalized });
        });
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [normalized]);
  return result?.username === normalized ? result : null;
}

export default function Counter() {
  const [username, setUsername] = useState("");
  const [amount, setAmount] = useState("");
  const [receipt, setReceipt] = useState("");
  const [saved, setSaved] = useState(null);
  const [busy, setBusy] = useState(false);
  const [id, setId] = useState(newId);
  const input = useRef(null);
  const buyer = useBuyer(username);
  const total = Number(amount);
  const valid = buyer && !buyer.error && total > 0 && total <= 1000000000;
  const gain = valid ? Math.floor((total + buyer.carry) / buyer.step) : 0;
  const next = () => {
    setSaved(null);
    setUsername("");
    setAmount("");
    setReceipt("");
    setId(newId());
    requestAnimationFrame(() => input.current?.focus());
  };
  const submit = async (e) => {
    e.preventDefault();
    if (busy || !valid) return;
    setBusy(true);
    try {
      const r = await api.post("/staff/sales", {
        member_username: buyer.username,
        total,
        receipt: receipt.trim(),
        step: buyer.step,
        request_id: id,
      });
      setSaved(r.data);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className={pointCard + " max-w-2xl mx-auto"}>
      <div className="flex items-center gap-3 mb-4">
        <span className="store-icon">
          <Store size={22} />
        </span>
        <div>
          <h2 className="font-heading text-2xl font-semibold">Kasir toko</h2>
          <p className="text-sm text-muted-foreground">Catat belanja member setelah pembayaran diterima.</p>
        </div>
      </div>
      {saved ? (
        <div className="space-y-4" role="status">
          <div className="rounded-xl p-5 bg-success-soft text-success-ink">
            <CheckCircle2 />
            <h3 className="text-xl font-semibold mt-2">
              {saved.status === "Selesai" ? "Transaksi tercatat" : "Transaksi dibatalkan"}
            </h3>
            <p className="break-words">
              @{saved.username} · {formatRupiah(saved.total)}
            </p>
            <p>
              Saldo tersedia <strong>{pointsText(saved.balance)}</strong>
            </p>
            <p className="mt-2 text-xs break-all">Nota {saved.receipt}</p>
          </div>
          <Button onClick={next} className="w-full h-12">
            Transaksi berikutnya
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <label className="block text-sm font-semibold">
            Username member
            <Input
              data-testid="cash-username"
              ref={input}
              autoCapitalize="none"
              autoComplete="off"
              maxLength={30}
              placeholder="Misalnya budi123"
              required
              value={username}
              className="mt-1 h-12 text-base"
              onChange={(e) => setUsername(e.target.value)}
              disabled={busy}
            />
          </label>
          <div aria-live="polite" className="text-sm">
            {buyer?.error ? (
              <p className="text-danger-ink">{buyer.error}</p>
            ) : buyer ? (
              <div className="flex justify-between items-center gap-2 rounded-xl p-3 bg-accent text-accent-foreground">
                <strong className="break-all">{buyer.name}</strong>
                <span className="shrink-0">{pointsText(buyer.balance)}</span>
              </div>
            ) : username.trim().length >= 3 ? (
              "Mencari member…"
            ) : (
              "Cocokkan nama member sebelum menyimpan."
            )}
          </div>
          <label className="block text-sm font-semibold">
            Total dibayar setelah diskon (Rp)
            <Input
              data-testid="cash-total"
              inputMode="numeric"
              placeholder="0"
              required
              value={amount ? total.toLocaleString("id-ID") : ""}
              onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, "").slice(0, 10))}
              disabled={busy}
              className="mt-1 h-12 text-xl font-semibold"
            />
          </label>
          {total > 1000000000 && <p role="alert">Periksa nominal transaksi.</p>}
          <details className="text-sm text-muted-foreground">
            <summary className="cursor-pointer font-semibold text-brand-ink">
              Nomor nota kasir (opsional)
            </summary>
            <label className="block mt-1">
              Gunakan nomor unik untuk mencegah input ulang.
              <Input
                maxLength={60}
                placeholder="Otomatis jika kosong"
                value={receipt}
                disabled={busy}
                onChange={(e) => setReceipt(e.target.value)}
                className="mt-1 h-11"
              />
            </label>
          </details>
          {valid && (
            <div className="bg-accent text-accent-foreground p-4 rounded-xl" aria-live="polite">
              <div className="flex gap-2 items-center justify-between flex-wrap">
                <span>{formatRupiah(total)}</span>
                <strong className="font-heading text-2xl">+{pointsText(gain)}</strong>
              </div>
              <p className="text-xs mt-1">
                {buyer.carry > 0
                  ? "Termasuk sisa belanja sebelumnya " + formatRupiah(buyer.carry) + ". "
                  : ""}
                {(total + buyer.carry) % buyer.step > 0
                  ? "Sisa " +
                    formatRupiah((total + buyer.carry) % buyer.step) +
                    " dibawa ke transaksi berikutnya."
                  : "Setiap " + formatRupiah(buyer.step) + " mendapat 1 poin."}
              </p>
            </div>
          )}
          <Button type="submit" data-testid="cash-submit" disabled={!valid || busy} className="w-full h-12">
            <ReceiptText />
            {busy ? "Menyimpan…" : "Lunas · Simpan transaksi"}
          </Button>
          <p className="text-xs text-muted-foreground">
            Khusus belanja langsung. Pesanan WhatsApp yang diambil di toko cukup diselesaikan lewat menu
            Pesanan.
          </p>
        </form>
      )}
    </section>
  );
}
