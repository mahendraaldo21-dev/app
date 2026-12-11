import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Star } from "lucide-react";
import { toast } from "sonner";

/** Read-only 1-5 star row. */
export function StarDisplay({ rating = 5, size = "sm" }) {
  const val = Math.round(Number(rating) || 0);
  const cls = size === "md" ? "h-4 w-4" : "h-3.5 w-3.5";
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`Rating ${rating} dari 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`${cls} ${
            n <= val ? "text-gold-ink fill-gold-ink" : "text-muted-foreground"
          }`}
          strokeWidth={1.5}
        />
      ))}
    </span>
  );
}

/** Interactive 1-5 star rating selector. */
export function StarPicker({ value = 5, onChange }) {
  return (
    <div className="inline-flex items-center gap-1" role="radiogroup" aria-label="Pilih bintang">
      {[1, 2, 3, 4, 5].map((n) => {
        const active = n <= value;
        return (
          <button
            key={n}
            type="button"
            data-testid={`star-pick-${n}`}
            onClick={() => onChange(n)}
            aria-label={`${n} bintang`}
            className="p-1 rounded-md hover:bg-muted transition-colors"
          >
            <Star
              className={`h-6 w-6 ${
                active ? "text-gold-ink fill-gold-ink" : "text-muted-foreground"
              }`}
              strokeWidth={1.5}
            />
          </button>
        );
      })}
      <span className="ml-2 text-xs text-muted-foreground font-medium">{value}/5</span>
    </div>
  );
}

/**
 * Shared verified review form (verified by completed order code LL-...).
 * - On ProductDetailPage: productId is fixed, user types orderCode.
 * - On OrderTrackPage: fixedOrderCode is locked, user selects product from list.
 */
export function VerifiedReviewForm({
  productId = "",
  products = null,
  reviewedProductIds = [],
  fixedOrderCode = "",
  defaultName = "",
  onSuccess,
}) {
  const [selectedProductId, setSelectedProductId] = useState(productId);
  const [orderCode, setOrderCode] = useState(fixedOrderCode);
  const [reviewerName, setReviewerName] = useState(defaultName);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (productId) setSelectedProductId(productId);
  }, [productId]);

  useEffect(() => {
    if (fixedOrderCode) setOrderCode(fixedOrderCode);
  }, [fixedOrderCode]);

  useEffect(() => {
    if (defaultName && !reviewerName) setReviewerName(defaultName);
  }, [defaultName, reviewerName]);

  const targetProductId = productId || selectedProductId;
  const alreadyReviewed = Boolean(
    targetProductId && reviewedProductIds.includes(targetProductId)
  );

  const submit = async (e) => {
    e.preventDefault();
    if (!targetProductId) {
      toast.error("Pilih produk yang mau diulas dulu");
      return;
    }
    if (!orderCode.trim()) {
      toast.error("Masukkan kode pesananmu dulu (contoh: LL-7K4P9X2M)");
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post("/reviews", {
        product_id: targetProductId,
        order_code: orderCode.trim().toUpperCase(),
        reviewer_name: reviewerName.trim(),
        rating,
        comment: comment.trim(),
      });
      toast.success("Terima kasih! Ulasanmu sudah tampil.");
      setComment("");
      setRating(5);
      if (onSuccess) onSuccess(res.data);
    } catch (err) {
      const d = err?.response?.data?.detail;
      toast.error(typeof d === "string" ? d : "Gagal mengirim ulasan");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {Array.isArray(products) && (
        <div>
          <Label>Pilih Produk yang Dibeli</Label>
          <Select value={selectedProductId} onValueChange={setSelectedProductId}>
            <SelectTrigger data-testid="review-product-select" className="mt-1 bg-card">
              <SelectValue placeholder="Pilih nama barang" />
            </SelectTrigger>
            <SelectContent>
              {products.map((p) => {
                const done = reviewedProductIds.includes(p.id);
                return (
                  <SelectItem key={p.id} value={p.id} disabled={done}>
                    {p.name}
                    {done ? " (sudah diulas)" : ""}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>
      )}

      {!fixedOrderCode && (
        <div>
          <Label>Kode Pesanan (dari WhatsApp)</Label>
          <Input
            data-testid="review-order-code-input"
            placeholder="Contoh: LL-7K4P9X2M"
            value={orderCode}
            onChange={(e) => setOrderCode(e.target.value.toUpperCase())}
            required
            className="mt-1 bg-card font-mono uppercase"
          />
          <p className="mt-1 text-[11px] text-muted-foreground">
            Hanya pesanan yang sudah berstatus <strong>Selesai</strong> yang bisa mengirim ulasan.
          </p>
        </div>
      )}

      <div className="grid sm:grid-cols-2 gap-3 items-start">
        <div>
          <Label>Nama (opsional)</Label>
          <Input
            data-testid="review-name-input"
            placeholder="Contoh: Budi"
            value={reviewerName}
            onChange={(e) => setReviewerName(e.target.value)}
            maxLength={60}
            className="mt-1 bg-card"
          />
        </div>
        <div>
          <Label className="block mb-1.5">Penilaian</Label>
          <StarPicker value={rating} onChange={setRating} />
        </div>
      </div>

      <div>
        <Label>Ulasanmu</Label>
        <Textarea
          data-testid="review-comment-input"
          rows={3}
          placeholder="Ceritakan kualitas barang, pengemasan, atau pelayanannya…"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          maxLength={800}
          required
          className="mt-1 bg-card"
        />
      </div>

      <Button
        type="submit"
        data-testid="review-submit-btn"
        disabled={submitting || alreadyReviewed}
        className="rounded-[10px] bg-brand hover:bg-brand-hover text-white"
      >
        {submitting
          ? "Mengirim…"
          : alreadyReviewed
          ? "Sudah diulas untuk pesanan ini"
          : "Kirim Ulasan"}
      </Button>
    </form>
  );
}
