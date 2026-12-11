import React, { useCallback, useEffect, useState } from "react";
import { api, formatRupiah } from "@/lib/api";
import { describeCoupon } from "@/lib/discount";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Plus, Pencil, Trash2, Wallet, Users } from "lucide-react";
import { toast } from "sonner";

function errText(err, fallback) {
  const d = err && err.response && err.response.data ? err.response.data.detail : null;
  return typeof d === "string" ? d : fallback;
}

function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

export function commissionText(m) {
  const base =
    m.commission_type === "fixed"
      ? `${formatRupiah(m.commission_value)} / pesanan`
      : `${m.commission_value}% dari total`;
  const cap = Number(m.commission_cap) || 0;
  return cap > 0 ? `${base}, maks. ${formatRupiah(cap)}` : base;
}

export function buildMemberPayload(form, isEdit) {
  const base = {
    name: form.name.trim(),
    discount_percent: parseFloat(form.discount_percent) || 0,
    max_discount: parseFloat(form.max_discount) || 0,
    min_purchase: parseFloat(form.min_purchase) || 0,
    commission_type: form.commission_type === "fixed" ? "fixed" : "percent",
    commission_value: parseFloat(form.commission_value) || 0,
    commission_cap: parseFloat(form.commission_cap) || 0,
    min_payout: parseFloat(form.min_payout) || 0,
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
export function MembersView({ members, loading, onAdd, onEdit, onBalance, onToggle, onDelete }) {
  return (
    <div className="bg-card rounded-3xl border border-border soft-shadow p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-brand-ink" />
          <h2 className="font-heading text-xl font-semibold">Member dan Afiliasi</h2>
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
        Tiap member punya <strong>kode afiliasi</strong> yang bekerja sebagai kupon untuk pembeli.
        Saat pesanan berstatus <strong>Selesai</strong> dan kode itu dicantumkan di tab{" "}
        <strong>Pesanan</strong>, komisi member dihitung otomatis. Catat uang yang sudah dikirim
        lewat tombol <strong>Saldo</strong>.
      </p>

      <div className="mt-5 overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Member</TableHead>
              <TableHead>Kode</TableHead>
              <TableHead>Diskon pembeli</TableHead>
              <TableHead>Komisi</TableHead>
              <TableHead>Pesanan</TableHead>
              <TableHead>Saldo</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {members.length === 0 && (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-10 text-muted-foreground">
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
                    {describeCoupon(m.coupon)}
                    {min > 0 ? (
                      <div className="text-xs text-muted-foreground">min. belanja {formatRupiah(min)}</div>
                    ) : null}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm">{commissionText(m)}</TableCell>
                  <TableCell className="whitespace-nowrap text-sm">
                    {m.stats.orders_in_progress} proses · {m.stats.orders_completed} selesai
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <div className="font-medium" data-testid={`member-balance-${m.id}`}>
                      {formatRupiah(m.stats.balance)}
                    </div>
                    {m.stats.can_withdraw ? (
                      <div className="text-xs text-success-ink">bisa dicairkan</div>
                    ) : null}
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
                      title="Saldo dan pencairan"
                      onClick={() => onBalance(m)}
                    >
                      <Wallet className="h-4 w-4 mr-1" /> Saldo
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
    commission_type: initial ? initial.commission_type || "percent" : "percent",
    commission_value: initial ? initial.commission_value ?? 5 : 5,
    commission_cap: initial && initial.commission_cap > 0 ? initial.commission_cap : "",
    min_payout: initial ? initial.min_payout ?? 50000 : 50000,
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
          <Label>ID Member (untuk login)</Label>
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
            type="text"
            value={form.password}
            onChange={(e) => change("password", e.target.value)}
            placeholder="minimal 8 karakter"
            autoComplete="off"
            required={!isEdit}
            className="mt-1"
          />
        </div>
        <div>
          <Label>Kode Afiliasi</Label>
          <Input
            data-testid="form-member-code"
            value={form.referral_code}
            onChange={(e) => change("referral_code", e.target.value.toUpperCase())}
            placeholder="contoh: BUDI10"
            disabled={isEdit}
            required
            className="mt-1"
          />
        </div>
        {isEdit ? (
          <p className="col-span-2 -mt-1 text-[11px] text-muted-foreground">
            ID dan kode afiliasi tidak bisa diubah. Mengisi reset password akan mengeluarkan member
            dari sesi login yang sedang aktif.
          </p>
        ) : null}
      </div>

      <div>
        <div className="text-xs uppercase tracking-widest text-muted-foreground">Diskon untuk pembeli</div>
        <div className="mt-2 grid grid-cols-3 gap-3">
          <div>
            <Label>Persen (%)</Label>
            <Input
              data-testid="form-member-discount"
              type="number"
              min="1"
              max="100"
              step="any"
              value={form.discount_percent}
              onChange={(e) => change("discount_percent", e.target.value)}
              placeholder="5"
              required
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

      <div>
        <div className="text-xs uppercase tracking-widest text-muted-foreground">Komisi untuk member</div>
        <div className="mt-2 grid grid-cols-2 gap-3">
          <div>
            <Label>Jenis komisi</Label>
            <Select value={form.commission_type} onValueChange={(v) => change("commission_type", v)}>
              <SelectTrigger data-testid="form-member-ctype" className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="percent">Persen dari total pesanan</SelectItem>
                <SelectItem value="fixed">Nominal tetap per pesanan</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>{form.commission_type === "fixed" ? "Nominal (Rp)" : "Persen (%)"}</Label>
            <Input
              data-testid="form-member-cvalue"
              type="number"
              min="0"
              step="any"
              value={form.commission_value}
              onChange={(e) => change("commission_value", e.target.value)}
              required
              className="mt-1"
            />
          </div>
          <div>
            <Label>Maks. komisi per pesanan (Rp)</Label>
            <Input
              data-testid="form-member-ccap"
              type="number"
              min="0"
              value={form.commission_cap}
              onChange={(e) => change("commission_cap", e.target.value)}
              placeholder="kosong = tanpa batas"
              className="mt-1"
            />
          </div>
          <div>
            <Label>Minimal pencairan (Rp)</Label>
            <Input
              data-testid="form-member-minpayout"
              type="number"
              min="0"
              value={form.min_payout}
              onChange={(e) => change("min_payout", e.target.value)}
              className="mt-1"
            />
          </div>
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">
          Komisi dihitung dari kolom <strong>Total</strong> pesanan (isi dengan jumlah yang dibayar
          pembeli setelah diskon) dan hanya untuk pesanan berstatus Selesai. Mengubah aturan tidak
          mengubah komisi pesanan yang sudah selesai.
        </p>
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

// ===== Saldo, pencairan, dan penyesuaian (tampilan saja) =====
export function BalancePanel({ detail, form, setForm, onSubmit, onDeleteEntry, saving }) {
  const s = detail.stats;
  return (
    <div data-testid="balance-panel">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-background p-3">
          <div className="text-xs text-muted-foreground">Saldo</div>
          <div data-testid="panel-balance" className="font-heading text-lg font-bold">{formatRupiah(s.balance)}</div>
        </div>
        <div className="rounded-2xl border border-border bg-background p-3">
          <div className="text-xs text-muted-foreground">Dalam proses (perkiraan)</div>
          <div className="font-heading text-lg font-bold">{formatRupiah(s.commission_pending)}</div>
        </div>
        <div className="rounded-2xl border border-border bg-background p-3">
          <div className="text-xs text-muted-foreground">Total komisi</div>
          <div className="font-heading text-lg font-bold">{formatRupiah(s.commission_earned)}</div>
        </div>
        <div className="rounded-2xl border border-border bg-background p-3">
          <div className="text-xs text-muted-foreground">Sudah dibayar</div>
          <div className="font-heading text-lg font-bold">{formatRupiah(s.paid)}</div>
        </div>
        <div className="rounded-2xl border border-border bg-background p-3">
          <div className="text-xs text-muted-foreground">Penyesuaian</div>
          <div className="font-heading text-lg font-bold">{formatRupiah(s.adjustments)}</div>
        </div>
        <div className="rounded-2xl border border-border bg-background p-3">
          <div className="text-xs text-muted-foreground">Minimal pencairan</div>
          <div className="font-heading text-lg font-bold">{formatRupiah(s.min_payout)}</div>
        </div>
      </div>

      <form onSubmit={onSubmit} className="mt-5 rounded-2xl border border-border p-4">
        <div className="text-xs uppercase tracking-widest text-muted-foreground">Catat transaksi</div>
        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr]">
          <div>
            <Label>Jenis</Label>
            <Select value={form.kind} onValueChange={(v) => setForm({ ...form, kind: v })}>
              <SelectTrigger data-testid="ledger-kind" className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="payout">Pencairan (uang sudah dikirim)</SelectItem>
                <SelectItem value="adjustment">Penyesuaian saldo</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Jumlah (Rp)</Label>
            <Input
              data-testid="ledger-amount"
              type="number"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              required
              className="mt-1"
            />
          </div>
          <div className="sm:col-span-2">
            <Label>Catatan{form.kind === "adjustment" ? " (wajib)" : " (opsional)"}</Label>
            <Input
              data-testid="ledger-note"
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              placeholder={form.kind === "payout" ? "contoh: Transfer BCA 28 Nov" : "contoh: Bonus kampanye"}
              className="mt-1"
            />
          </div>
        </div>
        {form.kind === "adjustment" ? (
          <p className="mt-2 text-[11px] text-muted-foreground">
            Angka positif menambah saldo, angka negatif (contoh -20000) mengurangi saldo.
          </p>
        ) : (
          <p className="mt-2 text-[11px] text-muted-foreground">
            Pencairan tidak bisa melebihi saldo. Catat setelah uangnya benar-benar dikirim.
          </p>
        )}
        <Button
          data-testid="ledger-submit"
          type="submit"
          disabled={saving}
          className="mt-3 rounded-full bg-brand hover:bg-brand-hover text-white"
        >
          {saving ? "Menyimpan…" : "Simpan"}
        </Button>
      </form>

      <div className="mt-5">
        <div className="text-xs uppercase tracking-widest text-muted-foreground">Riwayat</div>
        {detail.ledger.length === 0 ? (
          <p data-testid="ledger-empty" className="mt-2 text-sm text-muted-foreground">Belum ada catatan.</p>
        ) : (
          <ul data-testid="ledger-list" className="mt-2 divide-y divide-border text-sm">
            {detail.ledger.map((e) => (
              <li key={e.id} className="flex items-start justify-between gap-3 py-2.5">
                <div>
                  <div className="font-medium">
                    {e.kind === "payout" ? "Pencairan" : "Penyesuaian"}
                    <span className="ml-2 font-normal">
                      {e.kind === "payout" ? "-" : e.amount >= 0 ? "+" : ""}
                      {formatRupiah(e.amount)}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {formatDate(e.created_at)}
                    {e.note ? ` · ${e.note}` : ""}
                  </div>
                </div>
                <Button
                  data-testid={`ledger-delete-${e.id}`}
                  type="button"
                  size="sm"
                  variant="ghost"
                  title="Hapus catatan"
                  onClick={() => onDeleteEntry(e)}
                >
                  <Trash2 className="h-4 w-4 text-brand-ink" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function BalanceDialogBody({ memberPk, onChanged }) {
  const [detail, setDetail] = useState(null);
  const [form, setForm] = useState({ kind: "payout", amount: "", note: "" });
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    api
      .get(`/admin/members/${memberPk}`)
      .then((r) => setDetail(r.data))
      .catch((err) => toast.error(errText(err, "Gagal memuat saldo")));
  }, [memberPk]);

  useEffect(() => {
    load();
  }, [load]);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post(`/admin/members/${memberPk}/ledger`, {
        kind: form.kind,
        amount: parseFloat(form.amount) || 0,
        note: form.note.trim(),
      });
      toast.success(form.kind === "payout" ? "Pencairan dicatat" : "Penyesuaian dicatat");
      setForm({ kind: form.kind, amount: "", note: "" });
      load();
      onChanged();
    } catch (err) {
      toast.error(errText(err, "Gagal menyimpan catatan"));
    } finally {
      setSaving(false);
    }
  };

  const deleteEntry = async (entry) => {
    if (!window.confirm("Hapus catatan ini? Saldo akan dihitung ulang.")) return;
    try {
      await api.delete(`/admin/members/${memberPk}/ledger/${entry.id}`);
      toast.success("Catatan dihapus");
      load();
      onChanged();
    } catch (err) {
      toast.error(errText(err, "Gagal menghapus catatan"));
    }
  };

  if (!detail) return <p className="py-6 text-center text-sm text-muted-foreground">Memuat…</p>;
  return (
    <BalancePanel
      detail={detail}
      form={form}
      setForm={setForm}
      onSubmit={submit}
      onDeleteEntry={deleteEntry}
      saving={saving}
    />
  );
}

// ===== Tab Member =====
export default function MembersManager() {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [balanceOf, setBalanceOf] = useState(null);

  const load = useCallback(() => {
    api
      .get("/admin/members")
      .then((r) => setMembers(r.data || []))
      .catch(() => toast.error("Gagal memuat member"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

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
        loading={loading}
        onAdd={() => { setEditing(null); setFormOpen(true); }}
        onEdit={(m) => { setEditing(m); setFormOpen(true); }}
        onBalance={(m) => setBalanceOf(m)}
        onToggle={toggle}
        onDelete={remove}
      />

      <Dialog open={formOpen} onOpenChange={(o) => { setFormOpen(o); if (!o) setEditing(null); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Member" : "Tambah Member"}</DialogTitle>
            <DialogDescription>
              Kode afiliasi otomatis menjadi kupon diskon untuk pembeli.
            </DialogDescription>
          </DialogHeader>
          <MemberForm
            key={editing ? editing.id : "baru"}
            initial={editing}
            onDone={() => { setFormOpen(false); setEditing(null); load(); }}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={!!balanceOf} onOpenChange={(o) => { if (!o) setBalanceOf(null); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Saldo {balanceOf ? balanceOf.name : ""}</DialogTitle>
            <DialogDescription>
              Saldo = komisi pesanan selesai + penyesuaian - pencairan.
            </DialogDescription>
          </DialogHeader>
          {balanceOf ? (
            <BalanceDialogBody key={balanceOf.id} memberPk={balanceOf.id} onChanged={load} />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
