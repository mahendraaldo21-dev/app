import AffiliateWallet from "@/components/AffiliateWallet";
import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { memberApi } from "@/lib/memberApi";
import { formatRupiah, STORE_INFO } from "@/lib/api";
import { describeCoupon } from "@/lib/discount";
import { normalizeReferral, referralLink } from "@/lib/referral";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RewardIcon } from "@/components/RewardsManager";
import { dateText, targets, pointCard, newId, pointsText, errorText } from "@/lib/points";
import { Gift, RefreshCw, Copy, Link2, LogOut, MessageCircle, KeyRound } from "lucide-react";
import { toast } from "sonner";

export function buildShareMessage(data, origin) {
  const code = normalizeReferral(data.member.referral_code);
  const link = referralLink(origin, code);
  if (!code || !data.coupon.active) return referralLink(origin, "");
  const min = Number(data.coupon.min_purchase) || 0;
  return [
    `Yuk, belanja di ${STORE_INFO.name}! Dapatkan diskon ${describeCoupon(data.coupon)} untuk produk yang memenuhi syarat.`,
    min > 0 && `Minimal belanja ${formatRupiah(min)} untuk produk yang bisa didiskon.`,
    `Buka link ini agar kode referral ${code} otomatis dipakai di keranjang.`,
    link,
  ].filter(Boolean).join("\n");
}

function Exchange({ reward, onDone }) {
  const [password, setPassword] = useState("");
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [requestId] = useState(newId);
  const [error, setError] = useState("");
  const digital = ["pulsa", "pln"].includes(reward.kind);
  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await memberApi.post("/member/redeem", {
        request_id: requestId,
        reward_id: reward.id,
        version: reward.version,
        target: target.trim(),
        password,
      });
      toast.success("Permintaan dikirim. Pantau status di riwayat penukaran.");
      onDone();
    } catch (e) {
      setError(errorText(e));
      setPassword("");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="space-y-4 text-sm" onSubmit={submit}>
      {reward.description && <p className="break-words">{reward.description}</p>}
      {targets[reward.kind] && (
        <label className="block">
          {targets[reward.kind]}
          <Input
            aria-label={targets[reward.kind]}
            required={digital}
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            disabled={busy}
            inputMode={digital ? "tel" : "text"}
            maxLength={80}
            className="mt-1 h-11"
          />
        </label>
      )}
      <label className="block">
        Konfirmasi dengan password member
        <Input
          aria-label="Konfirmasi dengan password member"
          type="password"
          autoComplete="current-password"
          value={password}
          required
          onChange={(e) => setPassword(e.target.value)}
          className="mt-1 h-11"
        />
      </label>
      <p className="text-xs text-muted-foreground">
        {digital ? "Cek lagi nomor tujuan. " : ""}Admin akan memproses hadiah. Poin ditahan sejak
        pengajuan dan kembali jika ditolak.
      </p>
      {error && (
        <p className="text-danger-ink" role="alert">
          {error}
        </p>
      )}
      <Button disabled={busy} className="w-full h-11">
        {busy ? "Mengirim…" : "Ajukan penukaran"}
      </Button>
    </form>
  );
}

