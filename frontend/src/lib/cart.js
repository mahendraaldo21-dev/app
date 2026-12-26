import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

const CartContext = createContext(null);

const STORAGE_KEY = "ll_cart_v1";

const loadInitial = () => {
  try {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem(STORAGE_KEY) : null;
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
};

// Compose unique cart-line id from product id + variant name (if any)
const lineId = (productId, variantName) => (variantName ? `${productId}::${variantName}` : productId);

export const CartProvider = ({ children }) => {
  const [items, setItems] = useState(loadInitial);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch (e) {
      // ignore
    }
  }, [items]);

  const addItem = (product, qty = 1, variant = null) => {
    // variant: { name, price, stock } | null
    const price = variant ? variant.price : product.price;
    const variantName = variant ? variant.name : null;
    const id = lineId(product.id, variantName);
    setItems((prev) => {
      const idx = prev.findIndex((p) => p.id === id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = {
          ...next[idx],
          no_code_discount: !!product.no_code_discount,
          price,
          image_url: product.image_url || "",
          image_url_2: product.image_url_2 || "",
          qty: next[idx].qty + qty,
        };
        return next;
      }
      return [
        ...prev,
        {
          id,
          product_id: product.id,
          no_code_discount: !!product.no_code_discount,
          name: product.name,
          variant_name: variantName,
          variant_label: product.variant_label || null,
          price,
          image_url: product.image_url || "",
          image_url_2: product.image_url_2 || "",
          qty,
        },
      ];
    });
  };

  const updateQty = (id, qty) => {
    setItems((prev) =>
      prev.map((p) => (p.id === id ? { ...p, qty: Math.max(0, qty) } : p)).filter((p) => p.qty > 0),
    );
  };

  const removeItem = (id) => {
    setItems((prev) => prev.filter((p) => p.id !== id));
  };

  const clearCart = () => setItems([]);

  const syncProducts = useCallback((products) => {
    if (!Array.isArray(products) || products.length === 0) return;
    const byId = new Map(products.map((p) => [p.id, p]));
    setItems((prev) => {
      let changed = false;
      const next = prev.map((it) => {
        const pid = it.product_id || String(it.id).split("::")[0];
        const prod = byId.get(pid);
        if (!prod) return it;
        const nextImg1 = prod.image_url || "";
        const nextImg2 = prod.image_url_2 || "";
        const current = it.variant_name
          ? (prod.variants || []).find((v) => v.name === it.variant_name)
          : prod;
        const price = current?.price ?? it.price;
        if (
          it.price === price &&
          it.name === prod.name &&
          it.no_code_discount === !!prod.no_code_discount &&
          (it.image_url || "") === nextImg1 &&
          (it.image_url_2 || "") === nextImg2
        ) {
          return it;
        }
        changed = true;
        return {
          ...it,
          price,
          name: prod.name,
          product_id: pid,
          no_code_discount: !!prod.no_code_discount,
          image_url: nextImg1,
          image_url_2: nextImg2,
        };
      });
      return changed ? next : prev;
    });
  }, []);

  const subtotal = items.reduce((s, p) => s + p.price * p.qty, 0);
  const count = items.reduce((s, p) => s + p.qty, 0);

  return (
    <CartContext.Provider
      value={{ items, addItem, updateQty, removeItem, clearCart, syncProducts, subtotal, count }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
};
