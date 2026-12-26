import React, { useState } from "react";
import { CheckCircle2, ReceiptText, Store, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { api, formatRupiah as rp } from "@/lib/api";
import { dateText, errorText, newId, pointCard } from "@/lib/points";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import Counter, { useBuyer } from "@/components/Counter";

export function AdminCounter() {
  const [offline, setOffline] = useState(false);
  return (
    <div className="space-y-5">
      <div className="mx-auto grid max-w-md grid-cols-2 gap-1 rounded-xl bg-muted p-1">
        <Button variant={offline ? "ghost" : "default"} aria-pressed={!offline}
          className="px-1" onClick={() => setOffline(false)}><Store/>Katalog web</Button>
        <Button variant={offline ? "default" : "ghost"} aria-pressed={offline}
          className="px-1" onClick={() => setOffline(true)}><ReceiptText/>Affiliate offline</Button>
      </div>
      <div hidden={offline}><Counter/></div>
      <div hidden={!offline}><OfflineSale/></div>
    </div>
  );
}

// Preview only. The server resolves the active code and independently calculates both amounts.
export function amounts(gross, blocked, prev) {
  if (!/^\d{1,11}$/.test(gross) || !/^\d{1,11}$/.test(blocked)) return null;
  const subtotal = Number(gross), excluded = Number(blocked), eligible = subtotal - excluded;
  if (subtotal > 10000000000 || eligible < 0) return null;
  if (prev && (subtotal >= prev.subtotal || eligible > prev.eligible_subtotal || excluded > prev.excluded_subtotal)) return null;
  const rule = prev?.rule;
  const discount = eligible < (rule?.min_purchase || 0) ? 0 : Math.floor(eligible * (rule?.discount_percent ?? 5) / 100);
  const total = subtotal - discount;
  if ((!prev && !discount) || (prev && total > prev.total)) return null;
  const commission = Math.floor((eligible - discount) * (rule?.commission_percent ?? 2) / 100);
  return {subtotal, excluded_subtotal: excluded, eligible_subtotal: eligible, discount, total, commission};
}

function AmountFields({ gross, blocked, setGross, setBlocked, returning }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="space-y-1">{returning ? "Sisa subtotal" : "Subtotal sebelum diskon"} (Rp)
        <Input required inputMode="numeric" pattern="[0-9]+" maxLength={11} value={gross}
          placeholder="500000" onChange={e => setGross(e.target.value)}/>
      </label>
      <label className="space-y-1">{returning ? "Sisa tanpa diskon" : "Barang tanpa diskon"} (Rp)
        <Input required inputMode="numeric" pattern="[0-9]+" maxLength={11} value={blocked}
          onChange={e => setBlocked(e.target.value)}/>
      </label>
    </div>
  );
}

function Summary({ value, prev }) {
  if (!value) return null;
  const rows = [
    ["Dasar diskon", value.eligible_subtotal],
    ["Diskon affiliate", -value.discount],
    [prev ? "Sisa pembayaran" : "Total bayar", value.total],
    [prev ? "Sisa komisi" : "Komisi affiliate", value.commission],
  ];
  if (prev) rows.push(["Koreksi komisi", value.commission - prev.commission], ["Dana kembali", prev.total - value.total]);
  return (
    <dl className="rounded-xl border border-border bg-accent/40 p-4 space-y-2 tabular-nums" aria-live="polite">
      {rows.map(([key,n],i) => (
        <div key={key} className={"flex flex-wrap justify-between gap-1 " +
          (i === rows.length-1 ? "border-t pt-2 font-semibold text-brand-ink" : "")}>
          <dt>{key}</dt><dd className="font-medium">{rp(n)}</dd>
        </div>
      ))}
    </dl>
  );
}

