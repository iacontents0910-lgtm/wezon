import "@/App.css";
import React from "react";
import { BrowserRouter, Routes, Route, useLocation, Outlet } from "react-router-dom";
import { Toaster } from "sonner";
import { StoreProvider } from "@/context/StoreContext";
import { I18nProvider } from "@/context/I18nContext";
import { Header, Footer } from "@/components/Layout";
import CartDrawer from "@/components/CartDrawer";
import { Chatbot, ExitIntent, CompareBar } from "@/components/Widgets";

import Home from "@/pages/Home";
import Catalog from "@/pages/Catalog";
import ProductDetail from "@/pages/ProductDetail";
import Checkout from "@/pages/Checkout";
import Auth, { AuthCallback } from "@/pages/Auth";
import Account from "@/pages/Account";
import WishlistPage from "@/pages/Wishlist";
import OrderTracking from "@/pages/OrderTracking";
import Contact from "@/pages/Contact";
import Info from "@/pages/Info";
import BundleDetail from "@/pages/BundleDetail";

import AdminLogin from "@/pages/admin/AdminLogin";
import AdminLayout from "@/pages/admin/AdminLayout";
import AdminDashboard from "@/pages/admin/AdminDashboard";
import AdminProducts from "@/pages/admin/AdminProducts";
import AdminOrders from "@/pages/admin/AdminOrders";
import AdminImport from "@/pages/admin/AdminImport";
import AdminBundles from "@/pages/admin/AdminBundles";

function StoreLayout() {
  return (
    <>
      <Header />
      <main><Outlet /></main>
      <Footer />
      <CartDrawer />
      <Chatbot />
      <ExitIntent />
      <CompareBar />
    </>
  );
}

function AppRouter() {
  const location = useLocation();
  if (location.hash?.includes("session_id=")) return <AuthCallback />;
  return (
    <Routes>
      <Route element={<StoreLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/boutique" element={<Catalog />} />
        <Route path="/categorie/:cat" element={<Catalog />} />
        <Route path="/produit/:slug" element={<ProductDetail />} />
        <Route path="/pack/:slug" element={<BundleDetail />} />
        <Route path="/checkout" element={<Checkout />} />
        <Route path="/connexion" element={<Auth />} />
        <Route path="/compte" element={<Account />} />
        <Route path="/wishlist" element={<WishlistPage />} />
        <Route path="/suivi" element={<OrderTracking />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/faq" element={<Info page="faq" />} />
        <Route path="/cgv" element={<Info page="cgv" />} />
        <Route path="/mentions-legales" element={<Info page="mentions" />} />
        <Route path="/confidentialite" element={<Info page="confidentialite" />} />
        <Route path="/retours" element={<Info page="retours" />} />
      </Route>
      <Route path="/admin/login" element={<AdminLogin />} />
      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<AdminDashboard />} />
        <Route path="produits" element={<AdminProducts />} />
        <Route path="packs" element={<AdminBundles />} />
        <Route path="commandes" element={<AdminOrders />} />
        <Route path="import" element={<AdminImport />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <div className="App">
      <StoreProvider>
        <I18nProvider>
          <BrowserRouter>
            <AppRouter />
            <Toaster theme="dark" position="top-center" richColors />
          </BrowserRouter>
        </I18nProvider>
      </StoreProvider>
    </div>
  );
}
