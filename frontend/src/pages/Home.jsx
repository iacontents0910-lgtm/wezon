import React, { useEffect, useState, useRef } from "react";
import { Link } from "react-router-dom";
import api, { HERO_URL, CATEGORY_LABELS } from "@/lib/api";
import ProductCard from "@/components/ProductCard";
import { useStore } from "@/context/StoreContext";
import { useI18n } from "@/context/I18nContext";
import { ArrowRight, Sparkles, Package } from "lucide-react";
import { toast } from "sonner";

const CODEX = [
  { slug: "beaute", n: "Chap. I", img: "https://images.unsplash.com/photo-1620916297397-a4a5402a3c6c?q=70&w=700" },
  { slug: "mode", n: "Chap. II", img: "https://images.unsplash.com/photo-1559563458-527698bf5295?q=70&w=700" },
  { slug: "maison", n: "Chap. III", img: "https://images.unsplash.com/photo-1759936236914-e8b1ac061030?q=70&w=700" },
  { slug: "tech", n: "Chap. IV", img: "https://images.unsplash.com/photo-1519335553051-96f1218cd5fa?q=70&w=700" },
  { slug: "sport", n: "Chap. V", img: "https://images.unsplash.com/photo-1607962815971-449d73b02eb8?q=70&w=700" },
  { slug: "enfant", n: "Chap. VI", img: "https://images.unsplash.com/photo-1695469560264-6d5a53ded730?q=70&w=700" },
];

const TESTI = [
  { name: "Aïcha M.", role: "Cliente Beauté", quote: "Impeccablement emballé, résultat bluffant dès la première semaine." },
  { name: "Julien R.", role: "Client Tech", quote: "Commande suivie en temps réel, livraison en 8 jours comme annoncé." },
  { name: "Sophie L.", role: "Cliente Mode", quote: "Encore plus beau en vrai, la qualité des finitions est au rendez-vous." },
  { name: "Marc D.", role: "Client Sport", quote: "Service client hyper réactif. Je recommande les yeux fermés." },
  { name: "Fatou K.", role: "Cliente Maison", quote: "Le packaging donne vraiment envie d'offrir. Un sans-faute." },
];

function useReveal() {
  useEffect(() => {
    const els = document.querySelectorAll(".reveal");
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) e.target.classList.add("in"); });
    }, { threshold: 0.12 });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  });
}

