import React, { useEffect, useState, useRef } from "react";
import { Link } from "react-router-dom";
import api, { HERO_URL, CATEGORY_LABELS } from "@/lib/api";
import ProductCard from "@/components/ProductCard";
import { useStore } from "@/context/StoreContext";
import { ArrowRight, Sparkles } from "lucide-react";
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
  const { recent } = useStore();
  useReveal();

  useEffect(() => {
    api.get("/products", { params: { featured: true } }).then(({ data }) => setFeatured(data.slice(0, 8)));
  }, []);

  return (
    <div>
      {/* HERO — full uncropped banner with overlaid copy */}
      <section className="hero-full">
        <img className="hero-bg" src={HERO_URL} alt="Wezon — tout pour vous au meilleur prix" />
        <div className="hero-content">
          <div className="wrap hero-copy">
            <span className="eyebrow">Maison Wezon — Édition Multi-Univers</span>
            <h1>Tout. Pour vous.<br /><em>Au meilleur prix.</em></h1>
            <p className="hero-lede">Beauté, mode, maison, tech, sport et enfant — des produits de qualité, livrés rapidement, partout.</p>
            <div className="hero-ctas">
              <Link to="/boutique" className="btn btn-gold" data-testid="hero-explore">Explorer la collection <ArrowRight size={16} /></Link>
              <a href="#codex" className="btn btn-outline">Découvrir la Maison</a>
            </div>
            <div className="hero-stats">
              <div><strong>06</strong><span>univers réunis</span></div>
              <div><strong>48K+</strong><span>clients satisfaits</span></div>
              <div><strong>4.8/5</strong><span>note moyenne</span></div>
            </div>
          </div>
        </div>
        <Link to="/boutique" className="discover-fab" data-testid="hero-discover"><Sparkles size={16} /> Découvrir</Link>
      </section>

      {/* CODEX RAIL */}
      <section id="codex" className="pad">
        <div className="wrap">
          <div className="section-head reveal">
            <div><span className="eyebrow">Le Codex Wezon</span><h2>Six univers, une seule maison</h2></div>
            <p className="desc">Chaque niche est un chapitre. Parcourez le codex et entrez dans l'univers qui vous ressemble.</p>
          </div>
          <div className="codex-rail reveal">
            {CODEX.map((c) => (
              <Link key={c.slug} to={`/categorie/${c.slug}`} className="codex-card" style={{ backgroundImage: `url('${c.img}')` }} data-testid={`codex-${c.slug}`}>
                <span className="numeral">{c.n}</span>
                <h3>{CATEGORY_LABELS[c.slug]}</h3>
                <p>Explorer l'univers →</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* FEATURED */}
      <section className="pad" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <div className="section-head reveal">
            <div><span className="eyebrow">Sélection du moment</span><h2>Les pièces les plus désirées</h2></div>
            <Link to="/boutique" className="btn btn-outline">Voir tout le catalogue</Link>
          </div>
          <div className="product-grid reveal">
            {featured.map((p) => <ProductCard key={p.slug} p={p} />)}
          </div>
        </div>
      </section>

      {/* EDITORIAL */}
      <section className="pad" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <div className="section-head reveal"><div><span className="eyebrow">L'Art Wezon</span><h2>Ce qui distingue la Maison</h2></div></div>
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
            <div className="section-head reveal"><div><span className="eyebrow">Votre parcours</span><h2>Récemment consultés</h2></div></div>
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
        <div className="wrap"><div className="section-head reveal"><div><span className="eyebrow">Voix de la Maison</span><h2>Ce qu'ils en disent</h2></div></div></div>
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
          <h2>Entrez dans le cercle Wezon</h2>
          <form className="news-form" onSubmit={(e) => { e.preventDefault(); toast.success("Merci ! Vous êtes inscrit(e)."); e.target.reset(); }}>
            <input type="email" required placeholder="Votre adresse e-mail" data-testid="news-email" />
            <button className="btn btn-gold" type="submit">S'inscrire</button>
          </form>
        </div>
      </div>
    </div>
  );
}
