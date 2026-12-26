import React, { useState } from "react";
import { Wallet, ArrowRight } from "lucide-react";
import { formatRupiah } from "@/lib/api";
import { memberApi } from "@/lib/memberApi";
import { dateText, errorText, newId, pointCard, pointsText } from "@/lib/points";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

export default function AffiliateWallet({ data, onRefresh, children }) {
  const { coupon, stats, affiliate = [] } = data;
  const max = Math.max(0, Math.floor(stats.affiliate_balance / stats.step));
  const [code, setCode] = useState("");
  const [amount, setAmount] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [request, setRequest] = useState(newId);
  const [open, setOpen] = useState(false);
  const value = Number(amount) * stats.step;

  async function submit(e, create = false) {
    e.preventDefault();
    if (busy) return;
    if (
      create &&
      !window.confirm(`Pakai ${code} sebagai kode affiliate tetap? Kode hanya bisa dibuat sekali.`)
    )
      return;
    setBusy(true);
    setErr("");
    try {
      if (create) await memberApi.post("/member/affiliate-code", { code });
      else
        await memberApi.post("/member/convert", {
          request_id: request,
          amount: Number(amount),
          step: stats.step,
          password: pw,
        });
      toast.success(create ? "Kode sudah bisa dipakai." : pointsText(amount) + " masuk ke akunmu.");
      setRequest(newId());
      setAmount("");
      setOpen(false);
      onRefresh();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setPw("");
      setBusy(false);
    }
  }

  return (
    <section className={pointCard + " space-y-4"}>
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <div>
          <h2 className="text-sm text-muted-foreground flex gap-2 items-center">
            <Wallet size={17} />
            Saldo affiliate
          </h2>
          <p data-testid="affiliate-balance" className="font-heading text-3xl font-semibold mt-1">
            {formatRupiah(stats.affiliate_balance)}
          </p>
          {stats.affiliate_pending > 0 && (
            <p className="text-xs mt-1">
              Menunggu pesanan selesai · {formatRupiah(stats.affiliate_pending)}
            </p>
          )}
        </div>
        <Button
          data-testid="toggle-convert"
          disabled={!max || busy}
          onClick={() => {
            setOpen(!open);
            setErr("");
            setPw("");
          }}
        >
          {open ? "Tutup" : "Tukar jadi poin"}
          <ArrowRight size={16} />
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        {formatRupiah(stats.step)} saldo = 1 poin. Sisa saldo tetap tersimpan. Saldo hanya untuk ditukar
        ke poin dan tidak bisa diuangkan.
      </p>
      {stats.affiliate_balance < 0 && (
        <p className="text-sm text-danger-ink">
          Ada selisih akibat retur. Komisi selanjutnya menutup selisih sebelum kamu bisa menukar hadiah
          lagi.
        </p>
      )}
      {open && (
        <form className="rounded-xl bg-accent p-4 space-y-3 text-sm" onSubmit={submit}>
          <label className="block">
            Jumlah poin (maksimal {max})
            <Input
              className="mt-1"
              data-testid="convert-amount"
              type="number"
              min="1"
              max={max}
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          {value > 0 && value <= stats.affiliate_balance && (
            <p>
              Saldo terpakai {formatRupiah(value)} · Sisa {formatRupiah(stats.affiliate_balance - value)}
            </p>
          )}
          <label className="block">
            Password member
            <Input
              data-testid="convert-pw"
              className="mt-1"
              type="password"
              required
              autoComplete="current-password"
              value={pw}
              onChange={(e) => setPw(e.target.value)}
            />
          </label>
          <Button disabled={busy || !amount} data-testid="submit-convert">
            {busy ? "Memproses…" : "Konfirmasi penukaran"}
          </Button>
        </form>
      )}
      {err && (
        <p role="alert" className="text-sm text-danger-ink">
          {err}
        </p>
      )}
      {coupon.can_choose ? (
        <form className="border-t pt-4 space-y-3 text-sm" onSubmit={(e) => submit(e, true)}>
          <label className="block">
            <strong>Buat kode affiliate sendiri</strong>
            <p className="mt-1 text-muted-foreground">
              Gunakan sendiri atau bagikan. Pembeli hemat 5% tanpa batas potongan. Kamu mendapat 2%
              setelah diskon untuk barang yang memenuhi syarat.
            </p>
            <Input
              data-testid="choose-code"
              className="mt-3 uppercase"
              placeholder="Contoh BUDIHEMAT"
              value={code}
              required
              minLength={3}
              maxLength={20}
              pattern="[A-Z0-9]{3,20}"
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
          </label>
          <p className="text-xs text-muted-foreground">
            3–20 huruf atau angka, tanpa spasi. Kode hanya bisa dibuat sekali.
          </p>
          <Button data-testid="submit-code" disabled={busy}>
            Buat kode
          </Button>
        </form>
      ) : coupon.active ? (
        children
      ) : (
        <p>Kode affiliate sedang nonaktif.</p>
      )}
      {!!affiliate.length && (
        <details className="text-sm border-t pt-3">
          <summary className="font-semibold cursor-pointer">Riwayat komisi</summary>
          {affiliate.map((a, i) => (
            <p key={i} className="flex justify-between gap-3 py-2 border-b">
              <span>
                {dateText(a.date)} · {a.channel === "offline" ? "Toko" : "Online"} · {a.status}
                {a.reversed > 0 && <small className="block text-danger-ink">Koreksi retur −{formatRupiah(a.reversed)}</small>}
              </span>
              <strong>{formatRupiah(a.amount)}</strong>
            </p>
          ))}
        </details>
      )}
    </section>
  );
}