export function MemberDashboardView({ data, origin, onLogout, onCopyCode, onCopyMessage, onCopyLink, onRefresh }) {
  const { member, coupon, stats, orders, ledger, redemptions = [], rewards = [] } = data;
  const [reward, setReward] = useState(null);
  const shareMessage = buildShareMessage(data, origin);
  const shareLink = referralLink(origin, member.referral_code);
  const next = rewards.find((item) => item.remaining !== 0 && item.cost > stats.balance);
  return (
    <div
      className="max-w-4xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10 space-y-5"
      data-testid="member-dashboard"
    >
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <h1 className="font-semibold text-3xl break-all">Halo, {member.name}</h1>
        <div className="flex gap-2">
          <Button variant="outline" onClick={onRefresh} aria-label="Perbarui saldo">
            <RefreshCw />
            Perbarui
          </Button>
          <Button data-testid="member-logout-btn" variant="outline" onClick={onLogout}>
            <LogOut />
            Keluar
          </Button>
        </div>
      </div>
      <section
        className="rounded-3xl text-white p-5 sm:p-7"
        style={{ background: "linear-gradient(125deg,var(--hero-top),var(--hero-bottom))" }}
      >
        <div className="flex gap-3 flex-wrap justify-between items-center">
          <div>
            <p className="text-sm font-medium">Poin tersedia</p>
            <p
              data-testid="member-balance"
              className="text-4xl sm:text-5xl mt-2 font-heading font-semibold text-[#fce0a2]"
            >
              {pointsText(stats.balance)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-xs text-[#d4e3ff]">Username member</p>
            <button
              className="font-semibold inline-flex max-w-full items-center gap-2 py-2"
              onClick={() => onCopyCode(member.member_id)}
            >
              <span className="break-all">@{member.member_id}</span>
              <Copy size={15} className="shrink-0" />
            </button>
          </div>
        </div>
        <div className="mt-5 pt-4 border-t border-white/25 text-sm text-[#e2ebff] space-y-1">
          <p>Tukar saldo affiliate menjadi poin untuk memilih hadiah.</p>
          <p>
            {pointsText(stats.held)} ditahan · {pointsText(stats.spent)} sudah ditukar
          </p>
        </div>
      </section>
      <AffiliateWallet data={data} onRefresh={onRefresh}>
        {coupon.active && coupon.discount_percent > 0 && normalizeReferral(member.referral_code) && (
          <section className="border-t pt-4">
            <h2 className="font-semibold text-xl">Kode affiliate · {member.referral_code}</h2>
            <p className="text-sm mt-1 text-muted-foreground">
              Pakai sendiri atau bagikan. Pembeli hemat 5% tanpa batas potongan. Kamu mendapat saldo 2%
              dari nilai barang yang memenuhi syarat setelah diskon saat pesanan selesai.
              {coupon.min_purchase > 0 && " Minimal belanja " + formatRupiah(coupon.min_purchase) + "."}
            </p>
            <div className="mt-4 rounded-xl border bg-accent p-4">
              <label htmlFor="referral-url" className="flex items-center gap-2 text-sm font-semibold">
                <Link2 size={16} aria-hidden="true" /> Link referral kamu
              </label>
              <p className="mt-1 mb-3 text-sm text-muted-foreground">
                Pembeli yang membuka link ini otomatis memakai kodemu di keranjang jika syarat diskon terpenuhi.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <Input id="referral-url" data-testid="referral-url" readOnly value={shareLink}
                  className="min-w-0 sm:flex-1 bg-background text-sm select-all"
                  onFocus={e => e.target.select()} onClick={e => e.currentTarget.select()} />
                <Button type="button" data-testid="copy-referral-link"
                  onClick={() => (onCopyLink || onCopyCode)(shareLink)}>
                  <Copy /> Salin link
                </Button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 mt-4">
              <Button variant="outline" onClick={() => onCopyCode(member.referral_code)}>
                <Copy />
                Salin kode
              </Button>
              <Button variant="outline" onClick={() => onCopyMessage(shareMessage)}>
                Salin ajakan
              </Button>
              <Button asChild className="bg-wa text-white">
                <a
                  href={"https://wa.me/?text=" + encodeURIComponent(shareMessage)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MessageCircle />
                  Bagikan via WhatsApp
                </a>
              </Button>
            </div>
          </section>
        )}
      </AffiliateWallet>
      {stats.legacy_rupiah !== 0 && (
        <p className="bg-gold-soft text-gold-ink rounded-xl p-3 text-sm">
          Saldo lama {formatRupiah(stats.legacy_rupiah)} masih tercatat terpisah. Hubungi admin untuk
          meninjaunya.
        </p>
      )}
      <section className={pointCard}>
        <div className="flex gap-2 items-center">
          <Gift className="text-brand-ink" size={21} />
          <h2 className="text-xl font-semibold">Tukar poin</h2>
        </div>
        {!rewards.length && (
          <p className="mt-3 text-sm text-muted-foreground">
            Belum ada hadiah yang tersedia. Poinmu tetap tersimpan.
          </p>
        )}
        {next && (
          <p className="mt-1 text-sm text-muted-foreground break-words">
            Kurang {pointsText(next.cost - stats.balance)} untuk {next.name}.
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2 mt-4">
          {rewards.map((r) => (
            <article className="min-w-0 border rounded-2xl flex flex-col p-4 gap-3" key={r.id}>
              <div className="flex gap-3 items-center">
                <RewardIcon kind={r.kind} />
                <div className="min-w-0 break-words">
                  <h3 className="font-semibold text-lg leading-tight">{r.name}</h3>
                  <p className="text-brand-ink text-sm font-bold">
                    {pointsText(r.cost)}
                    {r.remaining != null ? " · Sisa " + r.remaining : ""}
                  </p>
                </div>
              </div>
              {r.description && (
                <p className="text-sm text-muted-foreground break-words">{r.description}</p>
              )}
              <Button
                onClick={() => setReward(r)}
                disabled={(!r.remaining && r.remaining !== null) || stats.balance < r.cost}
                className="mt-auto h-11"
              >
                {r.remaining === 0 ? "Habis" : stats.balance < r.cost ? "Poin belum cukup" : "Tukar"}
              </Button>
            </article>
          ))}
        </div>
      </section>
      <Dialog
        open={!!reward}
        onOpenChange={(open) => {
          if (!open) setReward(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="break-words">{reward?.name}</DialogTitle>
            <DialogDescription>Tukar dengan {pointsText(reward?.cost)}</DialogDescription>
          </DialogHeader>
          {reward && (
            <Exchange
              reward={reward}
              onDone={() => {
                setReward(null);
                onRefresh();
              }}
            />
          )}
        </DialogContent>
      </Dialog>
      <section className={pointCard}>
        <h2 className="text-xl font-semibold">Riwayat penukaran</h2>
        {!redemptions.length && (
          <p className="text-sm mt-2 text-muted-foreground">Belum ada penukaran.</p>
        )}
        {redemptions.map((r) => (
          <article key={r.id} className="border-t py-3 mt-3 text-sm break-words">
            <div className="flex justify-between flex-wrap gap-2">
              <strong>
                {r.name} · {pointsText(r.cost)}
              </strong>
              <span className="font-semibold text-brand-ink">
                {r.status === "Ditolak" ? "Ditolak · poin kembali" : r.status}
              </span>
            </div>
            <p className="text-muted-foreground text-xs mt-1">
              {dateText(r.created_at)} {r.target ? " · " + r.target : ""}
            </p>
            {r.note && (
              <div className="bg-accent p-3 rounded-xl mt-3 select-all break-all">{r.note}</div>
            )}
          </article>
        ))}
      </section>
      <section className={pointCard}>
        <h2 className="text-xl font-semibold">Riwayat belanja</h2>
        <p className="text-sm mt-1 mb-3 text-muted-foreground">
          {orders.length
            ? "Belanja baru tidak menambah poin otomatis. Lihat komisi di bagian saldo affiliate."
            : "Sebutkan username di kasir atau isi di keranjang saat belanja online."}
        </p>
        <ul className="divide-y text-sm" data-testid="member-orders">
          {orders.map((o, i) => (
            <li key={i} className="py-3 flex justify-between gap-3 items-center">
              <div>
                <strong>
                  {o.channel === "offline" ? "Di toko" : "Online"} · {formatRupiah(o.total)}
                </strong>
                <p className="text-xs text-muted-foreground mt-1">
                  {dateText(o.date)} · {o.status}
                </p>
              </div>
              <strong className="text-brand-ink text-right">
                {o.points ? "+" + pointsText(o.points) : "—"}
              </strong>
            </li>
          ))}
        </ul>
        {ledger.length > 0 && (
          <>
            <h3 className="mt-4 font-semibold">Koreksi dan konversi</h3>
            {ledger.map((e) => (
              <p className="mt-2 border-t pt-2 text-sm break-words" key={e.request_id}>
                <strong>
                  {e.amount > 0 ? "+" : ""}
                  {pointsText(e.amount)}
                </strong>{" "}
                · {dateText(e.created_at)}
                <br />
                {e.kind === "conversion" ? "Konversi " + formatRupiah(e.previous_rupiah) + " · " : ""}
                {e.note}
              </p>
            ))}
          </>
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
          setError(
            "Belum bisa terhubung ke server. Server mungkin sedang bangun, coba lagi sebentar lagi.",
          );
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
        <p data-testid="member-error" className="text-muted-foreground">
          {error}
        </p>
        <Button
          onClick={() => {
            setError("");
            load();
          }}
          className="mt-4 rounded-full bg-brand text-white hover:bg-brand-hover"
        >
          Coba lagi
        </Button>
      </div>
    );
  }
  if (!data) {
    return <div className="max-w-md mx-auto px-4 py-16 text-center text-muted-foreground">Memuat…</div>;
  }

  return (
    <>
      <MemberDashboardView
        data={data}
        origin={window.location.origin}
        onLogout={logout}
        onRefresh={load}
        onCopyCode={(c) => copyText(c, "Disalin")}
        onCopyMessage={(m) => copyText(m, "Pesan ajakan disalin")}
        onCopyLink={(url) => copyText(url, "Link referral disalin")}
      />
      <PasswordForm />
      <div className="pb-10" />
    </>
  );
}
