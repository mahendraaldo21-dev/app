import React, { useRef, useState } from "react";
import { api, resolveImageUrl } from "@/lib/api";
import { discountPercent } from "@/lib/pricing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DialogFooter } from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Plus, Trash2, Upload, ImageIcon, X, Pin } from "lucide-react";
import { toast } from "sonner";

// Menyusun data yang dikirim ke server dan memeriksanya. Hasilnya { payload } atau { error }.
export function buildProductPayload(form) {
  const cleaned = form.variants
    .filter((v) => (v.name || "").trim() !== "")
    .map((v) => ({
      name: v.name.trim(),
      price: parseFloat(v.price) || 0,
      original_price: parseFloat(v.original_price) || 0,
      stock: parseInt(v.stock, 10) || 0,
    }));
  if (cleaned.length > 0 && !form.variant_label.trim()) {
    return { error: "Isi label varian dulu (contoh: Ukuran, Warna)" };
  }
  const names = cleaned.map((v) => v.name.toLowerCase());
  if (new Set(names).size !== names.length) {
    return { error: "Nama varian tidak boleh duplikat" };
  }
  const price = parseFloat(form.price) || 0;
  const original = parseFloat(form.original_price) || 0;
  if (cleaned.length === 0 && original > 0 && original <= price) {
    return { error: "Harga asli harus lebih besar dari harga jual, atau kosongkan." };
  }
  const bad = cleaned.find((v) => v.original_price > 0 && v.original_price <= v.price);
  if (bad) {
    return { error: `Harga asli varian "${bad.name}" harus lebih besar dari harganya, atau kosongkan.` };
  }
  const primaryImage = (form.image_url || "").trim();
  const secondaryImage = (form.image_url_2 || "").trim();
  const normalizedImage1 = primaryImage || secondaryImage;
  const normalizedImage2 = primaryImage && secondaryImage !== primaryImage ? secondaryImage : "";

  return {
    payload: {
      name: form.name,
      description: form.description,
      price,
      // Produk dengan varian memakai harga asli per varian, jadi harga asli produk dikosongkan
      original_price: cleaned.length > 0 ? 0 : original,
      category: form.category,
      image_url: normalizedImage1,
      image_url_2: normalizedImage2,
      is_pinned: Boolean(form.is_pinned),
      no_code_discount: Boolean(form.no_code_discount),
      stock: parseInt(form.stock, 10) || 0,
      variant_label: cleaned.length > 0 ? form.variant_label.trim() : "",
      variants: cleaned,
    },
  };
}

const IMAGE_SLOTS = [
  {
    field: "image_url",
    label: "Gambar 1 (Utama)",
    testIdInput: "form-product-image-input",
  },
  {
    field: "image_url_2",
    label: "Gambar 2 (Opsional)",
    testIdInput: "form-product-image-input-2",
  },
];

