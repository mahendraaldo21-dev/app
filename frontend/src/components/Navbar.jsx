import React from "react";
import { Link, NavLink } from "react-router-dom";
import { MapPin, Moon, ShoppingBag, Sun } from "lucide-react";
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
  const { count } = useCart();
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  const themeLabel = dark ? "Aktifkan mode terang" : "Aktifkan mode gelap";

  return (
    <header data-testid="navbar" className="store-header">
      <div className="store-bar">
        <div className="store-wrap">
          <span><MapPin size={14} aria-hidden="true" /> Ambarawa, Jawa Tengah</span>
          <a href={`https://wa.me/${STORE_INFO.phone_wa}`} target="_blank" rel="noreferrer">Hubungi toko</a>
        </div>
      </div>
      <div className="store-wrap store-nav">
        <Link to="/" data-testid="nav-logo" className="store-brand">
          <img src="/assets/logo.png" alt="" width="42" height="42" />
          <span>Lawanglimo</span>
        </Link>
        <nav aria-label="Navigasi utama" className="store-nav-links">
          {links.map(([to, label, id]) => (
            <NavLink to={to} end={to === "/"} key={to} data-testid={id}>{label}</NavLink>
          ))}
        </nav>
        <div className="store-nav-actions">
          <button type="button" className="store-theme" data-testid="theme-toggle" title={themeLabel}
            aria-label={themeLabel} onClick={() => setTheme(dark ? "light" : "dark")}>
            {dark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
          </button>
          <Link to="/cart" data-testid="nav-cart" className="store-cart"
            aria-label={count ? `Keranjang, ${count} barang` : "Keranjang"}>
            <ShoppingBag size={18} aria-hidden="true" />
            <span className="store-cart-label">Keranjang</span>
            {count > 0 && <span data-testid="cart-count" className="store-count">{count}</span>}
          </Link>
        </div>
      </div>
    </header>
  );
}
