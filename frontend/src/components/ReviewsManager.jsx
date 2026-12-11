import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { StarDisplay, StarPicker } from "@/components/StarRating";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CheckCircle2, Eye, EyeOff, MessageSquareQuote, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";

function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function errText(err, fallback) {
  const d = err?.response?.data?.detail;
  return typeof d === "string" ? d : fallback;
}

export default function ReviewsManager() {
  const [reviews, setReviews] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [productFilter, setProductFilter] = useState("all");
  const [formOpen, setFormOpen] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([api.get("/admin/reviews"), api.get("/admin/products")])
      .then(([rRev, rProd]) => {
        setReviews(rRev.data || []);
        setProducts(rProd.data || []);
      })
      .catch(() => toast.error("Gagal memuat ulasan"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggleVisible = async (r) => {
    const next = !r.is_visible;
    try {
      await api.put(`/admin/reviews/${r.id}`, { is_visible: next });
      toast.success(next ? "Ulasan ditampilkan" : "Ulasan disembunyikan");
      load();
    } catch (err) {
      toast.error(errText(err, "Gagal mengubah status ulasan"));
    }
  };

  const remove = async (r) => {
    if (!window.confirm(`Hapus ulasan dari ${r.reviewer_name}?`)) return;
    try {
      await api.delete(`/admin/reviews/${r.id}`);
      toast.success("Ulasan dihapus");
      load();
    } catch (err) {
      toast.error(errText(err, "Gagal menghapus ulasan"));
    }
  };

  const q = query.trim().toLowerCase();
  const visibleRows = reviews.filter((r) => {
    if (productFilter !== "all" && r.product_id !== productFilter) return false;
    if (!q) return true;
    return (
      (r.product_name || "").toLowerCase().includes(q) ||
      (r.reviewer_name || "").toLowerCase().includes(q) ||
      (r.comment || "").toLowerCase().includes(q) ||
      (r.order_code || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="bg-card rounded-3xl border border-border soft-shadow p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <MessageSquareQuote className="h-5 w-5 text-brand-ink" />
          <h2 className="font-heading text-xl font-semibold">Ulasan Produk</h2>
        </div>
        <Button
          data-testid="add-review-btn"
          onClick={() => setFormOpen(true)}
          className="rounded-full bg-brand hover:bg-brand-hover text-white"
        >
          <Plus className="h-4 w-4 mr-1" /> Tambah Ulasan (WA)
        </Button>
      </div>
      <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
        Ulasan tampil terpisah di halaman masing-masing produk. Bisa masuk otomatis dari pembeli
        yang memakai kode pesanan <strong>Selesai</strong>, atau ditambah manual dari chat WhatsApp.
      </p>

      <div className="mt-5 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            data-testid="review-search-input"
            placeholder="Cari produk, nama pembeli, komentar, atau kode pesanan"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9 rounded-full bg-background border-border"
          />
        </div>
        <Select value={productFilter} onValueChange={setProductFilter}>
          <SelectTrigger data-testid="review-product-filter" className="w-full sm:w-64 rounded-full bg-background">
            <SelectValue placeholder="Semua produk" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua produk</SelectItem>
            {products.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="mt-5 overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Produk</TableHead>
              <TableHead>Pembeli</TableHead>
              <TableHead>Rating</TableHead>
              <TableHead>Komentar</TableHead>
              <TableHead>Sumber</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleRows.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-10 text-muted-foreground">
                  {loading ? "Memuat ulasan…" : "Belum ada ulasan."}
                </TableCell>
              </TableRow>
            )}
            {visibleRows.map((r) => (
              <TableRow key={r.id} data-testid={`admin-review-row-${r.id}`}>
                <TableCell className="font-medium max-w-[180px]">
                  <div className="line-clamp-2">{r.product_name || r.product_id}</div>
                  <div className="text-[11px] text-muted-foreground">{formatDate(r.created_at)}</div>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <div className="font-medium">{r.reviewer_name}</div>
                  {r.verified && (
                    <div className="inline-flex items-center gap-1 text-[11px] text-success-ink">
                      <CheckCircle2 className="h-3 w-3" /> Terverifikasi
                    </div>
                  )}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <StarDisplay rating={r.rating} />
                </TableCell>
                <TableCell className="max-w-xs text-sm text-muted-foreground">
                  <p className="line-clamp-3">{r.comment}</p>
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                  {r.source === "admin" ? (
                    <span>Input Admin (WA)</span>
                  ) : (
                    <span>
                      Kode <code className="font-mono">{r.order_code}</code>
                    </span>
                  )}
                </TableCell>
                <TableCell>
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      r.is_visible
                        ? "bg-success-soft text-success-ink"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {r.is_visible ? "Tampil" : "Disembunyikan"}
                  </span>
                </TableCell>
                <TableCell className="text-right whitespace-nowrap">
                  <Button
                    data-testid={`toggle-review-${r.id}`}
                    size="sm"
                    variant="ghost"
                    title={r.is_visible ? "Sembunyikan" : "Tampilkan"}
                    onClick={() => toggleVisible(r)}
                  >
                    {r.is_visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                  <Button
                    data-testid={`delete-review-${r.id}`}
                    size="sm"
                    variant="ghost"
                    title="Hapus"
                    onClick={() => remove(r)}
                  >
                    <Trash2 className="h-4 w-4 text-brand-ink" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Tambah Ulasan Pembeli (Chat WA)</DialogTitle>
            <DialogDescription>
              Masukkan ulasan asli dari pembeli yang mengirim testimoni lewat WhatsApp.
            </DialogDescription>
          </DialogHeader>
          <AdminReviewForm
            products={products}
            onDone={() => {
              setFormOpen(false);
              load();
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AdminReviewForm({ products, onDone }) {
  const [productId, setProductId] = useState("");
  const [reviewerName, setReviewerName] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [verified, setVerified] = useState(true);
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!productId) {
      toast.error("Pilih produk dulu");
      return;
    }
    setSaving(true);
    try {
      await api.post("/admin/reviews", {
        product_id: productId,
        reviewer_name: reviewerName.trim(),
        rating,
        comment: comment.trim(),
        verified,
        is_visible: true,
      });
      toast.success("Ulasan ditambahkan");
      onDone();
    } catch (err) {
      toast.error(errText(err, "Gagal menyimpan ulasan"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <Label>Produk</Label>
        <Select value={productId} onValueChange={setProductId}>
          <SelectTrigger data-testid="admin-review-product" className="mt-1">
            <SelectValue placeholder="Pilih produk" />
          </SelectTrigger>
          <SelectContent>
            {products.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label>Nama Pembeli</Label>
        <Input
          data-testid="admin-review-name"
          placeholder="Contoh: Ibu Sari / Budi"
          value={reviewerName}
          onChange={(e) => setReviewerName(e.target.value)}
          required
          className="mt-1"
        />
      </div>
      <div>
        <Label className="block mb-1">Rating</Label>
        <StarPicker value={rating} onChange={setRating} />
      </div>
      <div>
        <Label>Komentar Pembeli</Label>
        <Textarea
          data-testid="admin-review-comment"
          rows={3}
          placeholder="Contoh: Barang sampai cepat di Ambarawa, kualitas bagus."
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          required
          className="mt-1"
        />
      </div>
      <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer">
        <input
          type="checkbox"
          checked={verified}
          onChange={(e) => setVerified(e.target.checked)}
          className="h-4 w-4 rounded border-border"
        />
        Tandai sebagai Pembeli Terverifikasi
      </label>
      <DialogFooter>
        <Button
          data-testid="admin-review-submit"
          type="submit"
          disabled={saving}
          className="rounded-full bg-brand hover:bg-brand-hover text-white"
        >
          {saving ? "Menyimpan…" : "Simpan Ulasan"}
        </Button>
      </DialogFooter>
    </form>
  );
}
