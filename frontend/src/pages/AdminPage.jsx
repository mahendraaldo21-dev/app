import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, formatRupiah, resolveImageUrl } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Plus, Pencil, Trash2, LogOut, Upload, ImageIcon, ShieldCheck, MapPin, BadgePercent, KeyRound, Copy, Check, Pin } from "lucide-react";
import { toast } from "sonner";
import OrdersTab from "@/components/OrdersTab";
import CouponsManager from "@/components/CouponsManager";
import MembersManager from "@/components/MembersManager";
import Counter from "@/components/Counter";
import { AdminCounter } from "@/components/OfflineAffiliate";
import RewardsManager from "@/components/RewardsManager";
import ReviewsManager from "@/components/ReviewsManager";
import ProductFormV2 from "@/components/ProductFormV2";

export default function AdminPage() {
  const navigate = useNavigate();
  const [cashier,setCashier]=useState(false);
  const [authed, setAuthed] = useState(false);
  const [username, setUsername] = useState("");

  useEffect(() => {
    const token = localStorage.getItem("ll_token");
    if (!token) {
      navigate("/admin/login");
      return;
    }
    api.get("/auth/me")
      .then((r) => { setUsername(r.data.username); setCashier(r.data.role==="cashier"); setAuthed(true); })
      .catch(() => {
        localStorage.removeItem("ll_token");
        navigate("/admin/login");
      });
  }, [navigate]);

  const logout = () => {
    localStorage.removeItem("ll_token");
    localStorage.removeItem("ll_username");
    navigate("/admin/login");
  };

  if (!authed) return null;

  return (
    <div data-testid="admin-page" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="page-banner flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs uppercase tracking-widest text-muted-foreground inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-brand-ink" />
            {cashier?"Kasir":"Panel Admin"}
          </div>
          <h1 className="font-heading text-3xl sm:text-4xl font-semibold tracking-tight mt-1">
            Halo, {username}
          </h1>
        </div>
        <Button
          data-testid="admin-logout-btn"
          variant="outline"
          onClick={logout}
          className="rounded-full"
        >
          <LogOut className="h-4 w-4 mr-2" /> Keluar
        </Button>
      </div>

      {cashier?<div className="mt-6"><Counter/></div>:<Tabs defaultValue="products" className="mt-8">
        <TabsList className="admin-tabs bg-muted rounded-xl p-1">
          <TabsTrigger data-testid="tab-products" value="products" className="rounded-full">Produk</TabsTrigger>
          <TabsTrigger data-testid="tab-cashier" value="cashier" className="rounded-full">Kasir</TabsTrigger>
          <TabsTrigger data-testid="tab-points" value="points" className="rounded-full">Poin &amp; hadiah</TabsTrigger>
          <TabsTrigger data-testid="tab-orders" value="orders" className="rounded-full">Pesanan</TabsTrigger>
          <TabsTrigger data-testid="tab-reviews" value="reviews" className="rounded-full">Ulasan</TabsTrigger>
          <TabsTrigger data-testid="tab-categories" value="categories" className="rounded-full">Kategori</TabsTrigger>
          <TabsTrigger data-testid="tab-coupons" value="coupons" className="rounded-full">Kupon</TabsTrigger>
          <TabsTrigger data-testid="tab-slides" value="slides" className="rounded-full">Slider</TabsTrigger>
          <TabsTrigger data-testid="tab-maps" value="maps" className="rounded-full">Lokasi</TabsTrigger>
          <TabsTrigger data-testid="tab-settings" value="settings" className="rounded-full">Akun</TabsTrigger>
          <TabsTrigger data-testid="tab-members" value="members" className="rounded-full">Member</TabsTrigger>
        </TabsList>

        <TabsContent value="products" className="mt-6"><ProductsTab /></TabsContent>
        <TabsContent value="cashier" className="mt-6"><AdminCounter/></TabsContent>
        <TabsContent value="points" className="mt-6"><RewardsManager/></TabsContent>
        <TabsContent value="orders" className="mt-6"><OrdersTab /></TabsContent>
        <TabsContent value="reviews" className="mt-6"><ReviewsManager /></TabsContent>
        <TabsContent value="categories" className="mt-6"><CategoriesTab /></TabsContent>
        <TabsContent value="coupons" className="mt-6"><CouponsManager /></TabsContent>
        <TabsContent value="slides" className="mt-6"><SlidesTab /></TabsContent>
        <TabsContent value="maps" className="mt-6"><MapsTab /></TabsContent>
        <TabsContent value="settings" className="mt-6"><AccountTab onUsernameChange={setUsername} /></TabsContent>
        <TabsContent value="members" className="mt-6"><MembersManager /></TabsContent>
      </Tabs>}
    </div>
  );
}

