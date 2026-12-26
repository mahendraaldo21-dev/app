import React, { useState, useEffect, useCallback } from "react";
import { Gift, Pencil, Plus, RefreshCw, Smartphone, Zap, Package, Ticket } from "lucide-react";
import { api, formatRupiah } from "@/lib/api";
import { dateText, pointsText, kinds, errorText, pointCard } from "@/lib/points";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { toast } from "sonner";

export function RewardIcon({ kind }) {
  const Icon = { pulsa: Smartphone, pln: Zap, barang: Package, lainnya: Ticket }[kind] || Gift;
  return (
    <span className="store-icon">
      <Icon size={21} />
    </span>
  );
}
function RewardEditor({ initial, save, busy }) {
  const [draft, setDraft] = useState({ ...initial, quota: initial.quota ?? "" });
  const bind = (key) => ({
    value: draft[key],
    onChange: (e) => setDraft({ ...draft, [key]: e.target.value }),
  });
  return (
    <form
      className="space-y-4 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        const body = {
          name: draft.name.trim(),
          kind: draft.kind,
          description: draft.description.trim(),
          active: draft.active,
          cost: Number(draft.cost),
          quota: draft.quota === "" ? null : Number(draft.quota),
        };
        save(
          () =>
            initial.id
              ? api.put("/admin/rewards/" + initial.id, body)
              : api.post("/admin/rewards", body),
          "Hadiah disimpan",
        );
      }}
    >
      <label className="block">
        Nama hadiah
        <Input
          {...bind("name")}
          maxLength={80}
          required
          className="mt-1"
          placeholder="Contoh, Pulsa Rp5.000"
        />
      </label>
      <label className="block">
        Jenis hadiah
        <select
          {...bind("kind")}
          className="block w-full border border-input bg-background rounded-md h-11 px-3 mt-1"
        >
          {Object.entries(kinds).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        Petunjuk untuk member
        <Input
          {...bind("description")}
          maxLength={300}
          className="mt-1"
          placeholder="Contoh, Ambil di kasir dengan akun member"
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label>
          Poin yang dibutuhkan
          <Input type="number" {...bind("cost")} required min={1} max={1000000000} className="mt-1" />
        </label>
        <label>
          Kuota total
          <Input
            type="number"
            {...bind("quota")}
            min={0}
            max={100000000}
            placeholder="Tanpa batas"
            className="mt-1"
          />
        </label>
      </div>
      <p className="text-xs text-muted-foreground">
        Kuota mencakup hadiah yang sudah dipesan dan diserahkan. Untuk menambah stok, naikkan kuota
        total.
      </p>
      <label className="flex gap-2 items-center">
        <input
          type="checkbox"
          checked={draft.active}
          onChange={(e) => setDraft({ ...draft, active: e.target.checked })}
        />{" "}
        Tampilkan ke member
      </label>
      <Button disabled={busy} className="w-full h-11">
        Simpan hadiah
      </Button>
    </form>
  );
}
function Fulfillment({ item, save, busy }) {
  const [note, setNote] = useState("");
  const submit = (status) => {
    if (status === "Ditolak" && !note.trim()) return toast.error("Isi alasan sebelum menolak.");
    if (
      status === "Selesai" &&
      !window.confirm("Hadiah sudah diserahkan atau dikirim ke tujuan yang benar?")
    )
      return;
    if (status === "Ditolak" && !window.confirm("Batalkan permintaan dan kembalikan poin serta kuota?"))
      return;
    save(
      () =>
        api.patch("/admin/redemptions/" + item.id, {
          status,
          note: status === "Diproses" ? "" : note.trim(),
        }),
      "Status diperbarui",
    );
  };
  const processing = item.status === "Diproses";
  return (
    <article className="py-4 space-y-2 break-words">
      <div className="flex flex-wrap gap-2 items-center justify-between">
        <strong>
          {item.name} · {pointsText(item.cost)}
        </strong>
        <span className="text-gold-ink bg-gold-soft rounded-full px-3 py-1 text-xs font-semibold">
          {item.status}
        </span>
      </div>
      <p>
        {item.name_member} (@{item.username}) · {dateText(item.created_at)}
      </p>
      {item.target && (
        <p className="text-base">
          Tujuan <strong className="select-all">{item.target}</strong>
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        {processing
          ? "Pastikan nomor benar. Kirim hadiah secara manual sebelum menandai selesai."
          : "Tekan Proses sebelum mengirim hadiah agar tidak dikirim dua kali."}
      </p>
      <label className="block">
        {processing ? "Pesan untuk member, token PLN atau bukti pengisian" : "Alasan jika ditolak"}
        <Input
          value={note}
          maxLength={300}
          onChange={(e) => setNote(e.target.value)}
          className="mt-1 h-11"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy} onClick={() => submit(processing ? "Selesai" : "Diproses")}>
          {processing ? "Tandai selesai" : "Proses"}
        </Button>
        <Button disabled={busy} variant="outline" onClick={() => submit("Ditolak")}>
          Tolak & kembalikan poin
        </Button>
      </div>
    </article>
  );
}
function Settings({ data, save, busy }) {
  const [step, setStep] = useState(data.step);
  const [username, setUsername] = useState(data.cashier?.username || "");
  const [password, setPassword] = useState("");
  const [active, setActive] = useState(data.cashier?.active ?? true);
  return (
    <div className={pointCard + " space-y-4 text-sm"}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (
            window.confirm(
              "Kurs ini berlaku saat member menukar saldo affiliate. Poin yang sudah ditukar tetap sama.",
            )
          )
            save(() => api.put("/admin/points/rate", { step: Number(step) }), "Aturan diperbarui");
        }}
      >
        <h2 className="text-xl font-semibold">Kurs saldo affiliate</h2>
        <label className="block">
          Saldo affiliate untuk 1 poin (Rp)
          <Input
            type="number"
            min={1}
            max={100000000}
            value={step}
            required
            onChange={(e) => setStep(e.target.value)}
            className="mt-1 h-11"
          />
        </label>
        <p className="text-xs text-muted-foreground">
          Saat ini {formatRupiah(data.step)} per poin. Sisa saldo tetap tersimpan sampai penukaran
          berikutnya.
        </p>
        <Button disabled={busy || Number(step) === data.step}>Simpan aturan</Button>
      </form>
      <details className="pt-4 border-t">
        <summary className="font-bold cursor-pointer">
          Akun khusus kasir {data.cashier?.active ? "· Aktif" : "· Nonaktif"}
        </summary>
        <form
          className="space-y-3 mt-3"
          onSubmit={(e) => {
            e.preventDefault();
            save(
              () => api.put("/admin/points/cashier", { username, password, active }),
              "Akses kasir disimpan",
            );
            setPassword("");
          }}
        >
          <p className="text-xs text-muted-foreground">
            Masuk lewat halaman login admin. Kasir hanya bisa mencari member dan mencatat belanja di
            toko. Menyimpan perubahan mengakhiri sesi kasir lama.
          </p>
          <label className="block">
            Username kasir
            <Input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoCapitalize="none"
              required
              minLength={3}
              maxLength={30}
            />
          </label>
          <label className="block">
            Password kasir
            <Input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required={!data.cashier || username !== data.cashier.username}
              minLength={8}
              placeholder={data.cashier ? "Kosongkan jika tetap" : "Minimal 8 karakter"}
            />
          </label>
          <label className="flex gap-2">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />{" "}
            Aktifkan akun kasir
          </label>
          <Button disabled={busy}>Simpan akses kasir</Button>
        </form>
      </details>
    </div>
  );
}
export default function RewardsManager() {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    try {
      const r = await api.get("/admin/points");
      setData(r.data);
      setFailed(false);
    } catch (e) {
      setFailed(true);
      toast.error(errorText(e));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  const save = async (action, msg) => {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      setEditor(null);
      toast.success(msg);
      await load();
    } catch (e) {
      toast.error(errorText(e));
      if (e.response?.status === 409) await load();
    } finally {
      setBusy(false);
    }
  };
  if (failed) return <Button onClick={load}>Coba muat ulang</Button>;
  if (!data) return <p>Memuat hadiah…</p>;
  const pending = data.redemptions.filter((r) => ["Menunggu", "Diproses"].includes(r.status));
  const closed = data.redemptions.filter((r) => ["Selesai", "Ditolak"].includes(r.status));
  return (
    <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr] items-start">
      <div className="space-y-5 min-w-0">
        <section className={pointCard}>
          <div className="flex gap-3 items-center justify-between">
            <h2 className="text-xl font-semibold">Permintaan hadiah ({pending.length})</h2>
            <Button
              disabled={busy}
              variant="outline"
              size="icon"
              aria-label="Perbarui permintaan"
              onClick={load}
            >
              <RefreshCw />
            </Button>
          </div>
          {pending.length === 0 && (
            <p className="mt-3 text-sm text-muted-foreground">
              Belum ada penukaran yang perlu diproses.
            </p>
          )}
          <div className="divide-y text-sm">
            {pending.map((r) => (
              <Fulfillment key={r.id + r.status} item={r} save={save} busy={busy} />
            ))}
          </div>
          <details className="mt-4 text-sm">
            <summary className="cursor-pointer text-brand-ink font-semibold">Riwayat penukaran</summary>
            {closed.length === 0 && <p className="mt-3">Belum ada riwayat.</p>}
            {closed.map((r) => (
              <p className="border-t py-3 mt-2 break-words" key={r.id}>
                <strong>
                  {r.name} · {r.status}
                </strong>
                <br />@{r.username} · {dateText(r.updated_at)}
                <br />
                {r.target} {r.note}
              </p>
            ))}
          </details>
        </section>
        <section className={pointCard}>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <h2 className="text-xl font-semibold">Katalog hadiah</h2>
            <Button
              onClick={() =>
                setEditor({ name: "", kind: "pulsa", cost: "", description: "", active: true })
              }
            >
              <Plus />
              Tambah hadiah
            </Button>
          </div>
          {data.rewards.length === 0 && (
            <p className="mt-4 text-sm text-muted-foreground">
              Tambahkan pulsa, token listrik atau barang. Tentukan poin dan kuotanya sebelum ditampilkan.
            </p>
          )}
          {data.rewards.map((r) => (
            <div key={r.id} className="flex gap-3 items-center border-t pt-4 mt-4">
              <RewardIcon kind={r.kind} />
              <div className="min-w-0 break-words flex-1">
                <strong>{r.name}</strong>
                <p className="text-sm text-muted-foreground">
                  {pointsText(r.cost)} ·{" "}
                  {r.active
                    ? r.remaining == null
                      ? "Tanpa batas"
                      : "Sisa " + r.remaining + " / " + r.quota
                    : "Disembunyikan"}
                </p>
              </div>
              <Button
                variant="outline"
                size="icon"
                aria-label={"Edit " + r.name}
                onClick={() => setEditor(r)}
              >
                <Pencil />
              </Button>
            </div>
          ))}
        </section>
      </div>
      <Settings key={data.step + JSON.stringify(data.cashier)} data={data} save={save} busy={busy} />
      <Dialog
        open={!!editor}
        onOpenChange={(open) => {
          if (!open) setEditor(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editor?.id ? "Edit hadiah" : "Tambah hadiah"}</DialogTitle>
            <DialogDescription>Perubahan berlaku untuk permintaan penukaran baru.</DialogDescription>
          </DialogHeader>
          {editor && <RewardEditor initial={editor} save={save} busy={busy} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
