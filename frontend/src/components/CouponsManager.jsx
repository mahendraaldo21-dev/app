import React, { useCallback, useEffect, useState } from "react";
import { api, formatRupiah } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Plus, Pencil, Trash2, BadgePercent } from "lucide-react";
import { toast } from "sonner";

// Tanggal hari ini di WIB (UTC+7), format YYYY-MM-DD, sama dengan yang dipakai backend
export function todayWIB() {
  return new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
}

// "Aktif" | "Nonaktif" | "Kedaluwarsa" | "Kuota habis"
export function couponStatus(c, today) {
  if (c.active === false) return "Nonaktif";
  if (c.expires_at && today > c.expires_at) return "Kedaluwarsa";
  const limit = Number(c.usage_limit) || 0;
  if (limit > 0 && (Number(c.used_count) || 0) >= limit) return "Kuota habis";
  return "Aktif";
}

export function buildCouponPayload(form) {
  return {
    code: form.code.trim().toUpperCase(),
    discount_percent: parseFloat(form.discount_percent) || 0,
    max_discount: parseFloat(form.max_discount) || 0,
    min_purchase: parseFloat(form.min_purchase) || 0,
    expires_at: form.expires_at || "",
    usage_limit: parseInt(form.usage_limit, 10) || 0,
    reset_daily: Boolean(form.reset_daily),
  };
}

