import { Basket, useQuote, Breakdown } from "@/components/Basket";
import { cartLines } from "@/lib/discount";
import React, { useEffect, useState } from "react";
import { Store, CheckCircle2 } from "lucide-react";
import { api, formatRupiah } from "@/lib/api";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { errorText, newId, pointCard } from "@/lib/points";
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
  const [code, setCode] = useState("");
  const [items, setItems] = useState([]);
  const buyer = useBuyer(username);
  const preview = useQuote(items, code);
  const manual = !code.trim() && !items.length;
  const total = manual ? Number(amount) : preview.quote?.total;
  const valid = (!username.trim() || (buyer && !buyer.error)) && (manual ? total > 0 : !!preview.quote);
  const next = () => {
    setSaved(null);
    setId(newId());
    setAmount("");
    setReceipt("");
    setUsername("");
    setCode("");
    setItems([]);
  };
  const submit = async (e) => {
    e.preventDefault();
    if (busy || !valid) return;
    setBusy(true);
    try {
      const { data } = await api.post("/staff/sales", {
        member_username: username.trim(),
        request_id: id,
        total,
        receipt: receipt.trim(),
        items: cartLines(items),
        coupon_code: code.trim(),
      });
      setSaved(data);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className={pointCard + " mx-auto max-w-xl space-y-4"}>
      <h2 className="font-heading text-xl flex items-center gap-2 font-semibold">
        <Store size={22} />
        Kasir toko
      </h2>
      {saved ? (
        <>
          <p className="flex gap-2 items-center text-brand-ink">
            <CheckCircle2 />
            {saved.status} · {saved.receipt}
          </p>
          {saved.pricing ? (
            <Breakdown quote={saved.pricing} />
          ) : (
            <p>Total {formatRupiah(saved.total)}</p>
          )}
          <Button onClick={next} className="w-full">
            Transaksi berikutnya
          </Button>
        </>
      ) : (
        <form onSubmit={submit} className="space-y-4 text-sm">
          <p className="text-muted-foreground">
            Pakai satu kode dan pilih semua barang dari katalog. Untuk pesanan WhatsApp, selesaikan
            transaksi di menu Pesanan.
          </p>
          <label className="block">
            Kupon toko atau kode affiliate (opsional)
            <Input
              data-testid="cash-code"
              className="mt-1"
              maxLength={100}
              value={code}
              placeholder="Satu kode per nota"
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
          </label>
          <Basket items={items} onChange={setItems} preview={preview} />
          {manual && (
            <label className="block">
              Atau isi total nota tanpa kode (Rp)
              <Input
                data-testid="cash-total"
                type="number"
                min="1"
                required
                className="mt-1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
          )}
          <div className="grid sm:grid-cols-2 gap-3">
            <label>
              Username pembeli (opsional)
              <Input
                data-testid="cash-username"
                className="mt-1"
                value={username}
                maxLength={30}
                onChange={(e) => setUsername(e.target.value)}
              />
              {buyer && <small>{buyer.error || buyer.name}</small>}
            </label>
            <label>
              Nomor nota (opsional)
              <Input
                className="mt-1"
                value={receipt}
                maxLength={60}
                onChange={(e) => setReceipt(e.target.value)}
              />
            </label>
          </div>
          <p className="text-muted-foreground text-xs">
            Saldo hanya diberikan ke pemilik kode affiliate. Username pembeli hanya untuk riwayat.
          </p>
          <Button data-testid="cash-save" className="w-full h-11" disabled={!valid || busy}>
            {busy ? "Menyimpan…" : "Lunas · Simpan transaksi"}
          </Button>
        </form>
      )}
    </section>
  );
}