export default function ProductFormV2({ initial, categories, onDone }) {
  const [form, setForm] = useState({
    name: initial?.name || "",
    description: initial?.description || "",
    price: initial?.price || 0,
    original_price: initial?.original_price > 0 ? initial.original_price : "",
    category: initial?.category || "",
    image_url: initial?.image_url || "",
    image_url_2: initial?.image_url_2 || "",
    is_pinned: Boolean(initial?.is_pinned),
    no_code_discount: !!initial?.no_code_discount,
    stock: initial?.stock ?? 0,
    variant_label: initial?.variant_label || "",
    variants: Array.isArray(initial?.variants)
      ? initial.variants.map((v) => ({
          ...v,
          original_price: v.original_price > 0 ? v.original_price : "",
        }))
      : [],
  });
  const [uploadingField, setUploadingField] = useState(null);
  const fileRefs = useRef({});

  const change = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const addVariant = () =>
    setForm((f) => ({
      ...f,
      variants: [...f.variants, { name: "", price: f.price || 0, original_price: "", stock: 0 }],
    }));

  const updateVariant = (i, k, v) =>
    setForm((f) => {
      const next = [...f.variants];
      next[i] = { ...next[i], [k]: v };
      return { ...f, variants: next };
    });

  const removeVariant = (i) =>
    setForm((f) => ({ ...f, variants: f.variants.filter((_, idx) => idx !== i) }));

  const upload = async (field, e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingField(field);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await api.post("/upload", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      change(field, res.data.url);
      toast.success("Gambar berhasil diunggah");
    } catch (err) {
      toast.error("Gagal mengunggah gambar");
    } finally {
      setUploadingField(null);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    const { payload, error } = buildProductPayload(form);
    if (error) {
      toast.error(error);
      return;
    }
    try {
      if (initial?.id) {
        await api.put(`/products/${initial.id}`, payload);
        toast.success("Produk diperbarui");
      } else {
        await api.post("/products", payload);
        toast.success("Produk ditambahkan");
      }
      onDone();
    } catch (err) {
      const d = err.response && err.response.data ? err.response.data.detail : null;
      toast.error(typeof d === "string" ? d : "Gagal menyimpan");
    }
  };

  const hasVariants = form.variants.length > 0;
  const percent = discountPercent(form.original_price, form.price);

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <Label>Nama Barang</Label>
          <Input data-testid="form-product-name" value={form.name} onChange={(e) => change("name", e.target.value)} required className="mt-1" />
        </div>
        <div>
          <Label>Harga Jual (Rp)</Label>
          <Input data-testid="form-product-price" type="number" min="0" value={form.price} onChange={(e) => change("price", e.target.value)} required className="mt-1" />
        </div>
        <div>
          <Label>Stok</Label>
          <Input data-testid="form-product-stock" type="number" min="0" value={form.stock} onChange={(e) => change("stock", e.target.value)} className="mt-1" />
        </div>

        {hasVariants ? (
          <p
            data-testid="original-price-note"
            className="col-span-2 -mt-1 text-[11px] text-muted-foreground"
          >
            Harga asli (coret) untuk produk dengan varian diisi di setiap varian di bawah.
          </p>
        ) : (
          <div className="col-span-2">
            <Label>Harga Asli / Harga Coret (Rp, opsional)</Label>
            <Input
              data-testid="form-product-original-price"
              type="number"
              min="0"
              placeholder="contoh: 40000"
              value={form.original_price}
              onChange={(e) => change("original_price", e.target.value)}
              className="mt-1"
            />
            <p className="mt-1 text-[11px] text-muted-foreground" data-testid="original-price-hint">
              {percent > 0
                ? `Tampil di toko: harga asli dicoret dan diskon ${percent}%.`
                : "Isi lebih besar dari harga jual untuk menampilkan harga coret dan persen diskon. Kosongkan kalau tidak ada diskon."}
            </p>
          </div>
        )}

        <label htmlFor="form-product-no-code" className="col-span-2 flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-accent/50 p-3">
          <input id="form-product-no-code" data-testid="form-product-no-code" type="checkbox"
            checked={form.no_code_discount} onChange={e => change("no_code_discount", e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-blue-900" />
          <span className="text-sm font-medium">Tidak bisa didiskon pakai kode
            <span className="block mt-1 text-xs font-normal text-muted-foreground">
              Berlaku untuk semua varian. Kupon toko, diskon dan komisi affiliate tidak berlaku.
              Harga jual, harga coret dan label promo tetap tampil.
            </span>
          </span>
        </label>
        <div className="col-span-2">
          <Label>Kategori</Label>
          <Select value={form.category || "__none__"} onValueChange={(v) => change("category", v === "__none__" ? "" : v)}>
            <SelectTrigger data-testid="form-product-category" className="mt-1">
              <SelectValue placeholder="Pilih kategori" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">— Tanpa Kategori —</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="col-span-2">
          <Label>Deskripsi</Label>
          <Textarea data-testid="form-product-description" rows={3} value={form.description} onChange={(e) => change("description", e.target.value)} className="mt-1" />
        </div>
        <div className="col-span-2">
          <Label>Gambar Produk (Maks. 2 Gambar)</Label>
          <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {IMAGE_SLOTS.map((slot) => {
              const url = form[slot.field];
              const isUploading = uploadingField === slot.field;
              return (
                <div
                  key={slot.field}
                  className="flex items-center gap-3 rounded-xl border border-border p-2.5 bg-background"
                >
                  <div className="w-16 h-16 shrink-0 rounded-lg bg-muted overflow-hidden flex items-center justify-center">
                    {url ? (
                      <img src={resolveImageUrl(url)} alt={slot.label} className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon className="h-5 w-5 text-muted-foreground/50" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="text-[11px] font-medium text-muted-foreground">{slot.label}</div>
                    <input
                      ref={(el) => {
                        fileRefs.current[slot.field] = el;
                      }}
                      type="file"
                      accept="image/*"
                      onChange={(e) => upload(slot.field, e)}
                      className="hidden"
                      data-testid={slot.testIdInput}
                    />
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => fileRefs.current[slot.field]?.click()}
                        disabled={uploadingField !== null}
                        className="rounded-full h-8 text-xs"
                      >
                        <Upload className="h-3.5 w-3.5 mr-1.5" />
                        {isUploading ? "Mengunggah…" : url ? "Ganti" : "Unggah"}
                      </Button>
                      {url && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => change(slot.field, "")}
                          disabled={uploadingField !== null}
                          aria-label={`Hapus ${slot.label}`}
                          className="rounded-full h-8 w-8 p-0 text-muted-foreground hover:text-brand-ink"
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Pin / Rekomendasi */}
        <div className="col-span-2">
          <label
            htmlFor="form-product-pinned"
            className="flex items-start gap-3 rounded-xl border border-border bg-background p-3 cursor-pointer hover:border-ring/40 transition-colors"
          >
            <input
              id="form-product-pinned"
              data-testid="form-product-pinned"
              type="checkbox"
              checked={Boolean(form.is_pinned)}
              onChange={(e) => change("is_pinned", e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-border text-brand-ink focus:ring-ring"
            />
            <div className="min-w-0">
              <div className="text-sm font-medium text-foreground inline-flex items-center gap-1.5">
                <Pin className="h-3.5 w-3.5 text-brand-ink" />
                Sematkan di atas (Rekomendasi)
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Produk tampil paling atas di halaman toko dan diberi badge Rekomendasi.
              </p>
            </div>
          </label>
        </div>

        {/* Varian */}
        <div className="col-span-2 border-t pt-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs uppercase tracking-widest text-muted-foreground">Varian (Opsional)</div>
              <p className="text-[11px] text-muted-foreground mt-1">
                Kalau produk punya pilihan (ukuran, warna, dll.), tambah varian di sini.
                Kalau tidak, biarkan kosong dan pakai harga/stok utama di atas.
              </p>
            </div>
          </div>

          {hasVariants && (
            <div className="mt-3">
              <Label>Label Varian</Label>
              <Input
                data-testid="form-variant-label"
                placeholder="contoh: Ukuran, Warna, Kapasitas, Motif"
                value={form.variant_label}
                onChange={(e) => change("variant_label", e.target.value)}
                className="mt-1"
              />
            </div>
          )}

          <div className="mt-3 space-y-3">
            {form.variants.map((v, i) => {
              const vp = discountPercent(v.original_price, v.price);
              return (
                <div
                  key={i}
                  data-testid={`variant-row-${i}`}
                  className="grid grid-cols-2 gap-2 items-end sm:grid-cols-[1.4fr_1fr_1fr_0.7fr_auto]"
                >
                  <div>
                    <Label className="text-[11px]">Nama</Label>
                    <Input
                      data-testid={`form-variant-name-${i}`}
                      placeholder="contoh: S / Merah / 500ml"
                      value={v.name}
                      onChange={(e) => updateVariant(i, "name", e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-[11px]">Harga Jual (Rp)</Label>
                    <Input
                      data-testid={`form-variant-price-${i}`}
                      type="number"
                      min="0"
                      value={v.price}
                      onChange={(e) => updateVariant(i, "price", e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-[11px]">
                      Harga Asli (Rp){vp > 0 ? ` · diskon ${vp}%` : ""}
                    </Label>
                    <Input
                      data-testid={`form-variant-original-${i}`}
                      type="number"
                      min="0"
                      placeholder="opsional"
                      value={v.original_price}
                      onChange={(e) => updateVariant(i, "original_price", e.target.value)}
                    />
                  </div>
                  <div>
                    <Label className="text-[11px]">Stok</Label>
                    <Input
                      data-testid={`form-variant-stock-${i}`}
                      type="number"
                      min="0"
                      value={v.stock}
                      onChange={(e) => updateVariant(i, "stock", e.target.value)}
                    />
                  </div>
                  <Button
                    type="button"
                    data-testid={`remove-variant-${i}`}
                    variant="ghost"
                    size="sm"
                    onClick={() => removeVariant(i)}
                    className="h-9"
                  >
                    <Trash2 className="h-4 w-4 text-brand-ink" />
                  </Button>
                </div>
              );
            })}
          </div>

          <Button
            type="button"
            data-testid="add-variant-btn"
            onClick={addVariant}
            variant="outline"
            size="sm"
            className="mt-3 rounded-full"
          >
            <Plus className="h-3.5 w-3.5 mr-1" /> Tambah Varian
          </Button>
        </div>
      </div>
      <DialogFooter>
        <Button data-testid="form-product-submit" type="submit" className="rounded-full bg-brand hover:bg-brand-hover text-white">
          {initial ? "Simpan Perubahan" : "Tambah Produk"}
        </Button>
      </DialogFooter>
    </form>
  );
}
