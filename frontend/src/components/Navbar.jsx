import React from "react";
import { Link, NavLink } from "react-router-dom";
import { ArrowUpRight, ShoppingBag } from "lucide-react";
import { useCart } from "@/lib/cart";
import { STORE_INFO } from "@/lib/api";

const navigation = [
  { to: "/", testId: "nav-home", label: "Beranda" },
  { to: "/shop", testId: "nav-shop", label: "Katalog" },
  { to: "/cek-pesanan", testId: "nav-track", label: "Cek pesanan" },
  { to: "/download", testId: "nav-download", label: "Aplikasi" },
];

export default function Navbar() {
  const { count } = useCart();
  return (
    <header data-testid="navbar" className="store-header">
      <div className="store-topbar">
        <div className="store-wrap">
          <span>Perlengkapan rumah tangga · Ambarawa</span>
          <a href={`https://wa.me/${STORE_INFO.phone_wa}`} target="_blank" rel="noreferrer">
            WhatsApp toko <ArrowUpRight size={14} aria-hidden="true" />
          </a>
        </div>
      </div>
      <div className="store-wrap store-nav">
        <Link to="/" data-testid="nav-logo" className="store-brand">
          <img src="/assets/logo.png" alt="" width="44" height="44" />
          <span>Lawanglimo<span className="store-brand-subtitle">Perlengkapan rumah</span></span>
        </Link>
        <nav aria-label="Navigasi utama" className="store-nav-links">
          {navigation.map(({ to, label, testId }) => (
            <NavLink to={to} key={to} end={to === "/"} data-testid={testId}>{label}</NavLink>
          ))}
        </nav>
        <Link to="/cart" data-testid="nav-cart" className="store-cart-link">
          <ShoppingBag size={18} aria-hidden="true" />
          <span>Keranjang</span>
          {count > 0 && <span data-testid="cart-count" className="store-cart-count">{count}</span>}
        </Link>
      </div>
    </header>
  );
}
