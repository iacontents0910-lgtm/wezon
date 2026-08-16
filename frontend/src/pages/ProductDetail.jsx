import React, { useEffect, useState, useMemo, useRef } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import api, { CATEGORY_LABELS } from "@/lib/api";
import ProductCard from "@/components/ProductCard";
import { StarRating } from "@/components/ProductCard";
import { useStore } from "@/context/StoreContext";
import { ShieldCheck, RotateCcw, Truck, Heart, ChevronDown, Play, Users, Timer } from "lucide-react";
import { toast } from "sonner";

const COLOR_HEX = { Or: "#c9a24b", Bordeaux: "#6e1423", Noir: "#1c191e", Ivoire: "#e8e0d0" };

function Countdown({ slug }) {
  const period = useMemo(() => {
    const seed = Array.from(slug).reduce((a, c) => a + c.charCodeAt(0), 0);
    return (24 + (seed % 24)) * 3600 * 1000;
  }, [slug]);
  const end = useMemo(() => (Math.floor(Date.now() / period) + 1) * period, [period]);
  const [left, setLeft] = useState(Math.max(0, end - Date.now()));
  useEffect(() => {
    const id = setInterval(() => setLeft(Math.max(0, end - Date.now())), 1000);
    return () => clearInterval(id);
  }, [end]);
  const s = Math.floor(left / 1000);
  const cells = [
    { n: Math.floor(s / 86400), l: "Jours" },
    { n: Math.floor((s % 86400) / 3600), l: "Heures" },
    { n: Math.floor((s % 3600) / 60), l: "Min" },
    { n: s % 60, l: "Sec" },
  ];
  return (
    <div className="countdown" data-testid="pdp-countdown">
      <div className="countdown-head"><span className="countdown-pulse" /> Offre flash — se termine bientôt</div>
      <div className="countdown-clocks">
        {cells.map((c, i) => (
          <React.Fragment key={c.l}>
            <div className="cd-cell"><div className="num">{String(c.n).padStart(2, "0")}</div><div className="lab">{c.l}</div></div>
            {i < cells.length - 1 && <span className="cd-sep">:</span>}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

function Accordion({ title, children, open, onToggle, testid }) {
  const ref = useRef(null);
  return (
    <div className="acc-item">
      <button className="acc-head" onClick={onToggle} data-testid={testid}>{title}<ChevronDown size={18} style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform .3s" }} /></button>
      <div className="acc-body" ref={ref} style={{ maxHeight: open ? (ref.current?.scrollHeight || 400) : 0, transition: "max-height .35s ease", paddingBottom: open ? 18 : 0 }}>{children}</div>
    </div>
  );
}

export default function ProductDetail() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { addToCart, toggleWishlist, wishlist, pushRecent } = useStore();
  const [p, setP] = useState(null);
  const [mainImg, setMainImg] = useState(0);
  const [color, setColor] = useState(null);
  const [size, setSize] = useState(null);
  const [qty, setQty] = useState(1);
  const [acc, setAcc] = useState("desc");
  const [reviewFilter, setReviewFilter] = useState(0);
  const [reviewForm, setReviewForm] = useState({ author: "", rating: 5, comment: "" });
  const [watching] = useState(() => 8 + Math.floor(Math.random() * 15));
  const [zoom, setZoom] = useState(null);
  const reviewsRef = useRef(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    api.get(`/products/${slug}`).then(({ data }) => {
      setP(data); setMainImg(0);
      const colorOpt = data.variants?.options?.find((o) => o.type === "color");
      const sizeOpt = data.variants?.options?.find((o) => o.type !== "color");
      setColor(colorOpt?.values?.[0]?.label || null);
      setSize(sizeOpt?.values?.[0]?.label || null);
      pushRecent(data);
    }).catch(() => navigate("/boutique"));
  }, [slug]);

  const combos = p?.variants?.combinations || [];
  const currentCombo = useMemo(
    () => combos.find((c) => (!color || c.color === color) && (!size || c.size === size)) || combos[0],
    [combos, color, size]
  );
  const price = currentCombo?.price ?? p?.price;
  const stock = currentCombo?.stock ?? p?.stock;

  useEffect(() => {
    if (currentCombo?.image && p) {
      const idx = p.images.indexOf(currentCombo.image);
      if (idx >= 0) setMainImg(idx);
    }
  }, [currentCombo]);

  if (!p) return <div className="spinner" />;

  const colorOpt = p.variants?.options?.find((o) => o.type === "color");
  const sizeOpt = p.variants?.options?.find((o) => o.type !== "color");
  const sizeAvailable = (s) => combos.some((c) => c.size === s && (!color || c.color === color) && c.stock > 0);

  const doAdd = () => {
    if (stock <= 0) { toast.error("Rupture de stock pour cette variante"); return; }
    addToCart({ product_id: p.slug, name: p.name, price, image: p.images[mainImg], variant: [color, size].filter(Boolean).join(" / "), qty });
  };
  const buyNow = () => { doAdd(); navigate("/checkout"); };

  const reviews = (p.reviews || []).filter((r) => !reviewFilter || r.rating === reviewFilter);
  const submitReview = async (e) => {
    e.preventDefault();
    if (!reviewForm.author || !reviewForm.comment) return;
    const { data } = await api.post(`/products/${slug}/reviews`, reviewForm);
    setP((prev) => ({ ...prev, reviews: [data, ...(prev.reviews || [])] }));
    setReviewForm({ author: "", rating: 5, comment: "" });
    toast.success("Merci pour votre avis !");
  };

  const onZoom = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
  };

  return (
    <div className="wrap" style={{ paddingBottom: 90 }}>
      <div className="breadcrumb"><Link to="/">Accueil</Link><span>/</span><Link to={`/categorie/${p.category}`}>{CATEGORY_LABELS[p.category]}</Link><span>/</span><span style={{ color: "var(--blanc)" }}>{p.name}</span></div>

      <div className="pdp-grid">
        {/* GALLERY */}
        <div>
          <div className="pdp-main-img" onMouseMove={onZoom} onMouseLeave={() => setZoom(null)} data-testid="pdp-gallery">
            <img src={p.images[mainImg]} alt={p.name} style={zoom ? { transform: "scale(1.8)", transformOrigin: `${zoom.x}% ${zoom.y}%` } : {}} />
          </div>
          <div className="pdp-thumbs">
            {p.images.map((img, i) => (
              <img key={i} src={img} alt="" className={`thumb ${i === mainImg ? "active" : ""}`} onClick={() => setMainImg(i)} data-testid={`thumb-${i}`} />
            ))}
            {p.video && (
              <div className="thumb" style={{ display: "grid", placeItems: "center", background: "var(--noir-3)" }} onClick={() => window.open(p.video)}><Play size={20} /></div>
            )}
          </div>
        </div>

        {/* INFO */}
        <div>
          <span className="pdp-cat" style={{ fontFamily: "var(--font-mono)", fontSize: 11, textTransform: "uppercase", color: "var(--or-dim)" }}>{p.brand} · {CATEGORY_LABELS[p.category]}</span>
          <h1 className="pdp-title" data-testid="pdp-title">{p.name}</h1>
          <button onClick={() => reviewsRef.current?.scrollIntoView({ behavior: "smooth" })} style={{ background: "none", border: "none", marginTop: 10, display: "flex", alignItems: "center", gap: 10, color: "var(--pierre)" }}>
            <StarRating value={p.rating} /> <span style={{ fontSize: 13 }}>{p.rating} · {p.reviews_count} avis</span>
          </button>

          <div className="pdp-price-row">
            <span className="now" data-testid="pdp-price">{price?.toFixed(2)} €</span>
            {p.old_price && price < p.old_price && <><span className="old">{p.old_price.toFixed(2)} €</span><span className="save">-{Math.round((1 - price / p.old_price) * 100)}%</span></>}
          </div>

          <div className="urgency">
            {stock > 0 && stock < 5 && <div className="u stock" data-testid="stock-low">🔥 Plus que {stock} en stock</div>}
            {stock >= 5 && <div className="u"><span className="dot" /> En stock — expédié sous 24h</div>}
            {stock <= 0 && <div className="u stock">Rupture de stock</div>}
            <div className="u"><Users size={14} /> {watching} personnes regardent cet article</div>
          </div>

          <Countdown slug={p.slug} />

          {/* VARIANTS */}
          {colorOpt && (
            <div className="variant-group">
              <label>Couleur : <span style={{ color: "var(--or-clair)" }}>{color}</span></label>
              <div className="swatches">
                {colorOpt.values.map((c) => (
                  <button key={c.label} className={`swatch-color ${color === c.label ? "active" : ""}`} style={{ background: c.hex || COLOR_HEX[c.label] }} title={c.label} onClick={() => setColor(c.label)} data-testid={`color-${c.label}`} />
                ))}
              </div>
            </div>
          )}
          {sizeOpt && (
            <div className="variant-group">
              <label>{sizeOpt.name} : <span style={{ color: "var(--or-clair)" }}>{size}</span></label>
              <div className="swatches">
                {sizeOpt.values.map((s) => (
                  <button key={s.label} className={`swatch-size ${size === s.label ? "active" : ""}`} disabled={!sizeAvailable(s.label)} onClick={() => setSize(s.label)} data-testid={`size-${s.label}`}>{s.label}</button>
                ))}
              </div>
            </div>
          )}

          <div className="variant-group" style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <label style={{ margin: 0 }}>Quantité</label>
            <div className="qty-box">
              <button onClick={() => setQty((q) => Math.max(1, q - 1))}>−</button>
              <span data-testid="qty">{qty}</span>
              <button onClick={() => setQty((q) => q + 1)}>+</button>
            </div>
          </div>

          <div className="pdp-actions">
            <button className="btn btn-outline" onClick={doAdd} disabled={stock <= 0} data-testid="add-to-cart">Ajouter au panier</button>
            <button className="btn btn-gold" onClick={buyNow} disabled={stock <= 0} data-testid="buy-now">Achat express</button>
            <button className={`pcard-icon ${wishlist.includes(p.slug) ? "active" : ""}`} style={{ width: 54 }} onClick={() => toggleWishlist(p.slug)} data-testid="pdp-wishlist"><Heart size={18} fill={wishlist.includes(p.slug) ? "currentColor" : "none"} /></button>
          </div>

          <div className="trust-mini">
            <div className="trust-mini-item"><span className="seal-ring"><ShieldCheck size={16} /></span><span>Paiement sécurisé SSL</span></div>
            <div className="trust-mini-item"><span className="seal-ring"><RotateCcw size={16} /></span><span>Retour gratuit 30 jours</span></div>
            <div className="trust-mini-item"><span className="seal-ring"><Truck size={16} /></span><span>Livraison estimée 7–10 j</span></div>
          </div>

          {/* ACCORDIONS */}
          <div style={{ marginTop: 30 }}>
            <Accordion title="Description" open={acc === "desc"} onToggle={() => setAcc(acc === "desc" ? "" : "desc")} testid="acc-desc">{p.description}</Accordion>
            <Accordion title="Guide des tailles" open={acc === "size"} onToggle={() => setAcc(acc === "size" ? "" : "size")} testid="acc-size">{p.size_guide}</Accordion>
            <Accordion title="Livraison & retours" open={acc === "ship"} onToggle={() => setAcc(acc === "ship" ? "" : "ship")} testid="acc-ship">{p.shipping_info}</Accordion>
            <Accordion title="Composition" open={acc === "comp"} onToggle={() => setAcc(acc === "comp" ? "" : "comp")} testid="acc-comp">{p.composition}</Accordion>
          </div>
        </div>
      </div>

      {/* FREQUENTLY BOUGHT / UPSELLS */}
      {(p.upsell_products?.length > 0 || p.custom_upsells?.length > 0) && (
        <section className="pad" style={{ paddingBottom: 40 }}>
          <div className="section-head"><div><span className="eyebrow">Complète ton look</span><h2>Fréquemment achetés ensemble</h2></div></div>
          {p.custom_upsells?.length > 0 && (
            <div className="product-grid" style={{ marginBottom: p.upsell_products?.length ? 26 : 0 }}>
              {p.custom_upsells.map((u, i) => {
                const final = u.discount > 0 ? u.price * (1 - u.discount / 100) : u.price;
                return (
                  <div className="pcard" key={i} data-testid={`custom-upsell-card-${i}`}>
                    <div className="pcard-badges">{u.discount > 0 && <span className="pcard-badge">-{u.discount}%</span>}</div>
                    <div className="pcard-media">{u.images?.[0] && <img src={u.images[0]} alt={u.title} />}</div>
                    <div className="pcard-body">
                      <span className="pcard-cat">Suggestion Wezon</span>
                      <h3>{u.title}</h3>
                      {u.description && <p style={{ fontSize: 12, color: "var(--pierre)", marginTop: 6 }}>{u.description}</p>}
                      {u.colors?.length > 0 && <div className="swatches" style={{ marginTop: 8 }}>{u.colors.map((c, ci) => <span key={ci} className="swatch-color" style={{ width: 22, height: 22, background: c.hex }} title={c.label} />)}</div>}
                      <div className="pcard-price"><span className="now">{final.toFixed(2)} €</span>{u.discount > 0 && <span className="old">{u.price.toFixed(2)} €</span>}</div>
                      <div className="pcard-add">
                        <button className="btn btn-outline" disabled={u.stock <= 0} data-testid={`custom-upsell-add-${i}`} onClick={() => addToCart({ product_id: `upsell-${p.slug}-${i}`, name: u.title, price: Number(final.toFixed(2)), image: u.images?.[0], qty: 1 })}>{u.stock <= 0 ? "Épuisé" : "Ajouter au panier"}</button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {p.upsell_products?.length > 0 && <div className="product-grid">{p.upsell_products.map((c) => <ProductCard key={c.slug} p={c} />)}</div>}
        </section>
      )}

      {/* REVIEWS */}
      <section className="pad" ref={reviewsRef} style={{ paddingBottom: 40 }}>
        <div className="section-head"><div><span className="eyebrow">Avis vérifiés</span><h2>Avis clients ({p.reviews?.length || 0})</h2></div>
          <div className="swatches">
            <button className={`swatch-size ${reviewFilter === 0 ? "active" : ""}`} onClick={() => setReviewFilter(0)} data-testid="review-filter-all">Tous</button>
            {[5, 4, 3].map((r) => <button key={r} className={`swatch-size ${reviewFilter === r ? "active" : ""}`} onClick={() => setReviewFilter(r)} data-testid={`review-filter-${r}`}>{r} ★</button>)}
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 0 }}>
          {reviews.map((r) => (
            <div className="review-item" key={r.id} data-testid={`review-${r.id}`}>
              <div className="review-avatar">{r.author?.[0]}</div>
              <div>
                <div style={{ display: "flex", gap: 12, alignItems: "center" }}><strong>{r.author}</strong><StarRating value={r.rating} /></div>
                <p style={{ color: "var(--pierre)", marginTop: 6 }}>{r.comment}</p>
                {r.photo && <img src={r.photo} alt="" className="review-photo" />}
              </div>
            </div>
          ))}
          {reviews.length === 0 && <p style={{ color: "var(--pierre)" }}>Aucun avis pour ce filtre.</p>}
        </div>
        <form className="form-card" style={{ marginTop: 26, maxWidth: 560 }} onSubmit={submitReview}>
          <h3 style={{ fontSize: 17, marginBottom: 16 }}>Laisser un avis</h3>
          <div className="form-row">
            <div className="field"><label>Votre nom</label><input value={reviewForm.author} onChange={(e) => setReviewForm({ ...reviewForm, author: e.target.value })} required data-testid="review-author" /></div>
            <div className="field"><label>Note</label><select value={reviewForm.rating} onChange={(e) => setReviewForm({ ...reviewForm, rating: Number(e.target.value) })}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{`${n} étoiles`}</option>)}</select></div>
          </div>
          <div className="field" style={{ marginBottom: 16 }}><label>Votre avis</label><textarea rows={3} value={reviewForm.comment} onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })} required data-testid="review-comment" /></div>
          <button className="btn btn-gold" type="submit" data-testid="review-submit">Publier mon avis</button>
        </form>
      </section>

      {/* SIMILAR CAROUSEL */}
      {p.related?.length > 0 && (
        <section className="pad" style={{ paddingTop: 0 }}>
          <div className="section-head"><div><span className="eyebrow">Dans le même univers</span><h2>Produits similaires</h2></div></div>
          <div className="codex-rail" data-testid="similar-carousel">
            {p.related.map((r) => (
              <div key={r.slug} style={{ flex: "0 0 260px" }}><ProductCard p={r} /></div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
