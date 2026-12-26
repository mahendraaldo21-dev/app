import React from "react";
import { TicketX } from "lucide-react";

export default function CodeNotice({ product }) {
  if (!product?.no_code_discount) return null;
  return (
    <span
      className="inline-flex w-fit max-w-full items-center gap-1.5 rounded-md bg-gold-soft px-2 py-1 text-[11px] leading-tight font-medium text-gold-ink mt-2"
      data-testid={`no-code-${product.id || product.product_id}`}
      title="Kupon toko dan kode affiliate tidak berlaku. Harga promo tetap berlaku."
    >
      <TicketX size={14} className="shrink-0" aria-hidden="true" />
      Tidak bisa didiskon pakai kode
    </span>
  );
}
