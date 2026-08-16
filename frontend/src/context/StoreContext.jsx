import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import api from "@/lib/api";
import { toast } from "sonner";

const StoreContext = createContext(null);
export const useStore = () => useContext(StoreContext);

const load = (k, d) => {
  try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; }
};

export function StoreProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [cart, setCart] = useState(() => load("wezon_cart", []));
  const [wishlist, setWishlist] = useState(() => load("wezon_wishlist", []));
  const [compare, setCompare] = useState(() => load("wezon_compare", []));
  const [recent, setRecent] = useState(() => load("wezon_recent", []));
  const [cartOpen, setCartOpen] = useState(false);

  useEffect(() => localStorage.setItem("wezon_cart", JSON.stringify(cart)), [cart]);
  useEffect(() => localStorage.setItem("wezon_wishlist", JSON.stringify(wishlist)), [wishlist]);
  useEffect(() => localStorage.setItem("wezon_compare", JSON.stringify(compare)), [compare]);
  useEffect(() => localStorage.setItem("wezon_recent", JSON.stringify(recent)), [recent]);

  const checkAuth = useCallback(async () => {
    if (window.location.hash?.includes("session_id=")) { setAuthReady(true); return; }
    try {
      const { data } = await api.get("/auth/me");
      setUser(data);
      if (data.wishlist) setWishlist(data.wishlist);
    } catch { setUser(null); }
    setAuthReady(true);
  }, []);

  useEffect(() => { checkAuth(); }, [checkAuth]);

  const loginWithToken = (token, u) => {
    if (token) localStorage.setItem("wezon_token", token);
    setUser(u);
  };
  const logout = async () => {
    try { await api.post("/auth/logout"); } catch {}
    localStorage.removeItem("wezon_token");
    setUser(null);
    toast.success("Déconnecté");
  };

  const addToCart = (item) => {
    setCart((c) => {
      const key = `${item.product_id}__${item.variant || ""}`;
      const idx = c.findIndex((x) => `${x.product_id}__${x.variant || ""}` === key);
      if (idx >= 0) {
        const copy = [...c];
        copy[idx] = { ...copy[idx], qty: copy[idx].qty + (item.qty || 1) };
        return copy;
      }
      return [...c, { ...item, qty: item.qty || 1 }];
    });
    toast.success("Ajouté au panier", { description: item.name });
    setCartOpen(true);
  };
  const updateQty = (key, delta) =>
    setCart((c) => c.map((x) => (`${x.product_id}__${x.variant || ""}` === key
      ? { ...x, qty: Math.max(1, x.qty + delta) } : x)));
  const removeFromCart = (key) =>
    setCart((c) => c.filter((x) => `${x.product_id}__${x.variant || ""}` !== key));
  const clearCart = () => setCart([]);

  const cartCount = cart.reduce((s, x) => s + x.qty, 0);
  const cartTotal = cart.reduce((s, x) => s + x.price * x.qty, 0);

  const toggleWishlist = async (slug) => {
    if (user) {
      try {
        const { data } = await api.post("/wishlist/toggle", { slug });
        setWishlist(data.wishlist);
        toast(data.added ? "Ajouté à la wishlist" : "Retiré de la wishlist");
        return;
      } catch {}
    }
    setWishlist((w) => {
      const has = w.includes(slug);
      toast(has ? "Retiré de la wishlist" : "Ajouté à la wishlist");
      return has ? w.filter((s) => s !== slug) : [...w, slug];
    });
  };

  const toggleCompare = (product) => {
    setCompare((c) => {
      if (c.find((x) => x.slug === product.slug)) return c.filter((x) => x.slug !== product.slug);
      if (c.length >= 4) { toast.error("Maximum 4 produits en comparaison"); return c; }
      return [...c, { slug: product.slug, name: product.name, image: product.images[0], price: product.price, rating: product.rating, brand: product.brand }];
    });
  };
  const clearCompare = () => setCompare([]);

  const pushRecent = (product) => {
    setRecent((r) => {
      const filtered = r.filter((x) => x.slug !== product.slug);
      return [{ slug: product.slug, name: product.name, image: product.images[0], price: product.price, category: product.category, rating: product.rating }, ...filtered].slice(0, 8);
    });
  };

  return (
    <StoreContext.Provider value={{
      user, authReady, setUser, loginWithToken, logout, checkAuth,
      cart, addToCart, updateQty, removeFromCart, clearCart, cartCount, cartTotal,
      cartOpen, setCartOpen,
      wishlist, toggleWishlist, setWishlist,
      compare, toggleCompare, clearCompare,
      recent, pushRecent,
    }}>
      {children}
    </StoreContext.Provider>
  );
}