export default function Home() {
  const [featured, setFeatured] = useState([]);
  const [bundles, setBundles] = useState([]);
  const { recent, addToCart } = useStore();
  const { t } = useI18n();
  useReveal();

  useEffect(() => {
    api.get("/products", { params: { featured: true } }).then(({ data }) => setFeatured(data.slice(0, 8)));
    api.get("/bundles").then(({ data }) => setBundles(data));
  }, []);

  const addBundle = (b) => addToCart({ product_id: `bundle-${b.slug}`, name: `Pack — ${b.name}`, price: b.price, image: b.image, variant: `${b.products.length} produits`, qty: 1 });

  return (
    <div>
      {/* HERO — full uncropped banner with overlaid copy */}
      <section className="hero-full">
        <img className="hero-bg" src={HERO_URL} alt="Wezon — tout pour vous au meilleur prix" />
        <div className="hero-content">
          <div className="wrap hero-copy">
            <span className="eyebrow">{t("hero.eyebrow")}</span>
            <h1>Tout. Pour vous.<br /><em>Au meilleur prix.</em></h1>
            <p className="hero-lede">{t("hero.lede")}</p>
            <div className="hero-ctas">
              <Link to="/boutique" className="btn btn-gold" data-testid="hero-explore">{t("hero.explore")} <ArrowRight size={16} /></Link>
              <a href="#codex" className="btn btn-outline">{t("hero.discoverHouse")}</a>
            </div>
            <div className="hero-stats">
              <div><strong>06</strong><span>{t("hero.stat1")}</span></div>
              <div><strong>48K+</strong><span>{t("hero.stat2")}</span></div>
              <div><strong>4.8/5</strong><span>{t("hero.stat3")}</span></div>
            </div>
          </div>
        </div>
        <Link to="/boutique" className="discover-fab" data-testid="hero-discover"><Sparkles size={16} /> {t("hero.discover")}</Link>
      </section>

      {/* CODEX RAIL */}
      <section id="codex" className="pad">
        <div className="wrap">
          <div className="section-head reveal">
            <div><span className="eyebrow">{t("codex.eyebrow")}</span><h2>{t("codex.title")}</h2></div>
            <p className="desc">{t("codex.desc")}</p>
          </div>
          <div className="codex-rail reveal">
            {CODEX.map((c) => (
              <Link key={c.slug} to={`/categorie/${c.slug}`} className="codex-card" style={{ backgroundImage: `url('${c.img}')` }} data-testid={`codex-${c.slug}`}>
                <span className="numeral">{c.n}</span>
                <h3>{CATEGORY_LABELS[c.slug]}</h3>
                <p>{t("codex.explore")}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* FEATURED */}
      <section className="pad" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <div className="section-head reveal">
            <div><span className="eyebrow">{t("featured.eyebrow")}</span><h2>{t("featured.title")}</h2></div>
            <Link to="/boutique" className="btn btn-outline">{t("featured.viewall")}</Link>
          </div>
          <div className="product-grid reveal">
            {featured.map((p) => <ProductCard key={p.slug} p={p} />)}
          </div>
        </div>
      </section>

      {/* PACKS / BUNDLES */}
      {bundles.length > 0 && (
        <section className="pad" style={{ paddingTop: 0 }}>
          <div className="wrap">
            <div className="section-head reveal"><div><span className="eyebrow">{t("packs.eyebrow")}</span><h2>{t("packs.title")}</h2></div><p className="desc">{t("packs.desc")}</p></div>
            <div className="bundle-grid reveal">
              {bundles.map((b) => (
                <div className="bundle-card" key={b.slug} data-testid={`bundle-${b.slug}`}>
                  <Link to={`/pack/${b.slug}`} className="bundle-imgs">
                    {b.products.slice(0, 3).map((p, i) => <img key={i} src={p.images[0]} alt="" style={{ zIndex: 3 - i }} />)}
                    <span className="bundle-count">{b.products.length} produits</span>
                  </Link>
                  <div className="bundle-body">
                    <h3><Link to={`/pack/${b.slug}`}>{b.name}</Link></h3>
                    <p>{b.description}</p>
                    <div className="bundle-prices">
                      <span className="now">{b.price.toFixed(2)} €</span>
                      <span className="old">{b.full_price.toFixed(2)} €</span>
                      <span className="save">{t("packs.save")} {b.saving.toFixed(2)} €</span>
                    </div>
                    <div style={{ display: "flex", gap: 8 }}>
                      <Link to={`/pack/${b.slug}`} className="btn btn-outline" style={{ flex: 1 }} data-testid={`view-bundle-${b.slug}`}>Voir le pack</Link>
                      <button className="btn btn-bordeaux" style={{ flex: 1 }} onClick={() => addBundle(b)} data-testid={`add-bundle-${b.slug}`}><Package size={15} /> {t("packs.add")}</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* EDITORIAL */}
      <section className="pad" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <div className="section-head reveal"><div><span className="eyebrow">{t("art.eyebrow")}</span><h2>{t("art.title")}</h2></div></div>
          <div className="editorial reveal">
            <div className="edi-item"><span className="num">01</span><h3>Sélection exigeante</h3><p>Chaque référence est validée par notre comité produit avant d'entrer au catalogue.</p></div>
            <div className="edi-item"><span className="num">02</span><h3>Traçabilité totale</h3><p>Fournisseurs vérifiés, suivi de commande en temps réel, du dépôt à votre porte.</p></div>
            <div className="edi-item"><span className="num">03</span><h3>Service dédié</h3><p>Une équipe à votre écoute 7j/7, du conseil produit au suivi après-vente.</p></div>
          </div>
        </div>
      </section>

      {/* RECENTLY VIEWED */}
      {recent.length > 0 && (
        <section className="pad" style={{ paddingTop: 0 }}>
          <div className="wrap">
            <div className="section-head reveal"><div><span className="eyebrow">{t("recent.eyebrow")}</span><h2>{t("recent.title")}</h2></div></div>
            <div className="product-grid">
              {recent.slice(0, 4).map((r) => (
                <div className="pcard" key={r.slug} data-testid={`recent-${r.slug}`}>
                  <Link to={`/produit/${r.slug}`} className="pcard-media"><img src={r.image} alt={r.name} /></Link>
                  <div className="pcard-body">
                    <span className="pcard-cat">{CATEGORY_LABELS[r.category]}</span>
                    <h3><Link to={`/produit/${r.slug}`}>{r.name}</Link></h3>
                    <div className="pcard-price"><span className="now">{r.price.toFixed(2)} €</span></div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* TESTIMONIALS */}
      <section className="pad" style={{ paddingTop: 0 }}>
        <div className="wrap"><div className="section-head reveal"><div><span className="eyebrow">{t("testi.eyebrow")}</span><h2>{t("testi.title")}</h2></div></div></div>
        <div className="testi-wrap reveal">
          <div className="testi-track">
            {[...TESTI, ...TESTI].map((t, i) => (
              <div className="testi-card" key={i}>
                <div className="testi-stars">★★★★★</div>
                <p className="quote">"{t.quote}"</p>
                <div className="testi-who"><span className="testi-avatar" /><div><strong>{t.name}</strong><span>{t.role}</span></div></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* NEWSLETTER */}
      <div className="newsband">
        <div className="wrap inner">
          <h2>{t("news.title")}</h2>
          <form className="news-form" onSubmit={(e) => { e.preventDefault(); toast.success(t("news.ok")); e.target.reset(); }}>
            <input type="email" required placeholder={t("news.ph")} data-testid="news-email" />
            <button className="btn btn-gold" type="submit">{t("news.cta")}</button>
          </form>
        </div>
      </div>
    </div>
  );
}
