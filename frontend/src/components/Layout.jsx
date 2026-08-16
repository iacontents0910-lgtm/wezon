import React, { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Search, User, ShoppingBag, Menu, Heart, X, Instagram, Truck, ShieldCheck, RotateCcw, Headphones, Award } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { useI18n, LANGS } from "@/context/I18nContext";
import { LOGO_URL, CATEGORY_LABELS } from "@/lib/api";

const CATS = [
  { slug: "beaute", name: "Beauté & Bien-être", desc: "Soins, rituels, cosmétique" },
  { slug: "mode", name: "Mode & Accessoires", desc: "Prêt-à-porter, sacs, bijoux" },
  { slug: "maison", name: "Maison & Déco", desc: "Art de vivre, décoration" },
  { slug: "tech", name: "Tech & Gadgets", desc: "Innovation connectée" },
  { slug: "sport", name: "Sport & Outdoor", desc: "Performance & plein air" },
  { slug: "enfant", name: "Enfant & Bébé", desc: "Douceur et éveil" },
];

export function Header() {
  const { cartCount, setCartOpen, user, wishlist } = useStore();
  const { t, lang, changeLang } = useI18n();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [q, setQ] = useState("");
  const navigate = useNavigate();

  const submitSearch = (e) => {
    e.preventDefault();
    if (q.trim()) { navigate(`/boutique?search=${encodeURIComponent(q)}`); setSearch(false); setOpen(false); }
  };

  const current = LANGS.find((l) => l.code === lang) || LANGS[0];

  return (
    <>
      <div className="topbar">
        <div className="wrap">
          <div className="topbar-msg">
            <span>{t("topbar.msg1")}</span>
            <span className="hide-mobile">{t("topbar.msg2")}</span>
          </div>
          <div className="lang-switch">
            <button className="lang-btn" onClick={() => setLangOpen((o) => !o)} data-testid="lang-toggle">{current.flag} {current.code.toUpperCase()} ▾</button>
            {langOpen && (
              <div className="lang-menu">
                {LANGS.map((l) => (
                  <button key={l.code} className={l.code === lang ? "active" : ""} onClick={() => { changeLang(l.code); setLangOpen(false); }} data-testid={`lang-${l.code}`}>{l.flag} {l.label}</button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <header className="site-header">
        <div className="wrap header-row">
          <nav className={`main-nav ${open ? "open" : ""}`}>
            <button className="close-btn" style={{ position: "absolute", top: 24, right: 24, display: open ? "flex" : "none" }} onClick={() => setOpen(false)}><X size={18} /></button>
            <ul>
              <li><Link to="/" className="nav-link" onClick={() => setOpen(false)}>{t("nav.home")}</Link></li>
              <li className="cat-drop">
                <Link to="/boutique" className="nav-link" onClick={() => setOpen(false)}>{t("nav.categories")} ▾</Link>
                <div className="mega">
                  {CATS.map((c) => (
                    <Link key={c.slug} to={`/categorie/${c.slug}`} className="mega-item" onClick={() => setOpen(false)} data-testid={`mega-${c.slug}`}>
                      <h4>{c.name}</h4><p>{c.desc}</p>
                    </Link>
                  ))}
                </div>
              </li>
              <li><Link to="/boutique" className="nav-link" onClick={() => setOpen(false)}>{t("nav.shop")}</Link></li>
              <li><Link to="/suivi" className="nav-link" onClick={() => setOpen(false)}>{t("nav.track")}</Link></li>
              <li><Link to="/contact" className="nav-link" onClick={() => setOpen(false)}>{t("nav.contact")}</Link></li>
            </ul>
          </nav>

          <Link to="/" className="brand" data-testid="header-logo">
            <img src={LOGO_URL} alt="WEZON" className="brand-logo" />
          </Link>

          <div className="header-actions">
            <button className="icon-btn" aria-label="Rechercher" onClick={() => setSearch((s) => !s)} data-testid="search-toggle"><Search size={21} /></button>
            <Link to="/wishlist" className="icon-btn" aria-label="Wishlist" data-testid="wishlist-link" style={{ position: "relative" }}>
              <Heart size={21} />{wishlist.length > 0 && <span className="cart-count">{wishlist.length}</span>}
            </Link>
            <Link to={user ? "/compte" : "/connexion"} className="icon-btn" aria-label="Compte" data-testid="account-link"><User size={21} /></Link>
            <button className="icon-btn" aria-label="Panier" onClick={() => setCartOpen(true)} data-testid="open-cart">
              <ShoppingBag size={21} /><span className="cart-count" data-testid="cart-count">{cartCount}</span>
            </button>
            <button className="burger" aria-label="Menu" onClick={() => setOpen(true)} data-testid="burger-menu"><Menu size={22} /></button>
          </div>
        </div>
        {search && (
          <div className="wrap" style={{ paddingBottom: 16 }}>
            <form onSubmit={submitSearch} className="field">
              <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search.ph")} data-testid="search-input" />
            </form>
          </div>
        )}
      </header>

      <div className="marquee-strip">
        <div className="marquee-track">
          {[...Array(2)].map((_, k) => (
            <React.Fragment key={k}>
              <div className="seal-badge"><span className="seal-ring"><Truck size={14} /></span><span className="label">Livraison à domicile</span></div>
              <div className="seal-badge"><span className="seal-ring"><RotateCcw size={14} /></span><span className="label">Satisfait ou remboursé</span></div>
              <div className="seal-badge"><span className="seal-ring"><Award size={14} /></span><span className="label">Livraison 7–10 jours</span></div>
              <div className="seal-badge"><span className="seal-ring"><Headphones size={14} /></span><span className="label">Service client dédié</span></div>
              <div className="seal-badge"><span className="seal-ring"><ShieldCheck size={14} /></span><span className="label">Paiement 100% sécurisé</span></div>
            </React.Fragment>
          ))}
        </div>
      </div>
    </>
  );
}

export function Footer() {
  const { t } = useI18n();
  return (
    <footer className="site-footer">
      <div className="wrap footer-grid">
        <div className="footer-col footer-brand">
          <img src={LOGO_URL} alt="WEZON" style={{ height: 84, marginBottom: 6 }} />
          <p>Maison Wezon — la sélection multi-univers. Beauté, mode, maison, tech, sport et enfant réunis dans un seul écrin d'exigence.</p>
          <div style={{ display: "flex", gap: 12, marginTop: 20 }}>
            <a href="#" aria-label="Instagram" className="icon-btn"><Instagram size={18} /></a>
          </div>
        </div>
        <div className="footer-col">
          <h5>{t("footer.universe")}</h5>
          <ul>{Object.entries(CATEGORY_LABELS).map(([s, n]) => (<li key={s}><Link to={`/categorie/${s}`}>{n}</Link></li>))}</ul>
        </div>
        <div className="footer-col">
          <h5>{t("footer.help")}</h5>
          <ul>
            <li><Link to="/contact">Contactez-nous</Link></li>
            <li><Link to="/suivi">Suivre ma commande</Link></li>
            <li><Link to="/retours">Retours & remboursements</Link></li>
            <li><Link to="/faq">Questions fréquentes</Link></li>
          </ul>
        </div>
        <div className="footer-col">
          <h5>{t("footer.account")}</h5>
          <ul>
            <li><Link to="/connexion">Connexion / Inscription</Link></li>
            <li><Link to="/compte">Mon compte</Link></li>
            <li><Link to="/wishlist">Ma wishlist</Link></li>
          </ul>
        </div>
        <div className="footer-col">
          <h5>{t("footer.legal")}</h5>
          <ul>
            <li><Link to="/mentions-legales">Mentions légales</Link></li>
            <li><Link to="/cgv">CGV</Link></li>
            <li><Link to="/confidentialite">Confidentialité</Link></li>
            <li><Link to="/retours">Politique de retour</Link></li>
          </ul>
        </div>
      </div>
      <div className="wrap footer-bottom">
        <p>© 2026 WEZON — AISSO INTERNATIONAL LTD. Tous droits réservés.</p>
        <div className="pay-icons"><span>VISA</span><span>MASTERCARD</span><span>PAYPAL</span><span>APPLE PAY</span></div>
      </div>
    </footer>
  );
}
