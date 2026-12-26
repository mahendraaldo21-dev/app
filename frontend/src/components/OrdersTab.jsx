import { cartLines } from "@/lib/discount";
import { Basket, useQuote } from "@/components/Basket";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { api, formatRupiah, STORE_INFO } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, Pencil, Trash2, Copy, Check, MessageCircle, Search } from "lucide-react";
import { useBuyer } from "@/components/Counter";
import { OfflineReturn } from "@/components/OfflineAffiliate";
import { newId, pointsText } from "@/lib/points";
import { toast } from "sonner";

// Harus sama dengan ORDER_STATUSES di backend (server.py)
const ORDER_STATUSES = [
  "Diterima",
  "Diproses",
  "Dikemas",
  "Dikirim",
  "Siap diambil",
  "Selesai",
  "Dibatalkan",
];

function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function errText(err, fallback) {
  const d = err && err.response && err.response.data ? err.response.data.detail : null;
  return typeof d === "string" ? d : fallback;
}

export function filterOrders(orders, status, query) {
  const q = (query || "").trim().toLowerCase();
  return orders.filter((o) => {
    if (status !== "all" && o.status !== status) return false;
    if (!q) return true;
    return (
      (o.code || "").toLowerCase().includes(q) ||
      (o.member_username || "").toLowerCase().includes(q) ||
      (o.purchase_ref || "").toLowerCase().includes(q) ||
      (o.customer_name || "").toLowerCase().includes(q)
    );
  });
}

export function buildPayload(form) {
  return {
    member_username: (form.member_username || "").trim().toLowerCase(),
    receipt: (form.receipt || "").trim(),
    request_id: form.request_id,
    customer_name: form.customer_name.trim(),
    items_summary: form.items_summary.trim(),
    total: parseFloat(form.total) || 0,
    delivery_method: form.delivery_method === "delivery" ? "delivery" : "pickup",
    status: form.status,
    note: form.note.trim(),
    coupon_code: (form.coupon_code || "").trim().toUpperCase(),
  };
}

export function buildCustomerMessage(order, origin) {
  const link = `${origin}/cek-pesanan?kode=${encodeURIComponent(order.code)}`;
  return (
    `Halo ${order.customer_name}! Pesananmu di ${STORE_INFO.name} sudah kami catat.\n\n` +
    `Kode pesanan: ${order.code}\n` +
    `Cek progres pesananmu di:\n${link}\n\n` +
    `Terima kasih sudah berbelanja!`
  );
}