// ===== Products Tab =====
function ProductsTab() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [query,setQuery] = useState("");
  const [blockedOnly,setBlockedOnly] = useState(false);
  const [savingIds,setSavingIds] = useState({});
  const displayed = products.filter(p => (!blockedOnly || p.no_code_discount) &&
    [p.name,p.category].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const changeEligibility = async (p, excluded) => {
    setSavingIds(ids=>({...ids,[p.id]:true}));
    try {
      const {data} = await api.patch(`/products/${p.id}/code-eligibility`, {no_code_discount:excluded});
      setProducts(prev=>prev.map(x=>x.id===p.id ? {...x, ...data} : x));
      toast.success(p.name + (excluded ? " · Kode tidak berlaku" : " · Kode bisa dipakai"));
    } catch {
      toast.error("Pengaturan belum terkonfirmasi. Muat ulang untuk memeriksa produk.");
    } finally {
      setSavingIds(ids=>({...ids,[p.id]:false}));
    }
  };
  const [openForm, setOpenForm] = useState(false);
  const [editing, setEditing] = useState(null);

  const load = () => {
    api.get("/admin/products").then((r) => setProducts(r.data || []));
    api.get("/categories").then((r) => setCategories(r.data || []));
  };
  useEffect(() => { load(); }, []);

  const remove = async (id) => {
    if (!window.confirm("Hapus produk ini?")) return;
    await api.delete(`/products/${id}`);
    toast.success("Produk dihapus");
    load();
  };

  const togglePin = async (p) => {
    try {
      const res = await api.patch(`/products/${p.id}/pin`, { is_pinned: !p.is_pinned });
      toast.success(res.data?.is_pinned ? "Produk disematkan (Rekomendasi)" : "Pin produk dilepas");
      load();
    } catch {
      toast.error("Gagal mengubah status pin");
    }
  };

  return (
    <div className="bg-card rounded-3xl border border-border soft-shadow p-6">
      <div className="flex items-center justify-between">
        <h2 className="font-heading text-xl font-semibold">Daftar Produk</h2>
        <Dialog open={openForm} onOpenChange={(o) => { setOpenForm(o); if (!o) setEditing(null); }}>
          <DialogTrigger asChild>
            <Button data-testid="add-product-btn" className="rounded-full bg-brand hover:bg-brand-hover text-white">
              <Plus className="h-4 w-4 mr-1" /> Tambah Produk
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editing ? "Edit Produk" : "Tambah Produk"}</DialogTitle>
              <DialogDescription>
                Atur harga promo dan izin penggunaan kode secara terpisah.
              </DialogDescription>
            </DialogHeader>
            <ProductFormV2
              initial={editing}
              categories={categories}
              onDone={() => { setOpenForm(false); setEditing(null); load(); }}
            />
          </DialogContent>
        </Dialog>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Input className="sm:max-w-sm rounded-full" aria-label="Cari nama atau kategori" data-testid="filter-product-name"
          value={query} onChange={e=>setQuery(e.target.value)} placeholder="Cari nama atau kategori barang" />
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input type="checkbox" checked={blockedOnly} onChange={e=>setBlockedOnly(e.target.checked)}
            className="h-4 w-4 accent-blue-900" /> Hanya yang tidak bisa didiskon pakai kode
        </label>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Centang di bawah nama produk untuk mematikan kupon dan komisi affiliate. Perubahan langsung tersimpan. Harga promo tetap berlaku.</p>
      <div className="mt-4 overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Gambar</TableHead>
              <TableHead>Nama</TableHead>
              <TableHead>Kategori</TableHead>
              <TableHead>Harga</TableHead>
              <TableHead>Stok</TableHead>
              <TableHead>Varian</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {displayed.length === 0 && (
              <TableRow><TableCell colSpan={7} className="text-center py-10 text-muted-foreground">Tidak ada produk yang cocok.</TableCell></TableRow>
            )}
            {displayed.map((p) => (
              <TableRow key={p.id} data-testid={`admin-product-row-${p.id}`}>
                <TableCell>
                  <div className="w-12 h-12 rounded-lg bg-muted overflow-hidden">
                    {p.image_url ? <img src={resolveImageUrl(p.image_url)} alt={p.name} className="w-full h-full object-cover" /> : null}
                  </div>
                </TableCell>
                <TableCell className="font-medium">
                  <div className="flex flex-wrap items-center gap-2">
                    <span>{p.name}</span>
                    {p.is_pinned && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-[11px] font-medium text-brand-ink">
                        <Pin className="h-3 w-3" />
                        Rekomendasi
                      </span>
                    )}
                  </div>
                  <label className="mt-1 inline-flex items-center gap-2 cursor-pointer text-xs font-normal text-muted-foreground min-w-[175px] py-1">
                    <input type="checkbox" checked={!!p.no_code_discount}
                      data-testid={`block-code-${p.id}`} disabled={!!savingIds[p.id]}
                      onChange={e=>changeEligibility(p,e.target.checked)} className="h-4 w-4 shrink-0 accent-blue-900" />
                    <span className={p.no_code_discount ? "text-gold-ink font-medium" : ""}>Tidak bisa didiskon pakai kode</span>
                  </label>
                </TableCell>
                <TableCell>{p.category || "-"}</TableCell>
                <TableCell>{formatRupiah(p.price)}</TableCell>
                <TableCell>{p.stock ?? 0}</TableCell>
                <TableCell>
                  {Array.isArray(p.variants) && p.variants.length > 0
                    ? `${p.variants.length} · ${p.variant_label || "varian"}`
                    : "-"}
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    data-testid={`pin-product-${p.id}`}
                    size="sm"
                    variant="ghost"
                    onClick={() => togglePin(p)}
                    title={p.is_pinned ? "Lepas pin rekomendasi" : "Sematkan di atas (Rekomendasi)"}
                    aria-label={p.is_pinned ? `Lepas pin ${p.name}` : `Pin ${p.name}`}
                    className={p.is_pinned ? "text-brand-ink bg-accent/70 hover:bg-accent" : "text-muted-foreground"}
                  >
                    <Pin className={`h-4 w-4 ${p.is_pinned ? "fill-current" : ""}`} />
                  </Button>
                  <Button
                    disabled={!!savingIds[p.id]} data-testid={`edit-product-${p.id}`}
                    size="sm" variant="ghost"
                    onClick={() => { setEditing(p); setOpenForm(true); }}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    data-testid={`delete-product-${p.id}`}
                    size="sm" variant="ghost"
                    onClick={() => remove(p.id)}
                  >
                    <Trash2 className="h-4 w-4 text-brand-ink" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function ProductForm({ initial, categories, onDone }) {
  const [form, setForm] = useState({
    name: initial?.name || "",
    description: initial?.description || "",
    price: initial?.price || 0,
    category: initial?.category || "",
    image_url: initial?.image_url || "",
    stock: initial?.stock ?? 0,
    variant_label: initial?.variant_label || "",
    variants: Array.isArray(initial?.variants) ? initial.variants : [],
  });
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);

  const change = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const addVariant = () =>
    setForm((f) => ({
      ...f,
      variants: [...f.variants, { name: "", price: f.price || 0, stock: 0 }],
    }));

  const updateVariant = (i, k, v) =>
    setForm((f) => {
      const next = [...f.variants];
      next[i] = { ...next[i], [k]: v };
      return { ...f, variants: next };
    });

  const removeVariant = (i) =>
    setForm((f) => ({ ...f, variants: f.variants.filter((_, idx) => idx !== i) }));

  const upload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await api.post("/upload", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      change("image_url", res.data.url);
      toast.success("Gambar berhasil diunggah");
    } catch (err) {
      toast.error("Gagal mengunggah gambar");
    } finally {
      setUploading(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    // Validate variants
    const cleaned = form.variants
      .filter((v) => (v.name || "").trim() !== "")
      .map((v) => ({
        name: v.name.trim(),
        price: parseFloat(v.price) || 0,
        stock: parseInt(v.stock, 10) || 0,
      }));
    if (cleaned.length > 0 && !form.variant_label.trim()) {
      toast.error("Isi label varian dulu (contoh: Ukuran, Warna)");
      return;
    }
    // Ensure unique variant names
    const names = cleaned.map((v) => v.name.toLowerCase());
    if (new Set(names).size !== names.length) {
      toast.error("Nama varian tidak boleh duplikat");
      return;
    }
    const payload = {
      name: form.name,
      description: form.description,
      price: parseFloat(form.price) || 0,
      category: form.category,
      image_url: form.image_url,
      stock: parseInt(form.stock, 10) || 0,
      variant_label: cleaned.length > 0 ? form.variant_label.trim() : "",
      variants: cleaned,
    };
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
      toast.error(err.response?.data?.detail || "Gagal menyimpan");
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <Label>Nama Barang</Label>
          <Input data-testid="form-product-name" value={form.name} onChange={(e) => change("name", e.target.value)} required className="mt-1" />
        </div>
        <div>
          <Label>Harga (Rp)</Label>
          <Input data-testid="form-product-price" type="number" min="0" value={form.price} onChange={(e) => change("price", e.target.value)} required className="mt-1" />
        </div>
        <div>
          <Label>Stok</Label>
          <Input data-testid="form-product-stock" type="number" min="0" value={form.stock} onChange={(e) => change("stock", e.target.value)} className="mt-1" />
        </div>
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
          <Label>Gambar Produk</Label>
          <div className="mt-2 flex items-center gap-3">
            <div className="w-20 h-20 rounded-lg bg-muted overflow-hidden flex items-center justify-center">
              {form.image_url ? (
                <img src={resolveImageUrl(form.image_url)} alt="preview" className="w-full h-full object-cover" />
              ) : (
                <ImageIcon className="h-6 w-6 text-muted-foreground/50" />
              )}
            </div>
            <input ref={fileRef} type="file" accept="image/*" onChange={upload} className="hidden" data-testid="form-product-image-input" />
            <Button type="button" variant="outline" onClick={() => fileRef.current?.click()} disabled={uploading} className="rounded-full">
              <Upload className="h-4 w-4 mr-2" />
              {uploading ? "Mengunggah…" : "Unggah Gambar"}
            </Button>
          </div>
        </div>

        {/* Variants section */}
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

          {form.variants.length > 0 && (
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

          <div className="mt-3 space-y-2">
            {form.variants.map((v, i) => (
              <div
                key={i}
                data-testid={`variant-row-${i}`}
                className="grid grid-cols-[1.5fr_1fr_0.8fr_auto] gap-2 items-end"
              >
                <div>
                  {i === 0 && <Label className="text-[11px]">Nama</Label>}
                  <Input
                    data-testid={`form-variant-name-${i}`}
                    placeholder="contoh: S / Merah / 500ml"
                    value={v.name}
                    onChange={(e) => updateVariant(i, "name", e.target.value)}
                  />
                </div>
                <div>
                  {i === 0 && <Label className="text-[11px]">Harga (Rp)</Label>}
                  <Input
                    data-testid={`form-variant-price-${i}`}
                    type="number"
                    min="0"
                    value={v.price}
                    onChange={(e) => updateVariant(i, "price", e.target.value)}
                  />
                </div>
                <div>
                  {i === 0 && <Label className="text-[11px]">Stok</Label>}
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
            ))}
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

// ===== Categories Tab =====
function CategoriesTab() {
  const [cats, setCats] = useState([]);
  const [name, setName] = useState("");

  const load = () => api.get("/categories").then((r) => setCats(r.data || []));
  useEffect(() => { load(); }, []);

  const add = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await api.post("/categories", { name: name.trim() });
      setName("");
      load();
      toast.success("Kategori ditambahkan");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Gagal");
    }
  };

  const remove = async (id) => {
    await api.delete(`/categories/${id}`);
    load();
    toast.success("Kategori dihapus");
  };

  return (
    <div className="bg-card rounded-3xl border border-border soft-shadow p-6 max-w-2xl">
      <h2 className="font-heading text-xl font-semibold">Kategori Barang</h2>
      <form onSubmit={add} className="mt-4 flex gap-2">
        <Input data-testid="category-input" placeholder="Nama kategori baru" value={name} onChange={(e) => setName(e.target.value)} className="rounded-full bg-background border-border" />
        <Button data-testid="add-category-btn" type="submit" className="rounded-full bg-brand hover:bg-brand-hover text-white">
          <Plus className="h-4 w-4 mr-1" /> Tambah
        </Button>
      </form>
      <ul className="mt-6 space-y-2">
        {cats.length === 0 && <li className="text-sm text-muted-foreground">Belum ada kategori.</li>}
        {cats.map((c) => (
          <li key={c.id} data-testid={`category-${c.id}`} className="flex items-center justify-between bg-background rounded-full px-4 py-2">
            <span className="text-sm font-medium">{c.name}</span>
            <button onClick={() => remove(c.id)} data-testid={`delete-category-${c.id}`} className="text-muted-foreground hover:text-brand-ink">
              <Trash2 className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ===== Coupons Tab =====
function CouponsTab() {
  const [coupons, setCoupons] = useState([]);
  const [code, setCode] = useState("");
  const [percent, setPercent] = useState("");

  const load = () => api.get("/coupons").then((r) => setCoupons(r.data || []));
  useEffect(() => { load(); }, []);

  const add = async (e) => {
    e.preventDefault();
    if (!code.trim() || !percent) return;
    try {
      await api.post("/coupons", {
        code: code.trim().toUpperCase(),
        discount_percent: parseFloat(percent),
      });
      setCode("");
      setPercent("");
      load();
      toast.success("Kupon ditambahkan");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Gagal");
    }
  };

  const remove = async (id) => {
    if (!window.confirm("Hapus kupon ini?")) return;
    await api.delete(`/coupons/${id}`);
    load();
    toast.success("Kupon dihapus");
  };

  return (
    <div className="bg-card rounded-3xl border border-border soft-shadow p-6 max-w-3xl">
      <div className="flex items-center gap-2">
        <BadgePercent className="h-5 w-5 text-brand-ink" />
        <h2 className="font-heading text-xl font-semibold">Kupon Diskon</h2>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        Kupon berlaku untuk produk yang bisa didiskon pakai kode.
        Pembeli memasukkan kode di halaman keranjang.
      </p>

      <form onSubmit={add} className="mt-5 grid grid-cols-1 sm:grid-cols-[2fr_1fr_auto] gap-2 items-end">
        <div>
          <Label>Kode Kupon</Label>
          <Input
            data-testid="coupon-code-input"
            placeholder="contoh: HEMAT10"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            className="mt-1 rounded-full bg-background border-border"
            required
          />
        </div>
        <div>
          <Label>Persen Diskon (%)</Label>
          <Input
            data-testid="coupon-percent-input"
            type="number"
            min="1"
            max="100"
            placeholder="10"
            value={percent}
            onChange={(e) => setPercent(e.target.value)}
            className="mt-1 rounded-full bg-background border-border"
            required
          />
        </div>
        <Button
          data-testid="add-coupon-btn"
          type="submit"
          className="rounded-full bg-brand hover:bg-brand-hover text-white h-10"
        >
          <Plus className="h-4 w-4 mr-1" /> Tambah
        </Button>
      </form>

      <div className="mt-6 overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kode</TableHead>
              <TableHead>Diskon</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {coupons.length === 0 && (
              <TableRow>
                <TableCell colSpan={3} className="text-center py-10 text-muted-foreground">
                  Belum ada kupon.
                </TableCell>
              </TableRow>
            )}
            {coupons.map((c) => (
              <TableRow key={c.id} data-testid={`coupon-row-${c.id}`}>
                <TableCell><code className="font-mono font-semibold">{c.code}</code></TableCell>
                <TableCell>{c.discount_percent}%</TableCell>
                <TableCell className="text-right">
                  <Button
                    data-testid={`delete-coupon-${c.id}`}
                    size="sm"
                    variant="ghost"
                    onClick={() => remove(c.id)}
                  >
                    <Trash2 className="h-4 w-4 text-brand-ink" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

// ===== Slides Tab =====
function SlidesTab() {
  const [images, setImages] = useState(["", "", ""]);
  const [uploading, setUploading] = useState(null);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const refs = [useRef(null), useRef(null), useRef(null)];

  useEffect(() => {
    let active = true;
    api.get("/slides").then(({ data }) => {
      if (!active) return;
      const saved = Array.isArray(data?.images) ? data.images : [];
      setImages(Array.from({ length: 3 }, (_, index) => saved[index] || ""));
      setReady(true);
    }).catch(() => {
      if (active) toast.error("Foto galeri belum bisa dimuat");
    });
    return () => { active = false; };
  }, []);

  const onUpload = async (idx, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(idx);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await api.post("/upload", fd, { headers: { "Content-Type": "multipart/form-data" } });
      setImages((current) => current.map((img, i) => i === idx ? res.data.url : img));
      toast.success(`Slide ${idx + 1} berhasil diunggah`);
    } catch {
      toast.error("Gagal mengunggah");
    } finally {
      e.target.value = "";
      setUploading(null);
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      await api.put("/slides", { images });
      toast.success("Slider tersimpan");
    } catch {
      toast.error("Gagal menyimpan");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-card rounded-3xl border border-border soft-shadow p-6">
      <h2 className="font-heading text-xl font-semibold">Foto Slider Beranda</h2>
      <p className="text-sm text-muted-foreground mt-1">Unggah hingga 3 foto untuk galeri beranda. Kosongkan semua slot dan simpan untuk menyembunyikan galeri.</p>
      <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
        {images.map((img, i) => (
          <div key={i} data-testid={`slide-slot-${i}`} className="rounded-2xl border border-border overflow-hidden bg-background">
            <div className="aspect-video bg-muted flex items-center justify-center">
              {img ? (
                <img src={resolveImageUrl(img)} alt={`slide ${i + 1}`} className="w-full h-full object-cover" />
              ) : (
                <ImageIcon className="h-8 w-8 text-muted-foreground/40" />
              )}
            </div>
            <div className="p-3">
              <input ref={refs[i]} type="file" accept="image/*" hidden onChange={(e) => onUpload(i, e)} data-testid={`slide-upload-input-${i}`} />
              <Button
                data-testid={`slide-upload-${i}`}
                onClick={() => refs[i].current?.click()}
                variant="outline"
                size="sm"
                disabled={!ready || saving || uploading !== null}
                className="w-full rounded-full"
              >
                <Upload className="h-3.5 w-3.5 mr-1" />
                {uploading === i ? "Mengunggah…" : img ? "Ganti foto" : "Unggah foto"}
              </Button>
              {img && (
                <Button type="button" variant="ghost" size="sm" className="mt-1 w-full text-danger-ink"
                  data-testid={`slide-remove-${i}`} disabled={!ready || saving || uploading !== null}
                  onClick={() => setImages((current) => current.map((src, index) => index === i ? "" : src))}>
                  Hapus foto
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-6 flex justify-end">
        <Button data-testid="save-slides-btn" disabled={!ready || saving || uploading !== null} onClick={save} className="rounded-full bg-brand hover:bg-brand-hover text-white">
          {saving ? "Menyimpan…" : "Simpan Slider"}
        </Button>
      </div>
    </div>
  );
}

// ===== Maps Tab =====
function MapsTab() {
  const [form, setForm] = useState({ embed_url: "", link_url: "" });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.get("/maps").then((r) => setForm({
      embed_url: r.data.embed_url || "",
      link_url: r.data.link_url || "",
    }));
  }, []);

  const extractEmbedSrc = (raw) => {
    // If user pastes the full <iframe ...> tag, extract the src attribute
    const m = raw.match(/src=["']([^"']+)["']/);
    return m ? m[1] : raw.trim();
  };

  const save = async () => {
    setLoading(true);
    try {
      const embed_url = extractEmbedSrc(form.embed_url);
      await api.put("/maps", { embed_url, link_url: form.link_url.trim() });
      setForm((f) => ({ ...f, embed_url }));
      toast.success("Lokasi maps tersimpan");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Gagal menyimpan");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-card rounded-3xl border border-border soft-shadow p-6 max-w-3xl">
      <div className="flex items-center gap-2">
        <MapPin className="h-5 w-5 text-brand-ink" />
        <h2 className="font-heading text-xl font-semibold">Lokasi Toko di Beranda</h2>
      </div>
      <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
        Ganti peta yang tampil di halaman utama. Ikuti langkah berikut:
      </p>
      <ol className="mt-3 text-sm text-muted-foreground list-decimal pl-5 space-y-1.5">
        <li>Buka <a href="https://maps.google.com" target="_blank" rel="noreferrer" className="text-brand-ink underline">maps.google.com</a> di browser komputer/HP.</li>
        <li>Cari nama toko atau alamat lengkap toko Anda.</li>
        <li>Klik tombol <strong>Bagikan</strong> (Share) → tab <strong>Sematkan peta</strong> (Embed a map).</li>
        <li>Salin <strong>seluruh tag <code>&lt;iframe …&gt;</code></strong> ATAU hanya bagian <code>src="…"</code>.</li>
        <li>Tempel di kolom <em>Embed URL</em> di bawah, lalu simpan.</li>
      </ol>

      <div className="mt-6 space-y-4">
        <div>
          <Label>Embed URL (atau paste seluruh kode iframe)</Label>
          <Textarea
            data-testid="maps-embed-input"
            rows={3}
            value={form.embed_url}
            onChange={(e) => setForm({ ...form, embed_url: e.target.value })}
            placeholder='<iframe src="https://www.google.com/maps/embed?pb=..." …></iframe>'
            className="mt-1 font-mono text-xs"
          />
          <p className="mt-1 text-[11px] text-muted-foreground">
            Sistem akan otomatis mengambil bagian <code>src</code> dari kode iframe yang Anda paste.
          </p>
        </div>
        <div>
          <Label>Link Google Maps (opsional, untuk tombol "Buka di Google Maps")</Label>
          <Input
            data-testid="maps-link-input"
            value={form.link_url}
            onChange={(e) => setForm({ ...form, link_url: e.target.value })}
            placeholder="https://maps.app.goo.gl/..."
            className="mt-1"
          />
        </div>
      </div>

      {form.embed_url && (
        <div className="mt-6">
          <Label>Pratinjau</Label>
          <div className="mt-2 aspect-video rounded-2xl border border-border overflow-hidden bg-muted">
            <iframe
              key={form.embed_url}
              title="Preview Maps"
              src={extractEmbedSrc(form.embed_url)}
              className="w-full h-full"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>
        </div>
      )}

      <div className="mt-6 flex justify-end">
        <Button
          data-testid="save-maps-btn"
          onClick={save}
          disabled={loading}
          className="rounded-full bg-brand hover:bg-brand-hover text-white"
        >
          {loading ? "Menyimpan…" : "Simpan Lokasi"}
        </Button>
      </div>
    </div>
  );
}

// ===== Account Tab =====
function AccountTab({ onUsernameChange }) {
  const [form, setForm] = useState({ current_password: "", new_username: "", new_password: "" });
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await api.post("/auth/change-credentials", form);
      localStorage.setItem("ll_token", res.data.token);
      localStorage.setItem("ll_username", res.data.username);
      onUsernameChange(res.data.username);
      toast.success("Kredensial berhasil diperbarui");
      setForm({ current_password: "", new_username: "", new_password: "" });
    } catch (err) {
      toast.error(err.response?.data?.detail || "Gagal memperbarui");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-xl">
      <div className="bg-card rounded-3xl border border-border soft-shadow p-6">
        <h2 className="font-heading text-xl font-semibold">Ganti Username / Password</h2>
        <form onSubmit={submit} className="mt-5 space-y-4">
          <div>
            <Label>Password Saat Ini</Label>
            <Input data-testid="acc-current-password" type="password" required value={form.current_password} onChange={(e) => setForm({ ...form, current_password: e.target.value })} className="mt-1" />
          </div>
          <div>
            <Label>Username Baru (opsional)</Label>
            <Input data-testid="acc-new-username" value={form.new_username} onChange={(e) => setForm({ ...form, new_username: e.target.value })} className="mt-1" />
          </div>
          <div>
            <Label>Password Baru (opsional)</Label>
            <Input data-testid="acc-new-password" type="password" value={form.new_password} onChange={(e) => setForm({ ...form, new_password: e.target.value })} className="mt-1" />
          </div>
          <Button data-testid="acc-submit" type="submit" disabled={loading} className="rounded-full bg-brand hover:bg-brand-hover text-white">
            {loading ? "Menyimpan…" : "Simpan Perubahan"}
          </Button>
        </form>
      </div>

      <RecoveryKeySection />
    </div>
  );
}

// ===== Recovery Key Section =====
function RecoveryKeySection() {
  const [status, setStatus] = useState(null); // {recovery_key_set}
  const [newKey, setNewKey] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);

  const loadStatus = () => {
    api.get("/auth/me").then((r) => setStatus(r.data)).catch(() => {});
  };
  useEffect(() => { loadStatus(); }, []);

  const generate = async () => {
    if (status?.recovery_key_set) {
      if (!window.confirm("Anda sudah punya kode pemulihan. Membuat baru akan menggantikannya. Lanjut?")) return;
    }
    setGenerating(true);
    try {
      const res = await api.post("/auth/generate-recovery");
      setNewKey(res.data.recovery_key);
      setCopied(false);
      loadStatus();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Gagal membuat kode");
    } finally {
      setGenerating(false);
    }
  };

  const copy = async () => {
    if (!newKey) return;
    try {
      await navigator.clipboard.writeText(newKey);
      setCopied(true);
      toast.success("Kode disalin ke clipboard");
    } catch {
      toast.error("Gagal menyalin");
    }
  };

  return (
    <div className="bg-card rounded-3xl border border-border soft-shadow p-6">
      <div className="flex items-center gap-2">
        <KeyRound className="h-5 w-5 text-brand-ink" />
        <h2 className="font-heading text-xl font-semibold">Kode Pemulihan</h2>
      </div>
      <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
        Kalau lupa password, gunakan kode pemulihan untuk reset password tanpa hubungi admin.
        Simpan kode ini <strong>di tempat aman</strong> (catatan HP, email pribadi). Kode hanya
        bisa dilihat <strong>satu kali</strong>.
      </p>

      <div className="mt-4">
        <div className="inline-flex items-center gap-2 text-xs">
          <span className="text-muted-foreground">Status:</span>
          {status?.recovery_key_set ? (
            <span className="inline-flex items-center gap-1 text-success-ink bg-success-soft px-2 py-0.5 rounded-full font-medium">
              <Check className="h-3 w-3" /> Aktif
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-muted-foreground bg-muted px-2 py-0.5 rounded-full font-medium">
              Belum diatur
            </span>
          )}
        </div>
      </div>

      {newKey && (
        <div data-testid="recovery-key-display" className="mt-5 rounded-2xl border-2 border-dashed border-brand/40 bg-background p-5">
          <div className="text-xs uppercase tracking-widest text-brand-ink font-semibold">Kode pemulihan baru Anda</div>
          <div className="mt-2 flex items-center gap-2 flex-wrap">
            <code className="font-mono text-lg sm:text-xl font-bold tracking-wider text-foreground select-all break-all">
              {newKey}
            </code>
            <Button
              data-testid="copy-recovery-btn"
              onClick={copy}
              variant="outline"
              size="sm"
              className="rounded-full"
            >
              {copied ? <Check className="h-3.5 w-3.5 mr-1" /> : <Copy className="h-3.5 w-3.5 mr-1" />}
              {copied ? "Tersalin" : "Salin"}
            </Button>
          </div>
          <p className="mt-3 text-xs text-brand-ink font-medium">
            ⚠️ Simpan SEKARANG. Setelah halaman ini ditutup, kode tidak bisa dilihat lagi.
          </p>
        </div>
      )}

      <Button
        data-testid="generate-recovery-btn"
        onClick={generate}
        disabled={generating}
        className="mt-5 rounded-full bg-strong hover:bg-strong-hover text-white"
      >
        <KeyRound className="h-4 w-4 mr-2" />
        {generating ? "Membuat…" : status?.recovery_key_set ? "Buat Kode Baru" : "Buat Kode Pemulihan"}
      </Button>
    </div>
  );
}
