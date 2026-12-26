import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight, ArrowUpRight, ClipboardList, Download, MapPin, MessageCircle,
  PackageCheck, Ticket, UserRound, X,
} from "lucide-react";
import HeroCarousel from "@/components/HeroCarousel";
import { STORE_INFO, api } from "@/lib/api";

const highlights = [
  [PackageCheck, "Stok dari toko fisik", "Pilih barang dari toko kami di Ambarawa."],
  [Ticket, "Pakai kupon belanja", "Masukkan kode kupon di keranjang."],
  [MessageCircle, "Pesan lewat WhatsApp", "Kirim daftar belanja ke admin toko."],
];

const shortcuts = [
  [ClipboardList, "Cek pesanan", "Lacak status dengan kode pesanan.", "/cek-pesanan", "cek-pesanan-btn"],
  [UserRound, "Akun member", "Cek saldo affiliate dan tukar hadiah.", "/member/login", "member-login-btn"],
  [Download, "Aplikasi Android", "Unduh aplikasi Lawanglimo.", "/download", "download-btn"],
];

export default function HomePage() {
  const [showMascot, setShowMascot] = useState(true);
  const [maps, setMaps] = useState({ embed_url: STORE_INFO.maps_embed, link_url: STORE_INFO.maps_link });
  useEffect(() => {
    api.get("/maps").then(({ data }) => {
      if (data?.embed_url) setMaps(data);
    }).catch(() => {});
  }, []);

  return (
    <div data-testid="home-page" className="store-wrap store-home">
      <HeroCarousel />
      <section className="store-home-grid" aria-labelledby="home-title">
        <div className="store-hero">
          <a href="#lokasi" className="store-location"><MapPin size={16} aria-hidden="true" /> Toko di Ambarawa</a>
          <h1 id="home-title">Kebutuhan harian <em>dan alat rumah tangga.</em></h1>
          <p>Belanja langsung di toko atau pesan lewat WhatsApp. Gunakan kode affiliate untuk diskon 5% pada produk yang memenuhi syarat.</p>
          <Link to="/shop" data-testid="belanja-sekarang-btn" className="store-hero-cta">
            Belanja sekarang <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
        <nav className="store-shortcuts" aria-label="Akses cepat">
          {shortcuts.map(([Icon, title, description, to, id]) => (
            <Link key={to} to={to} className="store-shortcut" data-testid={id}>
              <span className="store-icon"><Icon size={23} strokeWidth={1.7} aria-hidden="true" /></span>
              <span><strong>{title}</strong><small>{description}</small></span>
              <ArrowUpRight className="store-shortcut-arrow" size={18} aria-hidden="true" />
            </Link>
          ))}
        </nav>
      </section>

      <section className="store-benefits" aria-label="Cara belanja">
        {highlights.map(([Icon, title, description]) => (
          <div key={title}>
            <Icon size={23} strokeWidth={1.7} aria-hidden="true" />
            <span><strong>{title}</strong><small>{description}</small></span>
          </div>
        ))}
      </section>

      <section id="lokasi" className="store-visit" aria-labelledby="location-title">
        <div className="store-visit-copy">
          <MapPin size={26} strokeWidth={1.7} aria-hidden="true" />
          <h2 id="location-title">Mampir ke toko kami.</h2>
          <p>Lihat barangnya langsung di Ambarawa atau tanyakan ketersediaan lewat WhatsApp.</p>
          <div className="store-visit-actions">
            <a href={maps.link_url || STORE_INFO.maps_link} target="_blank" rel="noreferrer"
              data-testid="open-maps-btn" className="store-action">
              Google Maps <ArrowUpRight size={16} aria-hidden="true" />
            </a>
            <a href={`https://wa.me/${STORE_INFO.phone_wa}`} target="_blank" rel="noreferrer" className="store-action">
              WhatsApp <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          </div>
        </div>
        <div data-testid="map-embed" className="store-map">
          <iframe title="Lokasi Toko Lawanglimo" src={maps.embed_url} loading="lazy"
            referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
        </div>
      </section>

      {showMascot && (
        <div data-testid="floating-tiktok-mascot" className="store-mascot">
          <a href="https://www.tiktok.com/@lawanglimo.shop?lang=en" target="_blank" rel="noreferrer"
            aria-label="Tonton Lawanglimo the Series di TikTok">
            <img src="/assets/bima-tiktok.png" alt="" />
          </a>
          <button type="button" data-testid="close-mascot-btn" className="store-mascot-close"
            aria-label="Tutup maskot Lawanglimo Series" onClick={() => setShowMascot(false)}>
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