// ===== Tampilan daftar (tanpa logika pengambilan data) =====
export function OrdersView({
  orders,
  loading,
  statusFilter,
  setStatusFilter,
  query,
  setQuery,
  onAdd,
  onEdit,
  onDelete,
  onShare,
  onStatusChange,
}) {
  const visible = filterOrders(orders, statusFilter, query);

  return (
    <div className="bg-card rounded-3xl border border-border soft-shadow p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-heading text-xl font-semibold">Pesanan</h2>
        <Button
          data-testid="add-order-btn"
          onClick={onAdd}
          className="rounded-full bg-brand hover:bg-brand-hover text-white"
        >
          <Plus className="h-4 w-4 mr-1" /> Tambah Pesanan
        </Button>
      </div>
      <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
        Komisi hanya masuk ke saldo pemilik kode affiliate saat status Selesai. Untuk pembelian langsung
        gunakan tab Kasir. Ringkasan barang dan catatan <strong>tampil ke pembeli</strong>, jadi jangan
        menulis alamat atau nomor telepon di sana.
      </p>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            data-testid="order-search-input"
            placeholder="Cari kode, nota, username, atau nama…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9 rounded-full bg-background border-border"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger data-testid="order-status-filter" className="w-full sm:w-[190px] rounded-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua status</SelectItem>
            {ORDER_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {orders.length === 500 && (
        <p className="text-sm mt-2">
          500 hasil terbaru. Ketik nomor nota atau kode untuk mencari transaksi lama.
        </p>
      )}
      <div className="mt-5 overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kode</TableHead>
              <TableHead>Pembeli</TableHead>
              <TableHead>Barang</TableHead>
              <TableHead>Total</TableHead>
              <TableHead>Pengambilan</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Diperbarui</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.length === 0 && (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-10 text-muted-foreground">
                  {loading
                    ? "Memuat pesanan…"
                    : orders.length === 0
                      ? "Belum ada pesanan."
                      : "Tidak ada pesanan yang cocok."}
                </TableCell>
              </TableRow>
            )}
            {visible.map((o) => (
              <TableRow key={o.id} data-testid={`order-row-${o.id}`}>
                <TableCell>
                  <code className="font-mono font-semibold whitespace-nowrap">{o.code}</code>
                </TableCell>
                <TableCell className="font-medium">
                  {o.customer_name}
                  {o.member_username && (
                    <div className="text-xs text-brand-ink">@{o.member_username}</div>
                  )}
                  {o.purchase_ref && o.purchase_ref !== o.code && (
                    <div className="text-xs text-muted-foreground break-all">{o.purchase_ref}</div>
                  )}
                  {o.coupon_code ? (
                    <div className="text-xs font-normal text-muted-foreground">
                      {o.pricing?.rule?.kind === "affiliate" ? "Affiliate" : "Kupon"} · {o.coupon_code}
                    </div>
                  ) : null}
                </TableCell>
                <TableCell className="max-w-[240px]">
                  <div className="line-clamp-2 whitespace-pre-line text-sm">{o.items_summary}</div>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {o.total > 0 ? formatRupiah(o.total) : "-"}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {o.channel === "offline"
                    ? "Kasir toko"
                    : o.delivery_method === "delivery"
                      ? "Online · Diantar"
                      : "Online · Ambil di toko"}
                </TableCell>
                <TableCell>
                  <Select
                    disabled={!!o.offline_initial || !!o.commission_member_id || (!!o.pricing && o.status === "Dibatalkan")}
                    value={o.status}
                    onValueChange={(v) => onStatusChange(o, v)}
                  >
                    <SelectTrigger data-testid={`order-status-${o.id}`} className="h-9 w-[150px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(o.channel === "offline" ? ["Selesai", "Dibatalkan"] : ORDER_STATUSES).map(
                        (s) => (
                          <SelectItem key={s} value={s}>
                            {s}
                          </SelectItem>
                        ),
                      )}
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                  {formatDate(o.updated_at)}
                </TableCell>
                <TableCell className="text-right whitespace-nowrap">
                  {o.channel !== "offline" && (
                    <Button
                      data-testid={`share-order-${o.id}`}
                      size="sm"
                      variant="ghost"
                      title="Kirim kode ke pembeli"
                      onClick={() => onShare(o)}
                    >
                      <MessageCircle className="h-4 w-4" />
                    </Button>
                  )}
                  <Button
                    data-testid={`edit-order-${o.id}`}
                    size="sm"
                    variant="ghost"
                    title={o.offline_initial ? "Detail dan retur nota" : "Edit"}
                    onClick={() => onEdit(o)}
                  >
                    {o.offline_initial && (o.status === "Dibatalkan" ? "Detail" : "Retur nota")}
                    <Pencil className="h-4 w-4" />
                  </Button>
                  {!o.pricing && !o.member_pk && !o.points_history && !o.commission_member_id && (
                    <Button
                      data-testid={`delete-order-${o.id}`}
                      size="sm"
                      variant="ghost"
                      title="Hapus"
                      onClick={() => onDelete(o)}
                    >
                      <Trash2 className="h-4 w-4 text-brand-ink" />
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

// ===== Formulir tambah / edit =====
export function OrderForm({ initial, onDone }) {
  const [form, setForm] = useState({
    request_id: newId(),
    member_username: initial?.member_username || "",
    receipt: initial?.purchase_ref || "",
    customer_name: initial?.customer_name || "",
    items_summary: initial?.items_summary || "",
    total: initial?.total ?? 0,
    delivery_method: initial?.delivery_method || "pickup",
    status: initial?.status || "Diterima",
    note: initial?.note || "",
    coupon_code: initial?.coupon_code || "",
  });
  const [saving, setSaving] = useState(false);
  const buyer = useBuyer(form.member_username);
  const offline = initial?.channel === "offline";
  const legacy = !!initial?.commission_member_id;
  const [items, setItems] = useState(initial?.pricing?.items || []);
  const [importing, setImporting] = useState(false);
  const [imported, setImported] = useState(false);
  const preview = useQuote(items, form.coupon_code, initial?.pricing ? initial : null);
  const useCatalog = !!initial?.pricing || (!initial && (!!items.length || !!form.coupon_code.trim()));
  const needsQuote = useCatalog && !preview.quote;
  const paste = async (e) => {
    e.preventDefault();
    const lines = e.clipboardData
      .getData("text")
      .split(/\r?\n/)
      .map((s) => s.trim());
    const reversed = [...lines].reverse();
    const get = (prefix) =>
      reversed
        .find((l) => l.startsWith(prefix))
        ?.slice(prefix.length)
        .trim() || "";
    const receipt = get("Referensi:").toUpperCase();
    const total = get("Total:").replace(/\D/g, "");
    if (!/^WA-[A-F0-9]{16}$/.test(receipt) || !total) {
      toast.error(
        "Salin pesan lengkap dari keranjang, termasuk referensi WA. Kamu juga bisa isi manual.",
      );
      return;
    }
    const summary = lines
      .filter((l) => /^\d+\. .+ x\d+ — Rp/.test(l))
      .map((l) => l.split(" — Rp")[0])
      .join("\n");
    let basket = null;
    setImporting(true);
    try {
      basket = (await api.get("/admin/checkout/" + receipt)).data;
    } catch (err) {
      toast.error(errText(err, "Cek rincian secara manual. Referensi belum bisa dimuat."));
      if (err.response?.status !== 404) return;
    } finally {
      setImporting(false);
    }
    setImported(!!basket);
    setItems(basket?.items || []);
    setForm((prev) => ({
      ...prev,
      receipt,
      total,
      customer_name: get("Nama:"),
      member_username: get("Username member:"),
      delivery_method: get("Pengiriman:") === "Diantar" ? "delivery" : "pickup",
      items_summary: basket?.items_summary || summary,
      coupon_code: basket ? basket.rule?.code || "" : get("Kupon:").split(" ")[0],
      status: "Diterima",
    }));
    if (
      basket &&
      (basket.total !== Number(total) || (basket.rule?.code || "") !== get("Kupon:").split(" (")[0])
    ) {
      toast.error(
        "Pesan WhatsApp berbeda dari keranjang. Rincian katalog dipakai. Konfirmasi ke pembeli.",
      );
    } else if (basket) toast.success("Keranjang ditemukan. Periksa nama, barang dan pembayaran.");
  };
  const change = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    if (importing || saving || needsQuote) return;
    setSaving(true);
    const payload = buildPayload(form);
    if (useCatalog) {
      payload.items = cartLines(items);
      payload.total = preview.quote.total;
      payload.items_summary = preview.quote.items_summary;
    }
    try {
      if (initial?.id) {
        const res = await api.put(`/admin/orders/${initial.id}`, payload);
        toast.success("Pesanan diperbarui");
        onDone(res.data, false);
      } else {
        const res = await api.post("/admin/orders", payload);
        toast.success("Pesanan dibuat");
        onDone(res.data, true);
      }
    } catch (err) {
      toast.error(errText(err, "Gagal menyimpan pesanan"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {!initial && (
        <div className="bg-accent rounded-xl p-3 text-sm">
          <label>
            Isi cepat dari WhatsApp
            <Textarea
              rows={2}
              className="mt-1 bg-background"
              value=""
              onChange={() => {}}
              disabled={importing}
              onPaste={paste}
              placeholder="Tempel pesan keranjang di sini, atau isi manual di bawah."
            />
          </label>
          <p className="mt-1 text-xs">
            Cek ulang total dan nama. Alamat dan catatan tidak disalin ke ringkasan.
          </p>
        </div>
      )}
      {!offline && (
        <label className="block text-sm">
          Referensi WhatsApp atau nota (opsional)
          <Input
            className="mt-1"
            disabled={!!initial || imported}
            maxLength={60}
            value={form.receipt}
            onChange={(e) => change("receipt", e.target.value)}
            placeholder="WA-… atau nomor unik"
          />
        </label>
      )}
      <label className="block text-sm">
        Username pembeli (opsional)
        <Input
          data-testid="order-username"
          className="mt-1"
          value={form.member_username}
          disabled={legacy}
          required={offline && !initial?.earning_mode}
          maxLength={30}
          autoCapitalize="none"
          autoComplete="off"
          onChange={(e) => change("member_username", e.target.value)}
          placeholder="Username untuk riwayat pembeli"
        />
      </label>
      {legacy ? (
        <p className="text-xs text-muted-foreground">
          Nilai dan status dilindungi karena pesanan ini memiliki komisi lama.
        </p>
      ) : buyer?.error ? (
        <p className="text-xs text-danger-ink">{buyer.error}</p>
      ) : buyer ? (
        <p className="text-sm text-brand-ink">
          {buyer.name} · {pointsText(buyer.balance)} tersedia
        </p>
      ) : null}
      <label className="block text-sm">
        Kupon toko atau kode affiliate (opsional)
        <Input
          disabled={!!initial || imported}
          data-testid="form-order-coupon"
          maxLength={100}
          value={form.coupon_code}
          onChange={(e) => change("coupon_code", e.target.value.toUpperCase())}
          placeholder="Satu kode per pesanan"
          className="mt-1"
        />
      </label>
      {imported && (
        <p className="text-xs text-muted-foreground">
          Jumlah dan kode mengikuti referensi WA. Untuk perubahan, minta keranjang terbaru atau
          <button
            className="underline ml-1"
            type="button"
            onClick={() => {
              setImported(false);
              change("receipt", "");
            }}
          >
            buat nota manual
          </button>
          .
        </p>
      )}
      {useCatalog && (
        <>
          {initial && (
            <p className="text-xs text-muted-foreground">
              Untuk retur sebagian, masukkan jumlah yang tetap dibeli. Untuk retur penuh, pilih
              Dibatalkan. Jika saldo sudah ditukar, komisi berikutnya akan menutup selisih.
            </p>
          )}
          <Basket
            items={items}
            onChange={setItems}
            preview={preview}
            original={initial}
            locked={imported || initial?.status === "Dibatalkan"}
          />
        </>
      )}
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <Label>Nama Pembeli</Label>
          <Input
            data-testid="form-order-name"
            value={form.customer_name}
            onChange={(e) => change("customer_name", e.target.value)}
            required
            className="mt-1"
          />
        </div>
        <div className="col-span-2">
          <Label>Ringkasan Barang</Label>
          <Textarea
            data-testid="form-order-items"
            rows={4}
            readOnly={useCatalog}
            value={useCatalog ? preview.quote?.items_summary || "" : form.items_summary}
            onChange={(e) => change("items_summary", e.target.value)}
            placeholder={"1x Panci Susu Fujika\n2x Peeler BMW"}
            required
            className="mt-1"
          />
          <p className="mt-1 text-[11px] text-muted-foreground">
            Tampil ke pembeli. Tulis nama barang dan jumlah saja, jangan alamat atau nomor telepon.
          </p>
        </div>
        <div>
          <Label>Total setelah diskon, tanpa ongkir (Rp)</Label>
          <Input
            disabled={legacy || useCatalog}
            data-testid="form-order-total"
            type="number"
            min="0"
            value={useCatalog ? (preview.quote?.total ?? "") : form.total}
            onChange={(e) => change("total", e.target.value)}
            className="mt-1"
          />
        </div>
        <div>
          <Label>Pengambilan</Label>
          <Select
            disabled={offline}
            value={form.delivery_method}
            onValueChange={(v) => change("delivery_method", v)}
          >
            <SelectTrigger data-testid="form-order-method" className="mt-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="pickup">Ambil di toko</SelectItem>
              <SelectItem value="delivery">Diantar</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="col-span-2">
          <Label>Status</Label>
          <Select
            disabled={legacy || (!!initial?.pricing && initial.status === "Dibatalkan")}
            value={form.status}
            onValueChange={(v) => change("status", v)}
          >
            <SelectTrigger data-testid="form-order-status" className="mt-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(offline ? ["Selesai", "Dibatalkan"] : ORDER_STATUSES).map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="col-span-2">
          <Label>Catatan untuk Pembeli (opsional)</Label>
          <Textarea
            data-testid="form-order-note"
            rows={2}
            value={form.note}
            onChange={(e) => change("note", e.target.value)}
            placeholder="Contoh: Barang bisa diambil mulai besok pukul 09.00"
            className="mt-1"
          />
        </div>
      </div>
      <DialogFooter>
        <Button
          data-testid="form-order-submit"
          type="submit"
          disabled={
            saving ||
            importing ||
            needsQuote ||
            !!(
              form.member_username.trim() &&
              (!buyer || buyer.error) &&
              form.member_username !== initial?.member_username
            )
          }
          className="rounded-full bg-brand hover:bg-brand-hover text-white"
        >
          {saving ? "Menyimpan…" : initial ? "Simpan Perubahan" : "Buat Pesanan"}
        </Button>
      </DialogFooter>
    </form>
  );
}

// ===== Kirim kode ke pembeli =====
export function ShareDialog({ order, onClose }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [order]);

  if (!order) return null;
  const message = buildCustomerMessage(order, window.location.origin);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      toast.success("Pesan disalin");
    } catch {
      toast.error("Gagal menyalin");
    }
  };

  return (
    <Dialog open={!!order} onOpenChange={(o) => !o && onClose()}>
      <DialogContent data-testid="share-order-dialog" className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Kirim kode ke pembeli</DialogTitle>
          <DialogDescription>Salin pesan ini lalu kirim lewat WhatsApp ke pembeli.</DialogDescription>
        </DialogHeader>
        <div className="rounded-2xl border border-border bg-background p-4">
          <div className="text-xs uppercase tracking-widest text-muted-foreground">Kode pesanan</div>
          <code
            data-testid="share-order-code"
            className="mt-1 block font-mono text-xl font-bold text-foreground"
          >
            {order.code}
          </code>
        </div>
        <pre
          data-testid="share-order-message"
          className="whitespace-pre-wrap rounded-2xl bg-muted p-4 font-sans text-sm text-foreground"
        >
          {message}
        </pre>
        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" onClick={copy} className="rounded-full">
            {copied ? <Check className="h-4 w-4 mr-2" /> : <Copy className="h-4 w-4 mr-2" />}
            {copied ? "Tersalin" : "Salin pesan"}
          </Button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(message)}`}
            target="_blank"
            rel="noreferrer"
          >
            <Button type="button" className="rounded-full bg-wa text-white">
              <MessageCircle className="h-4 w-4 mr-2" /> Kirim lewat WhatsApp
            </Button>
          </a>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ===== Tab Pesanan =====
export default function OrdersTab() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [shareOrder, setShareOrder] = useState(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [query, setQuery] = useState("");

  const seq = useRef(0);
  const load = useCallback(() => {
    const call = ++seq.current;
    api
      .get("/admin/orders", { params: { q: query.trim() } })
      .then((r) => {
        if (call === seq.current) setOrders(r.data || []);
      })
      .catch(() => toast.error("Gagal memuat pesanan"))
      .finally(() => setLoading(false));
  }, [query]);

  useEffect(() => {
    const timer = setTimeout(load, query ? 300 : 0);
    return () => clearTimeout(timer);
  }, [load, query]);

  const changeStatus = async (order, status) => {
    if (status === order.status) return;
    if (status === "Dibatalkan" && !window.confirm("Batalkan pesanan ini?")) return;
    try {
      await api.put(`/admin/orders/${order.id}`, { status });
      toast.success(`Status diubah ke ${status}`);
      load();
    } catch (err) {
      toast.error(errText(err, "Gagal mengubah status"));
    }
  };

  const remove = async (order) => {
    if (!window.confirm(`Hapus pesanan ${order.code}?`)) return;
    try {
      await api.delete(`/admin/orders/${order.id}`);
      toast.success("Pesanan dihapus");
      load();
    } catch (err) {
      toast.error(errText(err, "Gagal menghapus pesanan"));
    }
  };

  const handleSaved = (saved, isNew) => {
    setFormOpen(false);
    setEditing(null);
    load();
    if (isNew) setShareOrder(saved);
  };

  return (
    <>
      <OrdersView
        orders={orders}
        loading={loading}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
        query={query}
        setQuery={setQuery}
        onAdd={() => {
          setEditing(null);
          setFormOpen(true);
        }}
        onEdit={(o) => {
          setEditing(o);
          setFormOpen(true);
        }}
        onDelete={remove}
        onShare={setShareOrder}
        onStatusChange={changeStatus}
      />

      <Dialog
        open={formOpen}
        onOpenChange={(o) => {
          setFormOpen(o);
          if (!o) setEditing(null);
        }}
      >
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing?.offline_initial ? "Retur nota affiliate" : editing ? "Edit Pesanan" : "Tambah Pesanan"}</DialogTitle>
            <DialogDescription>{editing?.offline_initial ? "Periksa nomor nota dan riwayat koreksi." : "Kode pesanan dibuat otomatis setelah disimpan."}</DialogDescription>
          </DialogHeader>
          {editing?.offline_initial ? <OfflineReturn key={editing.id} order={editing} onDone={handleSaved}/> :
            <OrderForm key={editing ? editing.id : "baru"} initial={editing} onDone={handleSaved} />}
        </DialogContent>
      </Dialog>

      <ShareDialog order={shareOrder} onClose={() => setShareOrder(null)} />
    </>
  );
}
