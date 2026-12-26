import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight, ArrowUpRight, IdCard, MapPin, MessageCircle, Package, Smartphone,
} from "lucide-react";
import HeroCarousel from "@/components/HeroCarousel";
import { STORE_INFO, api } from "@/lib/api";
import "./Beranda3D.css";

const shortcuts = [
  [Package, "Cek pesanan", "Lacak dengan kode pesanan", "/cek-pesanan", "cek-pesanan-btn"],
  [IdCard, "Akun member", "Cek poin dan tukar hadiah", "/member", "member-login-btn"],
  [Smartphone, "Aplikasi Android", "Unduh aplikasi Lawanglimo", "/download", "download-btn"],
];

const wa = "https://wa.me/" + STORE_INFO.phone_wa;
const defaultMap = { embed: STORE_INFO.maps_embed, link: STORE_INFO.maps_link };

function mapsURL(value,embed) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    const google = /^(www\.|maps\.)?google\.(com|co\.id)$/.test(url.hostname);
    if (embed) return google && /^\/maps\/embed(\/|$)/.test(url.pathname) ? url.href : null;
    if (google || url.hostname === 'maps.app.goo.gl' || url.hostname === 'goo.gl') return url.href;
  } catch { /* Pertahankan alamat bawaan bila URL tidak valid. */ }
  return null;
}

function ChatLink({ children }) {
  return (
    <a className="chat" href={wa} target="_blank" rel="noreferrer">
      <MessageCircle aria-hidden="true" />{children}
    </a>
  );
}

export default function HomePage() {
  const [maps, setMaps] = useState(defaultMap);
  const [empty, setEmpty] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    api.get("/maps", { signal: controller.signal }).then(({ data }) => {
      if (controller.signal.aborted) return;
      setMaps({
        embed: mapsURL(data?.embed_url, true) || defaultMap.embed,
        link: mapsURL(data?.link_url, false) || defaultMap.link,
      });
    }).catch(() => {});
    return () => controller.abort();
  }, []);

  return (
    <div className="ll3d ll3d-page" data-testid="home-page">
      <section className="hero" aria-labelledby="home-title">
        <div className={empty ? "wrap layout empty" : "wrap layout"}>
          <div className="copy">
            <a className="city" href="#lokasi"><MapPin aria-hidden="true" /> Ambarawa, Jawa Tengah</a>
            <h1 id="home-title">Serba ada<br /><span>untuk <span className="underline">rumah.
              <svg viewBox="0 0 260 20" preserveAspectRatio="none" aria-hidden="true">
                <path d="M4 15C60 1 173-5 245 9Q255 11 258 18C173 8 84 11 4 20Q-3 19 4 15Z"/>
              </svg>
            </span></span></h1>
            <p>Temukan kebutuhan harian dan alat rumah tangga di Lawanglimo. Mampir ke toko atau pesan lewat WhatsApp.</p>
            <div className="ctas">
              <Link className="shop" to="/shop" data-testid="belanja-sekarang-btn">
                Belanja sekarang <ArrowRight aria-hidden="true" />
              </Link>
              <ChatLink>Tanya toko</ChatLink>
            </div>
          </div>
          <HeroCarousel onEmpty={setEmpty} />
        </div>
      </section>

      <nav className="wrap links" aria-label="Akses cepat">
        {shortcuts.map(([Icon, title, description, to, id]) => (
          <Link key={to} to={to} data-testid={id}>
            <i><Icon aria-hidden="true" /></i>
            <span><strong>{title}</strong><small>{description}</small></span>
            <ArrowUpRight aria-hidden="true" />
          </Link>
        ))}
      </nav>

      <section className="wrap visit" id="lokasi" aria-labelledby="visit-title">
        <div className="visit-info">
          <div className="city"><MapPin aria-hidden="true" /> Ambarawa, Jawa Tengah</div>
          <h2 id="visit-title">Mampir ke toko kami.</h2>
          <p>Lihat barangnya langsung di Ambarawa atau tanyakan ketersediaan lewat WhatsApp.</p>
          <div className="visit-actions">
            <a className="shop" data-testid="open-maps-btn" href={maps.link} target="_blank" rel="noreferrer">
              Google Maps <ArrowUpRight aria-hidden="true" />
            </a>
            <ChatLink>WhatsApp</ChatLink>
          </div>
        </div>
        <div className="map" data-testid="map-embed">
          <iframe title="Lokasi Toko Lawanglimo" src={maps.embed} loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
        </div>
      </section>
    </div>
  );
}
