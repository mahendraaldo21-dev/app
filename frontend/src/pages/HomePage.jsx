import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDown, ArrowRight, ArrowUpRight, ClipboardList, Download, LogIn,
  MapPin, MessageCircle, PackageCheck, Ticket, X,
} from "lucide-react";
import HeroCarousel from "@/components/HeroCarousel";
import { STORE_INFO, api } from "@/lib/api";

const TIKTOK_URL = "https://www.tiktok.com/@lawanglimo.shop?lang=en";

const highlights = [
  { icon: PackageCheck, title: "Stok dari toko fisik", description: "Langsung dari Ambarawa" },
  { icon: Ticket, title: "Pakai kupon belanja", description: "Masukkan kode di keranjang" },
  { icon: MessageCircle, title: "Pesan lewat WhatsApp", description: "Kirim pesanan dari keranjang" },
];

const shortcuts = [
  { icon: LogIn, title: "Akun Member", description: "Lihat poin dan riwayat transaksi.", to: "/member/login", label: "Masuk", testId: "member-login-btn" },
  { icon: Download, title: "Aplikasi Android", description: "Buka katalog dari ponselmu.", to: "/download", label: "Unduh APK", testId: "download-btn" },
];

export default function HomePage() {
  const [maps, setMaps] = useState({
    embed_url: STORE_INFO.maps_embed,
    link_url: STORE_INFO.maps_link,
  });
  const [showMascot, setShowMascot] = useState(true);

  useEffect(() => {
    api.get("/maps").then(({ data }) => {
      if (data?.embed_url) setMaps(data);
    }).catch(() => {});
  }, []);

  return (
    <div data-testid="home-page" className="store-home">
      <section className="store-wrap store-hero">
        <div className="store-hero-copy">
          <a href="#lokasi" className="store-location-label">
            <MapPin size={15} aria-hidden="true" /> Toko di Ambarawa <ArrowDown size={13} aria-hidden="true" />
          </a>
          <h1>Perlengkapan rumah <em>untuk setiap hari.</em></h1>
          <p>Cari alat dapur dan kebutuhan rumah tangga dari Toko Lawanglimo. Pilih barang di katalog, lalu pesan lewat WhatsApp.</p>
          <div className="store-actions">
            <Link to="/shop" data-testid="belanja-sekarang-btn" className="store-button store-button-primary">
              Belanja sekarang <ArrowRight size={18} aria-hidden="true" />
            </Link>
            <Link to="/cek-pesanan" data-testid="cek-pesanan-btn" className="store-button store-button-outline">
              <ClipboardList size={17} aria-hidden="true" /> Cek pesanan
            </Link>
          </div>
        </div>
        <div className="store-hero-media">
          <img src="/assets/lawanglimo-home.webp" alt="Panci biru dan mangkuk keramik di meja dapur"
            width="1200" height="900" fetchPriority="high" />
          <Link to="/shop" className="store-hero-link">
            Lihat katalog <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section className="store-wrap store-highlights" aria-label="Cara belanja di Lawanglimo">
        {highlights.map(({ icon: Icon, title, description }) => (
          <div className="store-highlight" key={title}>
            <span className="store-icon"><Icon size={22} strokeWidth={1.8} aria-hidden="true" /></span>
            <div><h2>{title}</h2><p>{description}</p></div>
          </div>
        ))}
      </section>

      <section className="store-wrap store-shortcuts" aria-label="Member dan aplikasi">
        {shortcuts.map(({ icon: Icon, title, description, to, label, testId }) => (
          <Link to={to} key={to} data-testid={testId} className="store-shortcut">
            <span className="store-icon"><Icon size={21} strokeWidth={1.8} aria-hidden="true" /></span>
            <div><h2>{title}</h2><p>{description}</p></div>
            <span className="store-shortcut-action">{label} <ArrowUpRight size={17} aria-hidden="true" /></span>
          </Link>
        ))}
      </section>

      <section id="lokasi" className="store-wrap store-visit">
        <div className="store-visit-copy">
          <MapPin size={26} strokeWidth={1.6} aria-hidden="true" />
          <h2>Mampir ke toko kami di Ambarawa.</h2>
          <p>Lihat barangnya langsung atau hubungi kami lewat WhatsApp sebelum berangkat.</p>
          <div className="store-actions">
            <a href={maps.link_url || STORE_INFO.maps_link} target="_blank" rel="noreferrer"
              data-testid="open-maps-btn" className="store-button store-button-primary">
              Buka Google Maps <ArrowUpRight size={17} aria-hidden="true" />
            </a>
            <a href={`https://wa.me/${STORE_INFO.phone_wa}`} target="_blank" rel="noreferrer"
              className="store-button store-button-outline">
              <MessageCircle size={17} aria-hidden="true" /> WhatsApp
            </a>
          </div>
        </div>
        <div data-testid="map-embed" className="store-map">
          <iframe title="Lokasi Toko Lawanglimo" src={maps.embed_url} loading="lazy"
            referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
        </div>
        <HeroCarousel />
      </section>

      {showMascot && (
        <div data-testid="floating-tiktok-mascot" className="store-mascot">
          <button type="button" data-testid="close-mascot-btn" onClick={() => setShowMascot(false)}
            aria-label="Tutup maskot TikTok">
            <X size={15} aria-hidden="true" />
          </button>
          <a href={TIKTOK_URL} target="_blank" rel="noreferrer" aria-label="Kunjungi TikTok Lawanglimo">
            <img src="/assets/bima-tiktok.png" alt="" />
          </a>
        </div>
      )}
    </div>
  );
}
