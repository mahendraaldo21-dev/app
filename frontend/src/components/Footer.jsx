import React from "react";
import { Link } from "react-router-dom";
import { MapPin, MessageCircle } from "lucide-react";
import { STORE_INFO } from "@/lib/api";

export default function Footer() {
  return (
    <footer data-testid="footer" className="store-footer">
      <div className="store-wrap store-footer-grid">
        <div>
          <Link to="/" className="store-brand">
            <img src="/assets/logo.png" alt="" width="44" height="44" />
            {STORE_INFO.name}
          </Link>
          <p>Perlengkapan rumah tangga dari Ambarawa.</p>
        </div>
        <nav aria-label="Tautan toko">
          <h2>Belanja</h2>
          <Link to="/shop">Katalog produk</Link>
          <Link to="/cek-pesanan">Cek pesanan</Link>
          <Link to="/member/login">Akun member</Link>
          <Link to="/download">Aplikasi Android</Link>
        </nav>
        <div>
          <h2>Hubungi kami</h2>
          <a href={`https://wa.me/${STORE_INFO.phone_wa}`} target="_blank" rel="noreferrer">
            <MessageCircle size={16} aria-hidden="true" /> +{STORE_INFO.phone_wa}
          </a>
          <a href={STORE_INFO.maps_link} target="_blank" rel="noreferrer">
            <MapPin size={16} aria-hidden="true" /> Toko Lawanglimo, Ambarawa
          </a>
        </div>
      </div>
      <div className="store-wrap store-footer-bottom">© {new Date().getFullYear()} {STORE_INFO.name}</div>
    </footer>
  );
}
