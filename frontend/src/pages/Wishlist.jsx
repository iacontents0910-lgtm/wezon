import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "@/lib/api";
import ProductCard from "@/components/ProductCard";
import { useStore } from "@/context/StoreContext";

export default function WishlistPage() {
  const { wishlist } = useStore();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/products").then(({ data }) => { setProducts(data); setLoading(false); });
  }, []);

  const items = products.filter((p) => wishlist.includes(p.slug));

  return (
    <div className="wrap" style={{ padding: "40px 32px 90px" }}>
      <div className="breadcrumb"><Link to="/">Accueil</Link><span>/</span><span style={{ color: "var(--blanc)" }}>Wishlist</span></div>
      <div className="section-head"><div><span className="eyebrow">Vos coups de cœur</span><h2 data-testid="wishlist-title">Ma wishlist</h2></div></div>
      {loading ? <div className="spinner" /> : items.length === 0 ? (
        <div className="card" style={{ textAlign: "center", color: "var(--pierre)" }}>
          Votre wishlist est vide. <Link to="/boutique" style={{ color: "var(--or-clair)" }}>Parcourir la boutique →</Link>
        </div>
      ) : (
        <div className="product-grid">{items.map((p) => <ProductCard key={p.slug} p={p} />)}</div>
      )}
    </div>
  );
}
