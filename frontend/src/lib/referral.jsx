import React, {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { BadgePercent } from "lucide-react";
import { api } from "@/lib/api";
import { cartLines, eligibleSubtotal, calcDiscount } from "@/lib/discount";

const STORAGE_KEY = "ll_referral_v1";
const ReferralContext = createContext(null);

// Format yang sama dengan REFERRAL_RE di server. Status aktif selalu dicek di server.
export function normalizeReferral(value) {
  const input = typeof value === "string" ? value.trim() : "";
  return /^[a-z0-9]{3,20}$/i.test(input) ? input.toUpperCase() : "";
}

export function referralLink(origin, code) {
  const valid = normalizeReferral(code);
  const shop = new URL("/shop", origin);
  if (valid) shop.searchParams.set("ref", valid);
  return shop.href;
}

function readReferral() {
  try { return normalizeReferral(sessionStorage.getItem(STORAGE_KEY)); }
  catch { return ""; }
}

export function ReferralProvider({ children }) {
  const { pathname, search, hash, key, state } = useLocation();
  const navigate = useNavigate();
  const [code, setCode] = useState(readReferral);
  const consumed = useRef(null);
  const save = useCallback((value) => {
    setCode(value);
    try {
      if (value) sessionStorage.setItem(STORAGE_KEY, value);
      else sessionStorage.removeItem(STORAGE_KEY);
    } catch { /* Tetap tersedia di React selama halaman masih terbuka. */ }
  }, []);
  const clear = useCallback(() => save(""), [save]);

  const shopping = /^\/(?:shop\/?|produk\/[^/]+\/?)?$/.test(pathname);
  useEffect(() => {
    if (!shopping && !/^\/cart\/?$/.test(pathname)) return;
    const params = new URLSearchParams(search);
    const values = params.getAll("ref");
    if (!values.length || consumed.current === key) return;
    consumed.current = key;
    const incoming = values.length === 1 ? normalizeReferral(values[0]) : "";
    save(incoming);
    // Jangan aktifkan lagi tautan lama setelah pembeli memilih Hapus atau kembali.
    params.delete("ref");
    navigate({ pathname, search: params.toString(), hash }, { replace: true, state });
  }, [shopping, pathname, search, key, hash, state, navigate, save]);

  const context = useMemo(() => ({code,clear}), [code,clear]);
  return (
    <ReferralContext.Provider value={context}>
      {shopping && code && (
        <aside className="bg-accent text-accent-foreground" data-testid="referral-notice">
          <div className="store-wrap flex items-center gap-3 py-2.5 text-sm">
            <BadgePercent size={20} className="shrink-0" aria-hidden="true" />
            <p className="flex-1 min-w-0 break-words">
              Kode referral <strong>{code}</strong> akan dicek otomatis di keranjang.
            </p>
            <button type="button" className="text-xs underline underline-offset-4 font-semibold p-2"
              aria-label="Hapus kode referral" onClick={clear}>Hapus</button>
          </div>
        </aside>
      )}
      {children}
    </ReferralContext.Provider>
  );
}

export function useReferral() {
  return useContext(ReferralContext);
}

// Setiap hasil validasi hanya boleh dipakai untuk isi keranjang yang diperiksa.
export function useReferralDiscount(code, items) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt(n => n + 1), []);
  const request = useMemo(() => {
    const eligible = eligibleSubtotal(items);
    return code && eligible > 0 ? { code, eligible, items, attempt } : null;
  }, [code, items, attempt]);

  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    const { signal } = controller;
    // Satukan perubahan jumlah yang berdekatan, termasuk sinkronisasi harga awal.
    const timer = setTimeout(async () => {
      const lines = cartLines(request.items);
      const fail = message => {
        if (!signal.aborted) setResult({ request, message });
      };
      try {
        const { data } = await api.post("/discounts/validate",
          { code: request.code, items: lines }, { signal, timeout: 15000 });
        if (signal.aborted) return;
        if (data?.rule?.kind !== "affiliate" || data.rule.code !== request.code) {
          fail("Tautan ini tidak berisi kode affiliate yang berlaku. Hapus untuk memakai kode lain.");
          return;
        }
        const sub = request.items.reduce((sum, item) => sum + item.price * item.qty, 0);
        const same = data.subtotal === sub && data.eligible_subtotal === request.eligible &&
          data.items?.length === lines.length && data.items.every((item, i) =>
            item.product_id === lines[i].product_id &&
            (item.variant_name || null) === lines[i].variant_name && item.qty === lines[i].qty &&
            item.name === request.items[i].name && item.price === request.items[i].price &&
            item.no_code_discount === !!request.items[i].no_code_discount);
        const { amount } = calcDiscount(data.rule, request.eligible);
        if (!same || !amount || data.discount !== amount || data.total !== sub - amount) {
          fail("Harga atau aturan produk berubah. Muat ulang keranjang sebelum memakai kode.");
          return;
        }
        setResult({ request, rule: data.rule });
      } catch (error) {
        const detail = error.response?.data?.detail;
        fail(typeof detail === "string" ? detail : "Kode belum bisa dicek. Periksa koneksi dan coba lagi.");
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [request]);

  const current = request && request === result?.request ? result : null;
  return {
    rule: current?.rule || null,
    pending: !!request && !current,
    error: current?.message || "",
    retry,
  };
}
