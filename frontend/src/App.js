import React from "react";
import "@/App.css";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { CartProvider } from "@/lib/cart";
import { ReferralProvider } from "@/lib/referral";

import HomePage from "@/pages/HomePage";
import ShopPage from "@/pages/ShopPage";
import ProductDetailPage from "@/pages/ProductDetailPage";
import CartPage from "@/pages/CartPage";
import DownloadPage from "@/pages/DownloadPage";
import OrderTrackPage from "@/pages/OrderTrackPage";
import MemberLoginPage from "@/pages/MemberLoginPage";
import MemberDashboardPage from "@/pages/MemberDashboardPage";
import AdminLoginPage from "@/pages/AdminLoginPage";
import AdminPage from "@/pages/AdminPage";
import RecoveryResetPage from "@/pages/RecoveryResetPage";

function App() {
  return (
    <ThemeProvider attribute="class" storageKey="lawanglimo-theme" defaultTheme="system" disableTransitionOnChange>
      <div className="App">
        <CartProvider>
          <BrowserRouter>
            <Navbar />
            <main className="store-main">
              <ReferralProvider>
                <Routes>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/shop" element={<ShopPage />} />
                  <Route path="/produk/:slug" element={<ProductDetailPage />} />
                  <Route path="/cart" element={<CartPage />} />
                  <Route path="/download" element={<DownloadPage />} />
                  <Route path="/cek-pesanan" element={<OrderTrackPage />} />
                  <Route path="/member/login" element={<MemberLoginPage />} />
                  <Route path="/member" element={<MemberDashboardPage />} />
                  <Route path="/admin/login" element={<AdminLoginPage />} />
                  <Route path="/admin/recovery" element={<RecoveryResetPage />} />
                  <Route path="/admin" element={<AdminPage />} />
                </Routes>
              </ReferralProvider>
            </main>
            <Footer />
            <Toaster position="top-right" richColors />
          </BrowserRouter>
        </CartProvider>
      </div>
    </ThemeProvider>
  );
}

export default App;
