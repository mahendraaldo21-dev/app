import React from "react";
import { Link } from "react-router-dom";
import { MapPin, MessageCircle } from "lucide-react";
import { STORE_INFO } from "@/lib/api";

export default function Footer() {
  return (
    <footer data-testid="footer" className="store-footer">
      <div className="store-wrap store-footer-grid">
        <div>
          <Link to="/" className="store-brand">Lawanglimo</Link>
          <p>Belanja harian dan perlengkapan rumah di Ambarawa.</p>
        </div>
        <nav aria-label="Tautan toko">
          <h2>Belanja</h2>
          <Link to="/shop">Katalog</Link>
          <Link to="/cek-pesanan">Cek pesanan</Link>
          <Link to="/member/login">Akun member</Link>
        </nav>
        <div>
          <h2>Hubungi kami</h2>
          <a href={`https://wa.me/${STORE_INFO.phone_wa}`} target="_blank" rel="noreferrer"><MessageCircle size={16} aria-hidden="true" /> WhatsApp</a>
          <a href={STORE_INFO.maps_link} target="_blank" rel="noreferrer"><MapPin size={16} aria-hidden="true" /> Google Maps</a>
          <a href="https://www.tiktok.com/@lawanglimo.shop" target="_blank" rel="noreferrer">TikTok Lawanglimo</a>
        </div>
      </div>
      <div className="store-wrap store-footer-bottom">© {new Date().getFullYear()} {STORE_INFO.name}</div>
    </footer>
  );
}
