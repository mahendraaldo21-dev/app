import React, { useCallback, useEffect, useRef, useState } from "react";
import { api, formatRupiah } from "@/lib/api";
import { describeCoupon } from "@/lib/discount";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { dateText, errorText, newId, pointsText } from "@/lib/points";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, Pencil, Trash2, Wallet, Users } from "lucide-react";
import { toast } from "sonner";

function errText(err, fallback) {
  const d = err && err.response && err.response.data ? err.response.data.detail : null;
  return typeof d === "string" ? d : fallback;
}

export function buildMemberPayload(form, isEdit) {
  const base = {
    name: form.name.trim(),
    discount_percent: parseFloat(form.discount_percent) || 0,
    max_discount: parseFloat(form.max_discount) || 0,
    min_purchase: parseFloat(form.min_purchase) || 0,
  };
  if (isEdit) {
    if (form.password) base.new_password = form.password;
    return base;
  }
  return {
    ...base,
    member_id: form.member_id.trim().toLowerCase(),
    password: form.password,
    referral_code: form.referral_code.trim().toUpperCase(),
  };
}

// ===== Daftar member (tampilan saja) =====
export function MembersView({
  members,
  query,
  setQuery,
  loading,
  onAdd,
  onEdit,
  onBalance,
  onToggle,
  onDelete,
}) {
  return (
    <div className="bg-card rounded-3xl border border-border soft-shadow p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-brand-ink" />
          <h2 className="font-heading text-xl font-semibold">Member dan poin</h2>
        </div>
        <Button
          data-testid="add-member-btn"
          onClick={onAdd}
          className="rounded-full bg-brand hover:bg-brand-hover text-white"
        >
          <Plus className="h-4 w-4 mr-1" /> Tambah Member
        </Button>
      </div>
      <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
        Gunakan username saat mencatat belanja. Kelola hadiah dan tarif di tab Poin &amp; hadiah.
      </p>

      <Input
        className="mt-4 h-11 rounded-full"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Cari nama atau username member…"
        aria-label="Cari member"
      />
      {members.length === 500 && (
        <p className="mt-2 text-xs text-muted-foreground">
          500 hasil terbaru. Cari username untuk menemukan akun lama.
        </p>
      )}
      <div className="mt-5 overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Member</TableHead>
              <TableHead>Kode</TableHead>
              <TableHead>Diskon pembeli</TableHead>

              <TableHead>Pesanan</TableHead>
              <TableHead>Saldo</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {members.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-10 text-muted-foreground">
                  {loading ? "Memuat member…" : "Belum ada member."}
                </TableCell>
              </TableRow>
            )}
            {members.map((m) => {
              const min = Number(m.coupon && m.coupon.min_purchase) || 0;
              return (
                <TableRow key={m.id} data-testid={`member-row-${m.id}`}>
                  <TableCell>
                    <div className="font-medium">{m.name}</div>
                    <div className="text-xs text-muted-foreground">ID: {m.member_id}</div>
                  </TableCell>
                  <TableCell>
                    <code className="font-mono font-semibold">{m.referral_code}</code>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm">
                    {m.coupon.discount_percent ? describeCoupon(m.coupon) : "—"}
                    {min > 0 ? (
                      <div className="text-xs text-muted-foreground">min. belanja {formatRupiah(min)}</div>
                    ) : null}
                  </TableCell>

                  <TableCell className="whitespace-nowrap text-sm">
                    {m.stats.orders_in_progress} proses · {m.stats.orders_completed} selesai
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <div className="font-medium" data-testid={`member-balance-${m.id}`}>
                      {pointsText(m.stats.balance)}
                    </div>
                    {m.stats.legacy_rupiah !== 0 && (
                      <div className="text-xs text-gold-ink">
                        Saldo lama {formatRupiah(m.stats.legacy_rupiah)}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        m.active === false
                          ? "bg-muted text-muted-foreground"
                          : "bg-success-soft text-success-ink"
                      }`}
                    >
                      {m.active === false ? "Nonaktif" : "Aktif"}
                    </span>
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <Button
                      data-testid={`balance-member-${m.id}`}
                      size="sm"
                      variant="ghost"
                      title="Riwayat, koreksi dan konversi"
                      onClick={() => onBalance(m)}
                    >
                      <Wallet className="h-4 w-4 mr-1" /> Poin
                    </Button>
                    <Button
                      data-testid={`edit-member-${m.id}`}
                      size="sm"
                      variant="ghost"
                      title="Edit"
                      onClick={() => onEdit(m)}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      data-testid={`toggle-member-${m.id}`}
                      size="sm"
                      variant="ghost"
                      onClick={() => onToggle(m)}
                    >
                      {m.active === false ? "Aktifkan" : "Nonaktifkan"}
                    </Button>
                    <Button
                      data-testid={`delete-member-${m.id}`}
                      size="sm"
                      variant="ghost"
                      title="Hapus"
                      onClick={() => onDelete(m)}
                    >
                      <Trash2 className="h-4 w-4 text-brand-ink" />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

// ===== Formulir tambah / edit =====
export function MemberForm({ initial, onDone }) {
  const isEdit = !!initial;
  const coupon = (initial && initial.coupon) || {};
  const [form, setForm] = useState({
    member_id: initial ? initial.member_id : "",
    name: initial ? initial.name : "",
    password: "",
    referral_code: initial ? initial.referral_code : "",
    discount_percent: coupon.discount_percent ?? "",
    max_discount: coupon.max_discount > 0 ? coupon.max_discount : "",
    min_purchase: coupon.min_purchase > 0 ? coupon.min_purchase : "",
  });
  const [saving, setSaving] = useState(false);
  const change = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const body = buildMemberPayload(form, isEdit);
      if (isEdit) {
        await api.put(`/admin/members/${initial.id}`, body);
        toast.success("Member diperbarui");
      } else {
        await api.post("/admin/members", body);
        toast.success("Member ditambahkan");
      }
      onDone();
    } catch (err) {
      toast.error(errText(err, "Gagal menyimpan member"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Username member</Label>
          <Input
            data-testid="form-member-id"
            value={form.member_id}
            onChange={(e) => change("member_id", e.target.value)}
            placeholder="contoh: budi"
            disabled={isEdit}
            autoCapitalize="none"
            required
            className="mt-1"
          />
        </div>
        <div>
          <Label>Nama</Label>
          <Input
            data-testid="form-member-name"
            value={form.name}
            onChange={(e) => change("name", e.target.value)}
            required
            className="mt-1"
          />
        </div>
        <div>
          <Label>{isEdit ? "Reset Password (opsional)" : "Password"}</Label>
          <Input
            data-testid="form-member-password"
            type="password"
            value={form.password}
            onChange={(e) => change("password", e.target.value)}
            placeholder="minimal 8 karakter"
            autoComplete="off"
            required={!isEdit}
            className="mt-1"
          />
        </div>
        <div>
          <Label>Kode kupon (opsional)</Label>
          <Input
            data-testid="form-member-code"
            value={form.referral_code}
            onChange={(e) => change("referral_code", e.target.value.toUpperCase())}
            placeholder="Otomatis"
            disabled={isEdit}
            className="mt-1"
          />
        </div>
        {isEdit ? (
          <p className="col-span-2 -mt-1 text-[11px] text-muted-foreground">
            Username dan kode kupon tidak bisa diubah. Mengisi reset password akan mengeluarkan member dari
            sesi login yang sedang aktif.
          </p>
        ) : null}
      </div>

      <div>
        <div className="text-xs uppercase tracking-widest text-muted-foreground">
          Diskon opsional untuk pembeli
        </div>
        <div className="mt-2 grid grid-cols-3 gap-3">
          <div>
            <Label>Persen (%)</Label>
            <Input
              data-testid="form-member-discount"
              type="number"
              min={coupon.discount_percent ? 0.01 : 0}
              max="100"
              step="any"
              value={form.discount_percent}
              onChange={(e) => change("discount_percent", e.target.value)}
              placeholder="0"
              className="mt-1"
            />
          </div>
          <div>
            <Label>Maks. potongan (Rp)</Label>
            <Input
              data-testid="form-member-maxdiscount"
              type="number"
              min="0"
              value={form.max_discount}
              onChange={(e) => change("max_discount", e.target.value)}
              className="mt-1"
            />
          </div>
          <div>
            <Label>Min. belanja (Rp)</Label>
            <Input
              data-testid="form-member-minpurchase"
              type="number"
              min="0"
              value={form.min_purchase}
              onChange={(e) => change("min_purchase", e.target.value)}
              className="mt-1"
            />
          </div>
        </div>
      </div>

      <DialogFooter>
        <Button
          data-testid="form-member-submit"
          type="submit"
          disabled={saving}
          className="rounded-full bg-brand hover:bg-brand-hover text-white"
        >
          {saving ? "Menyimpan…" : isEdit ? "Simpan Perubahan" : "Tambah Member"}
        </Button>
      </DialogFooter>
    </form>
  );
}

// Koreksi poin dan konversi saldo lama
function BalanceDialogBody({ memberPk, onChanged }) {
  const [detail, setDetail] = useState(null);
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState("adjustment");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [requestId, setRequestId] = useState(newId);
  const load = useCallback(
    () =>
      api
        .get("/admin/members/" + memberPk)
        .then((r) => setDetail(r.data))
        .catch((e) => toast.error(errorText(e))),
    [memberPk],
  );
  useEffect(() => {
    load();
  }, [load]);
  if (!detail) return <p>Memuat…</p>;
  const stats = detail.stats;
  const converting = kind === "conversion";
  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const message = converting
      ? "Tukar seluruh saldo lama " +
        formatRupiah(stats.legacy_rupiah) +
        " menjadi " +
        pointsText(amount) +
        "? Konversi hanya bisa dilakukan sekali."
      : "Catat perubahan " + pointsText(amount) + " untuk @" + detail.member_id + "?";
    if (!window.confirm(message)) return;
    setBusy(true);
    try {
      await api.post("/admin/members/" + memberPk + "/points", {
        request_id: requestId,
        kind,
        amount: Number(amount),
        note: note.trim(),
        expected_rupiah: converting ? stats.legacy_rupiah : null,
      });
      toast.success("Poin diperbarui");
      setAmount("");
      setNote("");
      setRequestId(newId());
      setKind("adjustment");
      await load();
      onChanged();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-4 text-sm">
      <div className="rounded-xl p-4 bg-accent">
        <p className="text-lg font-semibold">{pointsText(stats.balance)} tersedia</p>
        <p>
          {pointsText(stats.held)} ditahan · {pointsText(stats.spent)} sudah ditukar
        </p>
      </div>
      {stats.legacy_rupiah !== 0 && (
        <p className="rounded-xl p-3 bg-gold-soft text-gold-ink">
          Saldo lama yang belum dikonversi <strong>{formatRupiah(stats.legacy_rupiah)}</strong>. Cocokkan
          dengan catatan pembayaran sebelum mengonversi.
        </p>
      )}
      <form onSubmit={submit} className="space-y-3">
        <label className="block">
          Jenis perubahan
          <select
            className="mt-1 block w-full border rounded-lg h-11 bg-background px-3"
            value={kind}
            onChange={(e) => {
              setKind(e.target.value);
              setAmount("");
              setNote("");
            }}
          >
            <option value="adjustment">Koreksi poin</option>
            {stats.legacy_rupiah > 0 && <option value="conversion">Konversi seluruh saldo lama</option>}
          </select>
        </label>
        <label className="block">
          {converting
            ? "Poin pengganti seluruh saldo (sekali saja)"
            : "Jumlah poin (gunakan minus untuk mengurangi)"}
          <Input
            className="mt-1"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            type="number"
            min={converting ? 1 : -stats.balance}
            required
          />
        </label>
        <label className="block">
          Alasan yang terlihat oleh member
          <Input
            maxLength={250}
            className="mt-1"
            required
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <Button disabled={busy || !Number(amount) || !note.trim()}>
          {converting ? "Konversi saldo" : "Simpan koreksi"}
        </Button>
      </form>
      {!!detail.legacy_ledger?.length && (
        <details>
          <summary className="text-brand-ink font-semibold cursor-pointer">
            Arsip pencairan dan koreksi rupiah
          </summary>
          {detail.legacy_ledger.map((e, i) => (
            <div className="py-2 border-t break-words" key={i}>
              {e.created_at ? dateText(e.created_at) : ""} · {e.kind === "payout" ? "Pencairan" : "Koreksi"}{" "}
              · {formatRupiah(e.amount)}
              <br />
              {e.note}
            </div>
          ))}
        </details>
      )}
      <h3 className="font-bold">Catatan poin</h3>
      {detail.ledger.map((e) => (
        <p className="text-sm break-words border-t pt-2" key={e.request_id}>
          {dateText(e.created_at)} · {e.actor}
          <br />
          {e.kind === "conversion" ? "Konversi " + formatRupiah(e.previous_rupiah) + " · " : ""}
          <strong>{pointsText(e.amount)}</strong> · {e.note}
        </p>
      ))}
      {detail.orders.map((o, i) => (
        <div key={i} className="text-sm border-t pt-2">
          {dateText(o.date)} · {o.channel === "offline" ? "Toko" : "Online"} · {o.status}
          <br />
          {formatRupiah(o.total)} · +{pointsText(o.points)}
        </div>
      ))}
    </div>
  );
}

// ===== Tab Member =====
export default function MembersManager() {
  const [members, setMembers] = useState([]);
  const [query, setQuery] = useState("");
  const seq = useRef(0);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [balanceOf, setBalanceOf] = useState(null);

  const load = useCallback(() => {
    const call = ++seq.current;
    api
      .get("/admin/members", { params: { q: query.trim() } })
      .then((r) => {
        if (call === seq.current) setMembers(r.data || []);
      })
      .catch(() => toast.error("Gagal memuat member"))
      .finally(() => setLoading(false));
  }, [query]);

  useEffect(() => {
    const timer = setTimeout(load, query ? 300 : 0);
    return () => clearTimeout(timer);
  }, [load, query]);

  const toggle = async (m) => {
    const next = m.active === false;
    try {
      await api.put(`/admin/members/${m.id}`, { active: next });
      toast.success(next ? "Member diaktifkan" : "Member dinonaktifkan");
      load();
    } catch (err) {
      toast.error(errText(err, "Gagal mengubah status member"));
    }
  };

  const remove = async (m) => {
    if (!window.confirm(`Hapus member ${m.name}?`)) return;
    try {
      await api.delete(`/admin/members/${m.id}`);
      toast.success("Member dihapus");
      load();
    } catch (err) {
      toast.error(errText(err, "Gagal menghapus member"));
    }
  };

  return (
    <>
      <MembersView
        members={members}
        query={query}
        setQuery={setQuery}
        loading={loading}
        onAdd={() => {
          setEditing(null);
          setFormOpen(true);
        }}
        onEdit={(m) => {
          setEditing(m);
          setFormOpen(true);
        }}
        onBalance={(m) => setBalanceOf(m)}
        onToggle={toggle}
        onDelete={remove}
      />

      <Dialog
        open={formOpen}
        onOpenChange={(o) => {
          setFormOpen(o);
          if (!o) setEditing(null);
        }}
      >
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Member" : "Tambah Member"}</DialogTitle>
            <DialogDescription>
              Cukup isi username, nama, dan password. Isi diskon hanya jika ingin menyediakan kupon.
            </DialogDescription>
          </DialogHeader>
          <MemberForm
            key={editing ? editing.id : "baru"}
            initial={editing}
            onDone={() => {
              setFormOpen(false);
              setEditing(null);
              load();
            }}
          />
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!balanceOf}
        onOpenChange={(o) => {
          if (!o) setBalanceOf(null);
        }}
      >
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Saldo {balanceOf ? balanceOf.name : ""}</DialogTitle>
            <DialogDescription>Riwayat belanja, koreksi poin, dan konversi saldo lama.</DialogDescription>
          </DialogHeader>
          {balanceOf ? (
            <BalanceDialogBody key={balanceOf.id} memberPk={balanceOf.id} onChanged={load} />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
