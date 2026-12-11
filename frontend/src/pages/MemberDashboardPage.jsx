import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { memberApi } from "@/lib/memberApi";
import { formatRupiah, STORE_INFO } from "@/lib/api";
import { describeCoupon } from "@/lib/discount";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Copy, LogOut, MessageCircle, KeyRound } from "lucide-react";
import { toast } from "sonner";

function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

export function ruleText(rule) {
  if (!rule) return "";
  const base =
    rule.type === "fixed"
      ? `${formatRupiah(rule.value)} per pesanan`
      : `${rule.value}% dari total pesanan`;
  const cap = Number(rule.cap) || 0;
  return cap > 0 ? `${base}, maksimal ${formatRupiah(cap)} per pesanan` : base;
}

export function buildShareMessage(data, origin) {
  const code = data.member.referral_code;
  let text = `Belanja alat rumah tangga di ${STORE_INFO.name}! Pakai kode ${code} di keranjang untuk diskon ${describeCoupon(data.coupon)}`;
  const min = Number(data.coupon.min_purchase) || 0;
  if (min > 0) text += ` (minimal belanja ${formatRupiah(min)})`;
  return `${text}.\n${origin}/shop`;
}

function StatCard({ label, value, hint }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 font-heading text-lg font-bold text-foreground">{value}</div>
      {hint ? <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div> : null}
    </div>
  );
}