function OfflineSale() {
  const [gross,setGross] = useState("");
  const [blocked,setBlocked] = useState("0");
  const [receipt,setReceipt] = useState("");
  const [code,setCode] = useState("");
  const [user,setUser] = useState("");
  const [id,setId] = useState(newId);
  const [busy,setBusy] = useState(false);
  const [saved,setSaved] = useState(null);
  const [checked,setChecked] = useState(null);
  const [error,setError] = useState("");
  const buyer = useBuyer(user);
  const q = amounts(gross,blocked);
  const valid = q && receipt.trim() && /^[A-Z0-9]{3,20}$/.test(code.trim()) &&
    (!user.trim() || (buyer && !buyer.error));
  async function save(e) {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError("");
    try {
      const payload = {
        request_id: id, receipt: receipt.trim(), coupon_code: code.trim(), member_username: user.trim(),
        subtotal: q.subtotal, excluded_subtotal: q.excluded_subtotal, total: q.total,
      };
      if (!checked) {
        const {data} = await api.post("/admin/offline-affiliate/check", payload);
        setChecked(data);
        return;
      }
      const {data} = await api.post("/admin/offline-affiliate", payload);
      setSaved(data);
    } catch (err) {
      setError(errorText(err));
    } finally { setBusy(false); }
  }
  function next() {
    setSaved(null); setChecked(null); setGross(""); setBlocked("0"); setUser(""); setCode(""); setReceipt(""); setId(newId());
  }
  if (saved) return (
    <section role="status" className={pointCard + " mx-auto max-w-lg space-y-4"}>
      <h2 className="font-semibold text-lg flex gap-2"><CheckCircle2/>Nota sudah tercatat</h2>
      <p className="break-all">{saved.purchase_ref} · {saved.coupon_code}</p>
      <Summary value={saved.pricing}/>
      <p className="text-sm">Tandai sudah diinput di Riwayat APK. Untuk retur, cari nomor nota di Pesanan.</p>
      <Button className="w-full" onClick={next}>Catat nota berikutnya</Button>
    </section>
  );
  return (
    <form onSubmit={save} onChange={() => {setError(""); setChecked(null);}} className={pointCard + " mx-auto max-w-3xl space-y-5 text-sm"}>
      <div>
        <h2 className="font-heading font-semibold text-xl">Nota affiliate offline</h2>
        <p className="mt-1 text-muted-foreground">Salin nota awal dari Riwayat APK. Katalog dan stok website tetap terpisah.</p>
      </div>
      <fieldset disabled={busy} className="space-y-4 min-w-0">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1">Nomor nota
            <Input required maxLength={60} placeholder="TRX-20261226-0001" value={receipt}
              onChange={e => setReceipt(e.target.value.toUpperCase())}/>
          </label>
          <label className="space-y-1">Kode affiliate
            <Input required maxLength={20} placeholder="Kode dari nota" value={code}
              onChange={e => setCode(e.target.value.trim().toUpperCase())}/>
          </label>
        </div>
        <label className="block space-y-1">Username pembeli (opsional)
          <Input value={user} maxLength={30} placeholder="Hanya untuk riwayat pembeli" onChange={e => setUser(e.target.value)}/>
          {buyer && <small>{buyer.error || buyer.name}</small>}
        </label>
        <AmountFields {...{gross,blocked,setGross,setBlocked}}/>
        <p className="text-xs text-muted-foreground">Isi rupiah utuh tanpa titik. Subtotal sudah termasuk barang tanpa diskon.</p>
        {gross && !q && <p role="alert" className="text-danger-ink">Periksa nominal. Bagian yang mendapat diskon harus menghasilkan potongan minimal Rp1.</p>}
        <Summary value={checked?.pricing || q}/>
        {checked && <p role="status" className="font-semibold text-brand-ink break-words">
          Pemilik kode {code} · @{checked.owner}
        </p>}
        {error && <p role="alert" className="text-danger-ink">{error}</p>}
        <p className="text-muted-foreground">Cocokkan total dengan nota. Setelah disimpan, komisi langsung masuk ke saldo pemilik kode yang valid.</p>
        <Button type="submit" disabled={busy || !valid} className="w-full h-11">
          {busy ? "Memproses…" : checked ? "Simpan nota dan komisi" : "Periksa nota dan kode"}
        </Button>
      </fieldset>
    </form>
  );
}

export function OfflineReturn({order, onDone}) {
  const prev = order.pricing;
  const [gross,setGross] = useState(String(prev.subtotal));
  const [blocked,setBlocked] = useState(String(prev.excluded_subtotal));
  const [reason,setReason] = useState("");
  const [busy,setBusy] = useState(false);
  const q = amounts(gross,blocked,prev);
  async function submit(e) {
    e.preventDefault();
    if (!q || busy || !reason.trim()) return;
    if (!window.confirm("Simpan retur " + order.purchase_ref + " dengan dana kembali " +
      rp(prev.total - q.total) + "? Komisi dikurangi " + rp(prev.commission - q.commission) + ".")) return;
    setBusy(true);
    try {
      const {data} = await api.post("/admin/offline-affiliate/" + order.id + "/return", {
        revision:order.offline_revision, reason:reason.trim(), subtotal:q.subtotal, excluded_subtotal:q.excluded_subtotal,
      });
      toast.success("Retur tersimpan. Komisi telah disesuaikan.");
      onDone(data, false);
    } catch (err) { toast.error(errorText(err)); }
    finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="space-y-4 text-sm">
      <div className="bg-muted p-3 rounded-xl space-y-1">
        <p className="break-all font-semibold">{order.purchase_ref} · {order.coupon_code}</p>
        <p>Subtotal awal {rp(order.offline_initial.subtotal)} · Tanpa diskon {rp(order.offline_initial.excluded_subtotal)}</p>
        <p>Pembayaran tersisa {rp(prev.total)} · Komisi {rp(prev.commission)}</p>
      </div>
      {order.offline_returns.map((r,i) => (
        <div className="border-l-2 pl-3 break-words" key={i}>
          <small>{dateText(r.at)} · {r.actor}</small>
          <p>{r.reason}</p>
          <p>Dana kembali {rp(r.refund)} · Komisi berkurang {rp(r.commission_reversed)}</p>
        </div>
      ))}
      {order.status === "Dibatalkan" ? <strong>Nota dibatalkan seluruhnya.</strong> : (
        <fieldset disabled={busy} className="space-y-4 min-w-0">
          <p>Salin <strong>sisa setelah retur</strong> dari APK. Untuk retur semua barang, isi kedua nilai dengan nol.</p>
          <Button type="button" variant="outline" onClick={() => {setGross("0");setBlocked("0");}}><Undo2/>Retur penuh</Button>
          <AmountFields returning {...{gross,blocked,setGross,setBlocked}}/>
          {!q && <p className="text-muted-foreground">Kurangi subtotal atau pilih retur penuh. Nilai setiap kelompok tidak boleh bertambah.</p>}
          <label className="block space-y-1">Alasan retur
            <Input required maxLength={180} value={reason} onChange={e=>setReason(e.target.value)}/>
          </label>
          <Summary value={q} prev={prev}/>
          <p>Saldo affiliate dapat menjadi minus. Dana pelanggan dikembalikan lewat kasir.</p>
          <Button type="submit" disabled={!q || !reason.trim() || busy} className="w-full h-11">Simpan retur</Button>
        </fieldset>
      )}
    </form>
  );
}
