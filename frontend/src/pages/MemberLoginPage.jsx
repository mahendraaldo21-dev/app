import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { memberApi } from "@/lib/memberApi";
import { STORE_INFO } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function MemberLoginPage() {
  const navigate = useNavigate();
  const [memberId, setMemberId] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Kalau sudah login, langsung ke dashboard
  useEffect(() => {
    if (localStorage.getItem("ll_member_token")) navigate("/member", { replace: true });
  }, [navigate]);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await memberApi.post("/member/login", {
        member_id: memberId.trim(),
        password,
      });
      localStorage.setItem("ll_member_token", res.data.token);
      navigate("/member", { replace: true });
    } catch (err) {
      const status = err.response ? err.response.status : null;
      const detail = err.response && err.response.data ? err.response.data.detail : null;
      if (status === 401 || status === 403 || status === 429) {
        setError(typeof detail === "string" ? detail : "Login gagal");
      } else {
        setError("Belum bisa terhubung ke server. Server mungkin sedang bangun, coba lagi sebentar lagi.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div data-testid="member-login-page" className="max-w-md mx-auto px-4 sm:px-6 py-7 sm:py-12">
      <div className="text-xs uppercase tracking-widest text-muted-foreground">Member</div>
      <h1 className="mt-1 font-heading text-3xl sm:text-4xl font-semibold tracking-tight">
        Masuk sebagai member
      </h1>
      <p className="mt-3 leading-relaxed text-muted-foreground">
        Buat kode affiliate, tukar saldo jadi poin dan pilih hadiahmu.
      </p>

      <form
        onSubmit={submit}
        className="mt-8 space-y-4 rounded-3xl border border-border bg-card soft-shadow p-6"
      >
        <div>
          <Label htmlFor="member-id">Username member</Label>
          <Input
            id="member-id"
            data-testid="member-id-input"
            value={memberId}
            onChange={(e) => setMemberId(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            className="mt-1 rounded-full bg-background border-border"
          />
        </div>
        <div>
          <Label htmlFor="member-password">Password</Label>
          <Input
            id="member-password"
            data-testid="member-password-input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
            className="mt-1 rounded-full bg-background border-border"
          />
        </div>

        {error ? (
          <div
            data-testid="member-login-error"
            role="alert"
            className="rounded-2xl border border-danger-line bg-danger-soft px-4 py-3 text-sm text-danger-ink"
          >
            {error}
          </div>
        ) : null}

        <Button
          data-testid="member-login-submit"
          type="submit"
          disabled={loading}
          className="h-12 w-full rounded-full bg-brand font-semibold text-white hover:bg-brand-hover"
        >
          {loading ? "Masuk…" : "Masuk"}
        </Button>
      </form>

      <p className="mt-6 text-sm text-muted-foreground">
        Belum punya akun member?{" "}
        <a
          href={`https://wa.me/${STORE_INFO.phone_wa}`}
          target="_blank"
          rel="noreferrer"
          className="font-medium text-brand-ink underline underline-offset-2"
        >
          Hubungi kami via WhatsApp
        </a>
      </p>
    </div>
  );
}