// ===== Tampilan dashboard (tanpa pengambilan data) =====
export function MemberDashboardView({ data, origin, onLogout, onCopyCode, onCopyMessage }) {
  const { member, coupon, stats, orders, ledger } = data;
  const shareMessage = buildShareMessage(data, origin);
  const withdrawText = `Halo admin, saya member ${member.name} (ID ${member.member_id}) ingin mencairkan komisi sebesar ${formatRupiah(stats.balance)}.`;

  return (
    <div data-testid="member-dashboard" className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
      <div className="page-banner flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-widest text-muted-foreground">Member</div>
          <h1 className="mt-1 font-heading text-3xl font-semibold tracking-tight">
            Halo, {member.name}
          </h1>
        </div>
        <Button
          data-testid="member-logout-btn"
          variant="outline"
          onClick={onLogout}
          className="rounded-full"
        >
          <LogOut className="mr-2 h-4 w-4" /> Keluar
        </Button>
      </div>

      {/* Kode afiliasi */}
      <section className="mt-8 rounded-3xl border border-border bg-card soft-shadow p-6">
        <div className="text-xs uppercase tracking-widest text-muted-foreground">Kode afiliasimu</div>
        <div
          data-testid="member-referral-code"
          className="mt-2 font-mono text-3xl font-bold tracking-wider text-brand-ink select-all"
        >
          {member.referral_code}
        </div>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Pembeli yang memakai kode ini di keranjang mendapat diskon{" "}
          <strong>{describeCoupon(coupon)}</strong>
          {Number(coupon.min_purchase) > 0
            ? `, dengan minimal belanja ${formatRupiah(coupon.min_purchase)}`
            : ""}
          . Kamu mendapat komisi <strong>{ruleText(data.commission_rule)}</strong>, dihitung saat
          pesanan selesai.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            data-testid="copy-code-btn"
            variant="outline"
            onClick={() => onCopyCode(member.referral_code)}
            className="rounded-full"
          >
            <Copy className="mr-2 h-4 w-4" /> Salin kode
          </Button>
          <Button
            data-testid="copy-message-btn"
            variant="outline"
            onClick={() => onCopyMessage(shareMessage)}
            className="rounded-full"
          >
            <Copy className="mr-2 h-4 w-4" /> Salin pesan ajakan
          </Button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(shareMessage)}`}
            target="_blank"
            rel="noreferrer"
          >
            <Button
              data-testid="share-wa-btn"
              type="button"
              className="rounded-full bg-wa text-white"
            >
              <MessageCircle className="mr-2 h-4 w-4" /> Bagikan lewat WhatsApp
            </Button>
          </a>
        </div>
      </section>

      {/* Saldo */}
      <section className="mt-6 rounded-3xl border border-border bg-card soft-shadow p-6">
        <div className="text-xs uppercase tracking-widest text-muted-foreground">Saldo komisi</div>
        <div data-testid="member-balance" className="mt-1 font-heading text-4xl font-bold text-foreground">
          {formatRupiah(stats.balance)}
        </div>
        {stats.can_withdraw ? (
          <div className="mt-3 rounded-2xl bg-success-soft p-3 text-sm text-success-ink">
            <span data-testid="member-can-withdraw">Saldomu sudah bisa dicairkan.</span>{" "}
            <a
              href={`https://wa.me/${STORE_INFO.phone_wa}?text=${encodeURIComponent(withdrawText)}`}
              target="_blank"
              rel="noreferrer"
              className="font-semibold underline underline-offset-2"
            >
              Minta pencairan via WhatsApp
            </a>
          </div>
        ) : (
          <p data-testid="member-min-payout" className="mt-3 text-sm text-muted-foreground">
            Pencairan bisa diminta kalau saldo minimal {formatRupiah(stats.min_payout)}.
          </p>
        )}

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <StatCard
            label="Dalam proses"
            value={formatRupiah(stats.commission_pending)}
            hint={`${stats.orders_in_progress} pesanan, perkiraan`}
          />
          <StatCard
            label="Total komisi"
            value={formatRupiah(stats.commission_earned)}
            hint={`${stats.orders_completed} pesanan selesai`}
          />
          <StatCard label="Sudah dibayar" value={formatRupiah(stats.paid)} />
          {Number(stats.adjustments) !== 0 ? (
            <StatCard label="Penyesuaian" value={formatRupiah(stats.adjustments)} />
          ) : null}
        </div>
      </section>

      {/* Pesanan */}
      <section className="mt-6 rounded-3xl border border-border bg-card soft-shadow p-6">
        <h2 className="font-heading text-lg font-semibold">Pesanan yang memakai kodemu</h2>
        {orders.length === 0 ? (
          <p data-testid="member-orders-empty" className="mt-3 text-sm text-muted-foreground">
            Belum ada pesanan yang memakai kodemu. Bagikan kodenya ke teman atau keluarga.
          </p>
        ) : (
          <ul data-testid="member-orders" className="mt-3 divide-y divide-border text-sm">
            {orders.map((o, i) => (
              <li key={i} className="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <div className="font-medium text-foreground">{o.status}</div>
                  <div className="text-xs text-muted-foreground">{formatDate(o.date)}</div>
                </div>
                <div className="text-right">
                  <div className="font-medium text-foreground">
                    {o.status === "Dibatalkan" ? "-" : `${o.is_estimate ? "≈ " : ""}${formatRupiah(o.commission)}`}
                  </div>
                  {o.is_estimate ? (
                    <div className="text-xs text-muted-foreground">perkiraan, belum selesai</div>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-muted-foreground">
          Nama dan data pembeli tidak ditampilkan demi privasi mereka.
        </p>
      </section>

      {/* Riwayat saldo */}
      <section className="mt-6 rounded-3xl border border-border bg-card soft-shadow p-6">
        <h2 className="font-heading text-lg font-semibold">Riwayat pencairan dan penyesuaian</h2>
        {ledger.length === 0 ? (
          <p data-testid="member-ledger-empty" className="mt-3 text-sm text-muted-foreground">
            Belum ada pencairan.
          </p>
        ) : (
          <ul data-testid="member-ledger" className="mt-3 divide-y divide-border text-sm">
            {ledger.map((e, i) => (
              <li key={i} className="flex items-start justify-between gap-3 py-2.5">
                <div>
                  <div className="font-medium text-foreground">
                    {e.kind === "payout" ? "Pencairan" : "Penyesuaian"}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {formatDate(e.created_at)}
                    {e.note ? ` · ${e.note}` : ""}
                  </div>
                </div>
                <div className="font-medium text-foreground">
                  {e.kind === "payout" ? "-" : e.amount >= 0 ? "+" : ""}
                  {formatRupiah(e.amount)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

// ===== Ganti password =====
function PasswordForm() {
  const [form, setForm] = useState({ current: "", next: "", confirm: "" });
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (form.next !== form.confirm) {
      toast.error("Konfirmasi password baru tidak sama");
      return;
    }
    setSaving(true);
    try {
      const res = await memberApi.post("/member/change-password", {
        current_password: form.current,
        new_password: form.next,
      });
      localStorage.setItem("ll_member_token", res.data.token);
      toast.success("Password diperbarui");
      setForm({ current: "", next: "", confirm: "" });
    } catch (err) {
      const d = err.response && err.response.data ? err.response.data.detail : null;
      toast.error(typeof d === "string" ? d : "Gagal mengganti password");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="mx-auto mt-6 max-w-3xl rounded-3xl border border-border bg-card soft-shadow p-6">
      <div className="flex items-center gap-2">
        <KeyRound className="h-4 w-4 text-brand-ink" />
        <h2 className="font-heading text-lg font-semibold">Ganti password</h2>
      </div>
      <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-3">
        <div>
          <Label>Password saat ini</Label>
          <Input
            data-testid="pw-current"
            type="password"
            autoComplete="current-password"
            required
            value={form.current}
            onChange={(e) => setForm({ ...form, current: e.target.value })}
            className="mt-1"
          />
        </div>
        <div>
          <Label>Password baru</Label>
          <Input
            data-testid="pw-new"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={form.next}
            onChange={(e) => setForm({ ...form, next: e.target.value })}
            className="mt-1"
          />
        </div>
        <div>
          <Label>Ulangi password baru</Label>
          <Input
            data-testid="pw-confirm"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={form.confirm}
            onChange={(e) => setForm({ ...form, confirm: e.target.value })}
            className="mt-1"
          />
        </div>
        <div className="sm:col-span-3">
          <Button
            data-testid="pw-submit"
            type="submit"
            disabled={saving}
            className="rounded-full bg-brand text-white hover:bg-brand-hover"
          >
            {saving ? "Menyimpan…" : "Simpan password baru"}
          </Button>
          <span className="ml-3 text-xs text-muted-foreground">Minimal 8 karakter.</span>
        </div>
      </form>
    </section>
  );
}

// ===== Halaman =====
export default function MemberDashboardPage() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    memberApi
      .get("/member/me")
      .then((r) => setData(r.data))
      .catch((e) => {
        const status = e.response ? e.response.status : null;
        if (status === 401 || status === 403) {
          localStorage.removeItem("ll_member_token");
          const d = e.response.data ? e.response.data.detail : null;
          toast.error(typeof d === "string" ? d : "Silakan login lagi");
          navigate("/member/login", { replace: true });
        } else {
          setError("Belum bisa terhubung ke server. Server mungkin sedang bangun, coba lagi sebentar lagi.");
        }
      });
  }, [navigate]);

  useEffect(() => {
    if (!localStorage.getItem("ll_member_token")) {
      navigate("/member/login", { replace: true });
      return;
    }
    load();
  }, [load, navigate]);

  const logout = () => {
    localStorage.removeItem("ll_member_token");
    navigate("/member/login", { replace: true });
  };

  const copyText = async (text, okMessage) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(okMessage);
    } catch (e) {
      toast.error("Gagal menyalin");
    }
  };

  if (error) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center">
        <p data-testid="member-error" className="text-muted-foreground">{error}</p>
        <Button onClick={() => { setError(""); load(); }} className="mt-4 rounded-full bg-brand text-white hover:bg-brand-hover">
          Coba lagi
        </Button>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center text-muted-foreground">Memuat…</div>
    );
  }

  return (
    <>
      <MemberDashboardView
        data={data}
        origin={window.location.origin}
        onLogout={logout}
        onCopyCode={(c) => copyText(c, "Kode disalin")}
        onCopyMessage={(m) => copyText(m, "Pesan ajakan disalin")}
      />
      <PasswordForm />
      <div className="pb-10" />
    </>
  );
}
