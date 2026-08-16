import React, { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import api from "@/lib/api";
import ProductCard, { StarRating } from "@/components/ProductCard";
import { useStore } from "@/context/StoreContext";
import { Package, Check, ShieldCheck, RotateCcw, Truck } from "lucide-react";

export default function BundleDetail() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { addToCart } = useStore();
  const [b, setB] = useState(null);
  const [mainImg, setMainImg] = useState(0);

  useEffect(() => {
    window.scrollTo(0, 0);
    api.get(`/bundles/${slug}`).then(({ data }) => { setB(data); setMainImg(0); }).catch(() => navigate("/boutique"));
  }, [slug]);

  if (!b) return <div className="spinner" />;

  const gallery = (b.images && b.images.length) ? b.images : b.products.map((p) => p.images[0]);
  const addBundle = () => addToCart({ product_id: `bundle-${b.slug}`, name: `Pack — ${b.name}`, price: b.price, image: gallery[0], variant: `${b.products.length} produits`, qty: 1 });
  const buyNow = () => { addBundle(); navigate("/checkout"); };

  return (
    <div className="wrap" style={{ paddingBottom: 90 }}>
      <div className="breadcrumb"><Link to="/">Accueil</Link><span>/</span><Link to="/boutique">Packs</Link><span>/</span><span style={{ color: "var(--blanc)" }}>{b.name}</span></div>

      <div className="pdp-grid">
        <div>
          <div className="pdp-main-img" style={{ cursor: "default" }} data-testid="bundle-hero-img"><img src={gallery[mainImg]} alt={b.name} /></div>
          {gallery.length > 1 && (
            <div className="pdp-thumbs">
              {gallery.map((img, i) => <img key={i} src={img} alt="" className={`thumb ${i === mainImg ? "active" : ""}`} onClick={() => setMainImg(i)} data-testid={`bundle-thumb-${i}`} />)}
            </div>
          )}
        </div>
        <div>
          <span className="pdp-cat" style={{ fontFamily: "var(--font-mono)", fontSize: 11, textTransform: "uppercase", color: "var(--or-dim)" }}>Pack Wezon · {b.products.length} produits</span>
          <h1 className="pdp-title" data-testid="bundle-title">{b.name}</h1>
          <div style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 10, color: "var(--pierre)" }}>
            <StarRating value={b.rating} /> <span style={{ fontSize: 13 }}>{b.rating} · {b.reviews_count} avis</span>
          </div>
          <p style={{ color: "var(--pierre)", marginTop: 14 }}>{b.description}</p>
          {b.colors?.length > 0 && (
            <div className="variant-group" style={{ marginTop: 16 }}><label>Couleurs composées</label>
              <div className="swatches">{b.colors.map((c, i) => <span key={i} className="swatch-color" style={{ background: c.hex }} title={c.label} />)}</div>
            </div>
          )}
          {b.stock > 0 && <div className="urgency" style={{ marginTop: 12 }}><div className="u"><span className="dot" /> {b.stock} packs en stock</div></div>}
          <div className="pdp-price-row">
            <span className="now" data-testid="bundle-price">{b.price.toFixed(2)} €</span>
            <span className="old">{b.full_price.toFixed(2)} €</span>
            <span className="save">Économisez {b.saving.toFixed(2)} €</span>
          </div>
          <div className="pdp-actions">
            <button className="btn btn-outline" onClick={addBundle} data-testid="bundle-add"><Package size={16} /> Ajouter le pack</button>
            <button className="btn btn-gold" onClick={buyNow} data-testid="bundle-buy">Achat express</button>
          </div>
          <div className="card" style={{ marginTop: 20, padding: 18 }}>
            <strong style={{ fontSize: 13 }}>Ce pack contient :</strong>
            {b.products.map((p) => (
              <div key={p.slug} style={{ display: "flex", gap: 10, alignItems: "center", padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
                <Check size={16} style={{ color: "var(--success)" }} />
                <Link to={`/produit/${p.slug}`} style={{ flex: 1 }}>{p.name}</Link>
                <span style={{ color: "var(--pierre-dim)", fontFamily: "var(--font-mono)", fontSize: 12, textDecoration: "line-through" }}>{p.price.toFixed(2)} €</span>
              </div>
            ))}
          </div>
          <div className="trust-mini">
            <div className="trust-mini-item"><span className="seal-ring"><ShieldCheck size={16} /></span><span>Paiement sécurisé</span></div>
            <div className="trust-mini-item"><span className="seal-ring"><RotateCcw size={16} /></span><span>Retour 30 jours</span></div>
            <div className="trust-mini-item"><span className="seal-ring"><Truck size={16} /></span><span>Livraison 7–10 j</span></div>
          </div>
        </div>
      </div>

      {/* Detailed products */}
      <section className="pad" style={{ paddingBottom: 30 }}>
        <div className="section-head"><div><span className="eyebrow">Le détail du pack</span><h2>Produits inclus</h2></div></div>
        <div className="product-grid">{b.products.map((p) => <ProductCard key={p.slug} p={p} />)}</div>
      </section>

      {/* Reviews */}
      <section className="pad" style={{ paddingTop: 0 }}>
        <div className="section-head"><div><span className="eyebrow">Avis vérifiés</span><h2>Avis clients ({b.reviews_count})</h2></div></div>
        {b.reviews.length === 0 ? <p style={{ color: "var(--pierre)" }}>Aucun avis pour le moment.</p> :
          b.reviews.map((r) => (
            <div className="review-item" key={r.id} data-testid={`bundle-review-${r.id}`}>
              <div className="review-avatar">{r.author?.[0]}</div>
              <div>
                <div style={{ display: "flex", gap: 12, alignItems: "center" }}><strong>{r.author}</strong><StarRating value={r.rating} /></div>
                <p style={{ color: "var(--pierre)", marginTop: 6 }}>{r.comment}</p>
                {r.photo && <img src={r.photo} alt="" className="review-photo" />}
              </div>
            </div>
          ))}
      </section>
    </div>
  );
}
