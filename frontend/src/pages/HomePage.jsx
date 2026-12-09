import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import HeroCarousel from "@/components/HeroCarousel";
import { Button } from "@/components/ui/button";
import {
  ArrowRight,
  ClipboardList,
  Download,
  LogIn,
  MapPin,
  MessageCircle,
  PackageCheck,
  Ticket,
  X,
} from "lucide-react";
import { STORE_INFO, api } from "@/lib/api";

const TIKTOK_URL = "https://www.tiktok.com/@lawanglimo.shop?lang=en";

const STORE_HIGHLIGHTS = [
  {
    icon: PackageCheck,
    title: "Stok toko fisik",
    desc: "Barang tersedia langsung di toko Ambarawa",
  },
  {
    icon: Ticket,
    title: "Dukung kode kupon",
    desc: "Potongan langsung saat ringkasan keranjang",
  },
  {
    icon: MessageCircle,
    title: "Checkout WhatsApp",
    desc: "Pesanan terkirim rapi tanpa proses rumit",
  },
];

export default function HomePage() {
  const [maps, setMaps] = useState({
    embed_url: STORE_INFO.maps_embed,
    link_url: STORE_INFO.maps_link,
  });
  const [showMascot, setShowMascot] = useState(true);

  useEffect(() => {
    api
      .get("/maps")
      .then((r) => {
        if (r.data?.embed_url) setMaps(r.data);
      })
      .catch(() => {});
  }, []);

  return (
    <div data-testid="home-page" className="text-[#1F1B16]">
      {/* Hero */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-14">
        <div className="grid lg:grid-cols-[1.05fr_1fr] gap-8 lg:gap-12 items-center">
          <div className="fade-up">
            <div className="inline-flex items-center gap-2 text-[13px] font-medium text-[#5E554A]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#1E3A8A]" aria-hidden="true" />
              Ambarawa · Belanja di toko atau pesan online
            </div>

            <h1 className="mt-4 font-heading text-[36px] sm:text-[48px] lg:text-[54px] font-medium tracking-[-0.025em] text-[#1F1B16] leading-[1.06]">
              Perlengkapan rumah tangga dari{" "}
              <span className="text-[#1E3A8A]">{STORE_INFO.name}</span>
            </h1>

            <p className="mt-5 text-base sm:text-[18px] text-[#5E554A] max-w-[36rem] leading-[1.6]">
              Pilih kebutuhan rumah tangga langsung dari katalog toko kami di Ambarawa,
              pakai kode kupon bila tersedia, lalu kirim pesanan lewat WhatsApp.
            </p>

            {/* Primary & Secondary Actions */}
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to="/shop">
                <Button
                  data-testid="belanja-sekarang-btn"
                  className="h-11 px-5 rounded-[10px] bg-[#1E3A8A] hover:bg-[#172554] text-white text-[15px] font-medium transition-colors duration-150 active:scale-[0.98]"
                >
                  Belanja Sekarang
                  <ArrowRight className="ml-2 h-4 w-4" strokeWidth={1.5} />
                </Button>
              </Link>
              <Link to="/cek-pesanan">
                <Button
                  data-testid="cek-pesanan-btn"
                  variant="outline"
                  className="h-11 px-5 rounded-[10px] bg-[#F3F1EC] hover:bg-[#EAE6DD] border-[#1F1B16]/10 text-[#1F1B16] text-[15px] font-medium transition-colors duration-150 active:scale-[0.98]"
                >
                  <ClipboardList className="mr-2 h-4 w-4 text-[#5E554A]" strokeWidth={1.5} />
                  Cek Pesanan
                </Button>
              </Link>
            </div>

            {/* Store Facts */}
            <div className="mt-8 pt-6 border-t border-[#1F1B16]/10 grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5">
              {STORE_HIGHLIGHTS.map((item) => (
                <div key={item.title} className="flex items-start gap-2.5">
                  <item.icon
                    className="h-4 w-4 mt-0.5 shrink-0 text-[#5E554A]"
                    strokeWidth={1.5}
                  />
                  <div>
                    <div className="text-[14px] font-medium text-[#1F1B16] leading-tight">
                      {item.title}
                    </div>
                    <div className="mt-1 text-[13px] text-[#7B7266] leading-snug">
                      {item.desc}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Store Visual */}
          <div className="fade-up" style={{ animationDelay: "80ms" }}>
            <div className="rounded-[28px] bg-white border border-[#1F1B16]/10 p-1 shadow-[0_8px_24px_rgba(0,0,0,0.05)]">
              <HeroCarousel />
              <div className="px-4 py-3 flex items-center justify-between gap-4 text-[13px] text-[#5E554A]">
                <span className="inline-flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-[#7B7266]" strokeWidth={1.5} />
                  Foto toko fisik {STORE_INFO.name}, Ambarawa
                </span>
                <Link
                  to="/shop"
                  className="font-medium text-[#1E3A8A] hover:underline shrink-0"
                >
                  Lihat katalog
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quick Access Strip: Member & Android App */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-12 sm:mt-16">
        <div className="grid md:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-[#1F1B16]/10 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-[10px] bg-[#F3F1EC] border border-[#1F1B16]/10 flex items-center justify-center shrink-0">
                <LogIn className="h-4 w-4 text-[#5E554A]" strokeWidth={1.5} />
              </div>
              <div>
                <h2 className="font-heading text-[16px] font-medium text-[#1F1B16]">
                  Akun Member
                </h2>
                <p className="mt-1 text-[13px] text-[#5E554A] leading-snug">
                  Masuk untuk melihat poin, catatan transaksi, dan info member terdaftar
                </p>
              </div>
            </div>
            <Link to="/member/login" className="shrink-0">
              <Button
                data-testid="member-login-btn"
                variant="outline"
                className="w-full sm:w-auto h-10 px-4 rounded-[10px] bg-[#F3F1EC] hover:bg-[#EAE6DD] border-[#1F1B16]/10 text-[#1F1B16] text-[14px] font-medium transition-colors duration-150 active:scale-[0.98]"
              >
                Login Member
              </Button>
            </Link>
          </div>

          <div className="bg-white rounded-2xl border border-[#1F1B16]/10 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-[10px] bg-[#F3F1EC] border border-[#1F1B16]/10 flex items-center justify-center shrink-0">
                <Download className="h-4 w-4 text-[#5E554A]" strokeWidth={1.5} />
              </div>
              <div>
                <h2 className="font-heading text-[16px] font-medium text-[#1F1B16]">
                  Aplikasi Android
                </h2>
                <p className="mt-1 text-[13px] text-[#5E554A] leading-snug">
                  Akses katalog dan cek pesanan lebih cepat langsung dari ponsel
                </p>
              </div>
            </div>
            <Link to="/download" className="shrink-0">
              <Button
                data-testid="download-btn"
                variant="outline"
                className="w-full sm:w-auto h-10 px-4 rounded-[10px] bg-[#F3F1EC] hover:bg-[#EAE6DD] border-[#1F1B16]/10 text-[#1F1B16] text-[14px] font-medium transition-colors duration-150 active:scale-[0.98]"
              >
                Download APK
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Maps Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-16 sm:mt-24">
        <div className="grid lg:grid-cols-[1fr_1.15fr] gap-6 lg:gap-8 items-stretch">
          <div className="bg-white rounded-2xl border border-[#1F1B16]/10 p-6 sm:p-8 flex flex-col justify-between shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
            <div>
              <div className="inline-flex items-center gap-2 text-[13px] font-medium text-[#7B7266]">
                <MapPin className="h-4 w-4 text-[#5E554A]" strokeWidth={1.5} />
                Lokasi toko offline
              </div>
              <h2 className="mt-3 font-heading text-[28px] sm:text-[34px] font-medium tracking-[-0.015em] leading-[1.15] text-[#1F1B16]">
                Kunjungi langsung{" "}
                <span className="text-[#1E3A8A]">{STORE_INFO.name}</span>, Ambarawa
              </h2>
              <p className="mt-4 text-[15px] text-[#5E554A] leading-[1.6] max-w-md">
                Belanja online dari rumah atau datang langsung ke toko fisik kami untuk
                memeriksa barang secara langsung sebelum membeli.
              </p>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a
                href={maps.link_url || STORE_INFO.maps_link}
                target="_blank"
                rel="noreferrer"
              >
                <Button
                  data-testid="open-maps-btn"
                  className="h-11 px-5 rounded-[10px] bg-[#1F1B16] hover:bg-[#1E3A8A] text-white text-[14px] font-medium transition-colors duration-150 active:scale-[0.98]"
                >
                  <MapPin className="mr-2 h-4 w-4" strokeWidth={1.5} />
                  Buka di Google Maps
                </Button>
              </a>
              <a
                href={`https://wa.me/${STORE_INFO.phone_wa}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 h-11 px-4 rounded-[10px] text-[14px] font-medium text-[#5E554A] hover:text-[#1F1B16] hover:bg-[#F3F1EC] transition-colors duration-150"
              >
                <MessageCircle className="h-4 w-4" strokeWidth={1.5} />
                Tanya lewat WhatsApp
              </a>
            </div>
          </div>

          <div
            data-testid="map-embed"
            className="relative rounded-2xl overflow-hidden border border-[#1F1B16]/10 bg-[#F3F1EC] shadow-[0_1px_2px_rgba(0,0,0,0.04)] min-h-[340px]"
          >
            <iframe
              title="Lokasi Toko"
              src={maps.embed_url}
              className="absolute inset-0 w-full h-full border-0"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />
          </div>
        </div>
      </section>

      {/* Floating TikTok Mascot (HomePage only) */}
      {showMascot && (
        <div
          data-testid="floating-tiktok-mascot"
          className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 select-none"
        >
          <div className="relative">
            <button
              type="button"
              data-testid="close-mascot-btn"
              onClick={() => setShowMascot(false)}
              aria-label="Tutup maskot TikTok"
              className="absolute -top-1 -right-1 z-10 h-6 w-6 rounded-full bg-[#1E3A8A] hover:bg-[#172554] text-white border-2 border-white shadow-sm flex items-center justify-center transition-colors duration-150"
            >
              <X className="h-3.5 w-3.5" strokeWidth={2} />
            </button>
            <a
              href={TIKTOK_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Kunjungi TikTok Lawanglimo"
              title="Tonton Lawanglimo the Series di TikTok"
              className="block w-24 sm:w-28 transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 active:scale-[0.98]"
            >
              <img
                src="/assets/bima-tiktok.png"
                alt="Lawanglimo the Series di TikTok"
                className="w-full h-auto drop-shadow-[0_6px_14px_rgba(31,27,22,0.18)]"
              />
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
