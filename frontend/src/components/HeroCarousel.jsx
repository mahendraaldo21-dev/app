import React, { useEffect, useState } from "react";
import useEmblaCarousel from "embla-carousel-react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { api, resolveImageUrl } from "@/lib/api";

export default function HeroCarousel() {
  const [images, setImages] = useState([]);
  const [failedImages, setFailedImages] = useState([]);
  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: true });
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    let active = true;
    api.get("/slides").then(({ data }) => {
      if (active && Array.isArray(data?.images)) {
        const urls = data.images.filter((src) => typeof src === "string" && src.trim())
          .map((src) => resolveImageUrl(src.trim()));
        setImages([...new Set(urls)]);
      }
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!emblaApi) return;
    const onSelect = () => setSelectedIndex(emblaApi.selectedScrollSnap());
    emblaApi.on("select", onSelect).on("reInit", onSelect);
    onSelect();
    return () => { emblaApi.off("select", onSelect).off("reInit", onSelect); };
  }, [emblaApi]);

  const slides = images.filter((src) => !failedImages.includes(src));
  if (!slides.length) return null;

  return (
    <section data-testid="hero-carousel" className="store-promo" aria-label="Foto promo Lawanglimo">
      <div className="store-promo-viewport" ref={emblaRef}>
        <div className="flex touch-pan-y">
          {slides.map((src, i) => (
            <div key={src} className="store-promo-slide">
              <img src={src} alt={`Promo Lawanglimo ${i + 1}`}
                loading={i === 0 ? "eager" : "lazy"}
                fetchPriority={i === 0 ? "high" : "low"}
                onError={() => setFailedImages((current) => [...current, src])} />
            </div>
          ))}
        </div>
      </div>

      {slides.length > 1 && (
        <div className="store-promo-controls" role="group" aria-label="Navigasi promo">
          <button type="button" className="store-promo-arrow" onClick={() => emblaApi?.scrollPrev()} aria-label="Promo sebelumnya">
            <ChevronLeft size={19} aria-hidden="true" />
          </button>
          {slides.map((src, i) => (
            <button key={src} type="button" className="store-promo-dot" onClick={() => emblaApi?.scrollTo(i)}
              data-testid={`carousel-dot-${i}`} aria-label={`Lihat promo ${i + 1}`}
              aria-pressed={i === selectedIndex} />
          ))}
          <button type="button" className="store-promo-arrow" onClick={() => emblaApi?.scrollNext()} aria-label="Promo berikutnya">
            <ChevronRight size={19} aria-hidden="true" />
          </button>
        </div>
      )}
    </section>
  );
}
