import React, { useEffect, useState } from "react";
import { resolveImageUrl } from "@/lib/api";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from "lucide-react";

/** Return deduplicated, non-empty product image URLs (up to 2). */
export const getProductImages = (product) =>
  [product?.image_url, product?.image_url_2]
    .map((url) => (typeof url === "string" ? url.trim() : ""))
    .filter((url, idx, arr) => Boolean(url) && arr.indexOf(url) === idx);

/** Lightbox modal for inspecting up to 2 product images with close-up zoom. */
export default function ImageZoomDialog({ state, onClose }) {
  const images = state ? getProductImages(state.product) : [];
  const [index, setIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    setIndex(state?.index ?? 0);
    setZoomed(false);
  }, [state]);

  useEffect(() => {
    if (!state || images.length <= 1) return;
    const onKeyDown = (e) => {
      if (e.key === "ArrowLeft") {
        setIndex((i) => (i - 1 + images.length) % images.length);
        setZoomed(false);
      } else if (e.key === "ArrowRight") {
        setIndex((i) => (i + 1) % images.length);
        setZoomed(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [state, images.length]);

  if (!state || images.length === 0) return null;

  const { product } = state;
  const safeIndex = Math.min(index, images.length - 1);
  const currentUrl = resolveImageUrl(images[safeIndex]);

  const prev = () => {
    setIndex((i) => (i - 1 + images.length) % images.length);
    setZoomed(false);
  };

  const next = () => {
    setIndex((i) => (i + 1) % images.length);
    setZoomed(false);
  };

  return (
    <Dialog open={!!state} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        data-testid="image-zoom-dialog"
        className="max-w-3xl w-[95vw] p-4 sm:p-6 rounded-2xl border-[#1F1B16]/10 bg-white text-[#1F1B16]"
      >
        <DialogHeader className="pr-8">
          <DialogTitle className="font-heading text-[18px] font-medium text-[#1F1B16] line-clamp-1">
            {product.name}
          </DialogTitle>
          <DialogDescription className="text-[13px] text-[#7B7266]">
            {product.category || "Katalog Toko Lawanglimo"}
            {images.length > 1 ? ` · Gambar ${safeIndex + 1} dari ${images.length}` : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="relative rounded-xl bg-[#F3F1EC] overflow-hidden">
          <div
            className={`w-full h-[58vh] sm:h-[65vh] ${
              zoomed
                ? "overflow-auto p-3 sm:p-4"
                : "overflow-hidden flex items-center justify-center p-2 sm:p-4"
            }`}
          >
            <img
              src={currentUrl}
              alt={`${product.name} (${safeIndex + 1})`}
              onClick={() => setZoomed((z) => !z)}
              className={`rounded-lg select-none transition-all duration-200 ${
                zoomed
                  ? "w-[175%] max-w-none h-auto mx-auto cursor-zoom-out"
                  : "max-h-full max-w-full object-contain cursor-zoom-in"
              }`}
            />
          </div>

          <button
            type="button"
            data-testid="zoom-toggle-btn"
            onClick={() => setZoomed((z) => !z)}
            aria-label={zoomed ? "Perkecil gambar" : "Perbesar gambar lebih dekat"}
            className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-[#1F1B16]/75 hover:bg-[#1F1B16] text-white text-[12px] font-medium px-3 py-1.5 transition-colors"
          >
            {zoomed ? (
              <>
                <ZoomOut className="h-3.5 w-3.5" />
                Normal
              </>
            ) : (
              <>
                <ZoomIn className="h-3.5 w-3.5" />
                Zoom
              </>
            )}
          </button>

          {images.length > 1 && (
            <>
              <button
                type="button"
                data-testid="zoom-prev-btn"
                onClick={prev}
                aria-label="Gambar sebelumnya"
                className="absolute left-3 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/90 hover:bg-white text-[#1F1B16] shadow-sm border border-[#1F1B16]/10 transition-colors"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                data-testid="zoom-next-btn"
                onClick={next}
                aria-label="Gambar berikutnya"
                className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/90 hover:bg-white text-[#1F1B16] shadow-sm border border-[#1F1B16]/10 transition-colors"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}
        </div>

        {images.length > 1 && (
          <div className="flex items-center justify-center gap-2.5 pt-1">
            {images.map((img, idx) => (
              <button
                key={idx}
                type="button"
                data-testid={`zoom-thumb-${idx}`}
                onClick={() => {
                  setIndex(idx);
                  setZoomed(false);
                }}
                aria-label={`Pilih gambar ${idx + 1}`}
                className={`w-14 h-14 rounded-lg overflow-hidden border-2 transition-all ${
                  idx === safeIndex
                    ? "border-[#1E3A8A] ring-2 ring-[#1E3A8A]/20"
                    : "border-transparent opacity-65 hover:opacity-100"
                }`}
              >
                <img
                  src={resolveImageUrl(img)}
                  alt={`${product.name} thumbnail ${idx + 1}`}
                  className="w-full h-full object-cover"
                />
              </button>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
