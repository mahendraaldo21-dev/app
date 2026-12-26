import React, { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { MapPin, Menu, Moon, ShoppingBag, Sun, X } from "lucide-react";
import { useTheme } from "next-themes";
import { useCart } from "@/lib/cart";
import { STORE_INFO } from "@/lib/api";

const links = [
  ["/", "Beranda", "nav-home"],
  ["/shop", "Katalog", "nav-shop"],
  ["/cek-pesanan", "Cek pesanan", "nav-track"],
  ["/member", "Member", "nav-member"],
  ["/download", "Aplikasi", "nav-download"],
];

export default function Navbar() {
  const home = useLocation().pathname === "/";
  const [open, setOpen] = useState(false);
  const header = useRef(null);
  useEffect(() => {
    if (!open) return;
    const close = (event) => {
      if (event.key === "Escape" || !header.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  const { count } = useCart();
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  const themeLabel = dark ? "Aktifkan mode terang" : "Aktifkan mode gelap";

  return (
    <header ref={header} data-testid="navbar" className={home ? "ll3d ll3d-header" : "store-header"}>
      {!home && <div className="store-bar">
        <div className="store-wrap">
          <span><MapPin size={14} aria-hidden="true" /> Ambarawa, Jawa Tengah</span>
          <a href={`https://wa.me/${STORE_INFO.phone_wa}`} target="_blank" rel="noreferrer">Hubungi toko</a>
        </div>
      </div>}
      <div className={home ? "wrap head" : "store-wrap store-nav"}>
        <Link to="/" data-testid="nav-logo" onClick={() => setOpen(false)} className={home ? "brand" : "store-brand"}>
          <img src="/assets/logo.png" alt="" width={home ? 47 : 42} height={home ? 47 : 42} />
          <span>Lawanglimo</span>
        </Link>
        <nav aria-label="Navigasi utama" id={home ? "nav" : undefined} className={home ? (open ? "show" : "") : "store-nav-links"}>
          {links.map(([to, label, id]) => (
            <NavLink to={to} end={to === "/"} key={to} onClick={() => setOpen(false)} data-testid={id}>{label}</NavLink>
          ))}
        </nav>
        <div className={home ? "actions" : "store-nav-actions"}>
          <button type="button" id={home ? "theme" : undefined} className={home ? "round" : "store-theme"} data-testid="theme-toggle" title={themeLabel}
            aria-label={themeLabel} onClick={() => setTheme(dark ? "light" : "dark")}>
            {dark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
          </button>
          <Link to="/cart" data-testid="nav-cart" className={home ? "cart" : "store-cart"} onClick={() => setOpen(false)}
            aria-label={count ? `Keranjang, ${count} barang` : "Keranjang"}>
            <ShoppingBag size={18} aria-hidden="true" />
            <span className={home ? "cart-label" : "store-cart-label"}>Keranjang</span>
            {count > 0 && <span data-testid="cart-count" className="store-count">{count}</span>}
          </Link>
          {home && (
            <button type="button" id="menu" aria-controls="nav" aria-expanded={open}
              aria-label={open ? "Tutup menu" : "Menu"} onClick={() => setOpen(value => !value)}>
              {open ? <X /> : <Menu />}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