function formatDay(s) {
  if (!s) return "";
  const [y, m, d] = s.split("-").map(Number);
  if (!y || !m || !d) return s;
  return new Date(y, m - 1, d).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function errText(err, fallback) {
  const d = err && err.response && err.response.data ? err.response.data.detail : null;
  return typeof d === "string" ? d : fallback;
}

const STATUS_STYLE = {
  "Aktif": "bg-success-soft text-success-ink",
  "Nonaktif": "bg-muted text-muted-foreground",
  "Kedaluwarsa": "bg-danger-soft text-danger-ink",
  "Kuota habis": "bg-gold-soft text-gold-ink",
};

// ===== Daftar kupon (tampilan saja) =====
export function CouponsView({ coupons, loading, today, onAdd, onEdit, onToggle, onDelete }) {
  return (
    <div className="bg-card rounded-3xl border border-border soft-shadow p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BadgePercent className="h-5 w-5 text-brand-ink" />
          <h2 className="font-heading text-xl font-semibold">Kupon Diskon</h2>
        </div>
        <Button
          data-testid="add-coupon-btn"
          onClick={onAdd}
          className="rounded-full bg-brand hover:bg-brand-hover text-white"
        >
          <Plus className="h-4 w-4 mr-1" /> Tambah Kupon
        </Button>
      </div>
      <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
        Satu kupon toko atau kode affiliate per pesanan. Minimal belanja dan potongan hanya dihitung dari produk yang boleh didiskon. Kuota dihitung dari
        pesanan yang mencantumkan kode kupon di tab <strong>Pesanan</strong> (pesanan yang
        dibatalkan tidak dihitung).
      </p>

      <div className="mt-5 overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kode</TableHead>
              <TableHead>Diskon</TableHead>
              <TableHead>Syarat</TableHead>
              <TableHead>Berlaku sampai</TableHead>
              <TableHead>Terpakai</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {coupons.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-10 text-muted-foreground">
                  {loading ? "Memuat kupon…" : "Belum ada kupon."}
                </TableCell>
              </TableRow>
            )}
            {coupons.map((c) => {
              const status = couponStatus(c, today);
              const cap = Number(c.max_discount) || 0;
              const min = Number(c.min_purchase) || 0;
              const limit = Number(c.usage_limit) || 0;
              return (
                <TableRow key={c.id} data-testid={`coupon-row-${c.id}`}>
                  <TableCell>
                    <code className="font-mono font-semibold">{c.code}</code>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <div className="font-medium">{c.discount_percent}%</div>
                    <div className="text-xs text-muted-foreground">
                      {cap > 0 ? `maks. ${formatRupiah(cap)}` : "tanpa batas maksimal"}
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm">
                    {min > 0 ? `Min. belanja ${formatRupiah(min)}` : "Tanpa minimal"}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm">
                    {c.expires_at ? formatDay(c.expires_at) : "Tanpa batas waktu"}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm">
                    <div>{Number(c.used_count) || 0} / {limit > 0 ? limit : "∞"}</div>
                    {c.reset_daily ? (
                      <div className="text-[11px] font-medium text-brand-ink">
                        Reset harian (00:00 WIB)
                      </div>
                    ) : limit > 0 ? (
                      <div className="text-[11px] text-muted-foreground">Total keseluruhan</div>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <span
                      data-testid={`coupon-status-${c.id}`}
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[status]}`}
                    >
                      {status}
                    </span>
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <Button
                      data-testid={`toggle-coupon-${c.id}`}
                      size="sm"
                      variant="ghost"
                      onClick={() => onToggle(c)}
                    >
                      {c.active === false ? "Aktifkan" : "Nonaktifkan"}
                    </Button>
                    <Button
                      data-testid={`edit-coupon-${c.id}`}
                      size="sm"
                      variant="ghost"
                      title="Edit"
                      onClick={() => onEdit(c)}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      data-testid={`delete-coupon-${c.id}`}
                      size="sm"
                      variant="ghost"
                      title="Hapus"
                      onClick={() => onDelete(c)}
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
export function CouponForm({ initial, onDone }) {
  const [form, setForm] = useState({
    code: initial?.code || "",
    discount_percent: initial?.discount_percent ?? "",
    max_discount: initial?.max_discount > 0 ? initial.max_discount : "",
    min_purchase: initial?.min_purchase > 0 ? initial.min_purchase : "",
    expires_at: initial?.expires_at || "",
    usage_limit: initial?.usage_limit > 0 ? initial.usage_limit : "",
    reset_daily: Boolean(initial?.reset_daily),
  });
  const [saving, setSaving] = useState(false);
  const change = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    const body = buildCouponPayload(form);
    try {
      if (initial?.id) {
        delete body.code; // kode kupon tidak bisa diubah
        await api.put(`/coupons/${initial.id}`, body);
        toast.success("Kupon diperbarui");
      } else {
        await api.post("/coupons", body);
        toast.success("Kupon ditambahkan");
      }
      onDone();
    } catch (err) {
      toast.error(errText(err, "Gagal menyimpan kupon"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <Label>Kode Kupon</Label>
          <Input
            data-testid="form-coupon-code"
            placeholder="contoh: HEMAT10"
            value={form.code}
            onChange={(e) => change("code", e.target.value.toUpperCase())}
            disabled={!!initial}
            required
            className="mt-1"
          />
          {initial ? (
            <p className="mt-1 text-[11px] text-muted-foreground">
              Kode tidak bisa diubah. Buat kupon baru kalau ingin kode lain.
            </p>
          ) : null}
        </div>
        <div>
          <Label>Persen Diskon (%)</Label>
          <Input
            data-testid="form-coupon-percent"
            type="number"
            min="1"
            max="100"
            step="any"
            placeholder="10"
            value={form.discount_percent}
            onChange={(e) => change("discount_percent", e.target.value)}
            required
            className="mt-1"
          />
        </div>
        <div>
          <Label>Maksimal Potongan (Rp)</Label>
          <Input
            data-testid="form-coupon-max"
            type="number"
            min="0"
            placeholder="contoh: 20000"
            value={form.max_discount}
            onChange={(e) => change("max_discount", e.target.value)}
            className="mt-1"
          />
        </div>
        <div>
          <Label>Minimal Belanja (Rp)</Label>
          <Input
            data-testid="form-coupon-min"
            type="number"
            min="0"
            placeholder="contoh: 50000"
            value={form.min_purchase}
            onChange={(e) => change("min_purchase", e.target.value)}
            className="mt-1"
          />
        </div>
        <div>
          <Label>Kuota Pemakaian</Label>
          <Input
            data-testid="form-coupon-limit"
            type="number"
            min="0"
            placeholder="contoh: 1 atau 50"
            value={form.usage_limit}
            onChange={(e) => change("usage_limit", e.target.value)}
            className="mt-1"
          />
        </div>
        <div className="col-span-2">
          <label
            htmlFor="form-coupon-reset-daily"
            className="flex items-start gap-3 rounded-xl border border-border bg-background p-3 cursor-pointer hover:border-ring/40 transition-colors"
          >
            <input
              id="form-coupon-reset-daily"
              data-testid="form-coupon-reset-daily"
              type="checkbox"
              checked={Boolean(form.reset_daily)}
              onChange={(e) => change("reset_daily", e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-border text-brand-ink focus:ring-ring"
            />
            <div className="min-w-0">
              <div className="text-sm font-medium text-foreground">
                Reset kuota setiap hari (00:00 WIB)
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Jika dicentang, kuota dihitung per hari dan otomatis reset tiap jam 00:00 WIB
                (isi Kuota Pemakaian = 1 untuk kupon 1x pakai per hari, siapa cepat dia dapat).
                Jika tidak dicentang, kuota berlaku total keseluruhan.
              </p>
            </div>
          </label>
        </div>
        <div className="col-span-2">
          <Label>Berlaku Sampai</Label>
          <Input
            data-testid="form-coupon-expires"
            type="date"
            value={form.expires_at}
            onChange={(e) => change("expires_at", e.target.value)}
            className="mt-1"
          />
          <p className="mt-1 text-[11px] text-muted-foreground">
            Kupon masih berlaku sampai akhir tanggal ini. Kosongkan kolom yang tidak dipakai
            (maksimal potongan, minimal belanja, kuota, tanggal) agar tanpa batas.
          </p>
        </div>
      </div>
      <DialogFooter>
        <Button
          data-testid="form-coupon-submit"
          type="submit"
          disabled={saving}
          className="rounded-full bg-brand hover:bg-brand-hover text-white"
        >
          {saving ? "Menyimpan…" : initial ? "Simpan Perubahan" : "Tambah Kupon"}
        </Button>
      </DialogFooter>
    </form>
  );
}

// ===== Tab Kupon =====
export default function CouponsManager() {
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const load = useCallback(() => {
    api
      .get("/coupons")
      .then((r) => setCoupons(r.data || []))
      .catch(() => toast.error("Gagal memuat kupon"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = async (c) => {
    const next = c.active === false;
    try {
      await api.put(`/coupons/${c.id}`, { active: next });
      toast.success(next ? "Kupon diaktifkan" : "Kupon dinonaktifkan");
      load();
    } catch (err) {
      toast.error(errText(err, "Gagal mengubah status kupon"));
    }
  };

  const remove = async (c) => {
    if (!window.confirm(`Hapus kupon ${c.code}?`)) return;
    try {
      await api.delete(`/coupons/${c.id}`);
      toast.success("Kupon dihapus");
      load();
    } catch (err) {
      toast.error(errText(err, "Gagal menghapus kupon"));
    }
  };

  return (
    <>
      <CouponsView
        coupons={coupons}
        loading={loading}
        today={todayWIB()}
        onAdd={() => { setEditing(null); setFormOpen(true); }}
        onEdit={(c) => { setEditing(c); setFormOpen(true); }}
        onToggle={toggle}
        onDelete={remove}
      />

      <Dialog open={formOpen} onOpenChange={(o) => { setFormOpen(o); if (!o) setEditing(null); }}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Kupon" : "Tambah Kupon"}</DialogTitle>
            <DialogDescription>
              Contoh: diskon 10%, maksimal potongan Rp 20.000, minimal belanja Rp 50.000.
            </DialogDescription>
          </DialogHeader>
          <CouponForm
            key={editing ? editing.id : "baru"}
            initial={editing}
            onDone={() => { setFormOpen(false); setEditing(null); load(); }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
