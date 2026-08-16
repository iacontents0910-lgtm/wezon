import React, { createContext, useContext, useState, useCallback } from "react";

const DICT = {
  fr: {
    "topbar.msg1": "Livraison offerte dès 49€", "topbar.msg2": "Service client 7j/7", "topbar.tag": "✦ Maison multi-univers",
    "nav.home": "Accueil", "nav.categories": "Catégories", "nav.shop": "Boutique", "nav.track": "Suivre ma commande", "nav.contact": "Contact",
    "search.ph": "Rechercher un produit, une marque…",
    "hero.eyebrow": "Maison Wezon — Édition Multi-Univers", "hero.lede": "Beauté, mode, maison, tech, sport et enfant — des produits de qualité, livrés rapidement, partout.",
    "hero.explore": "Explorer la collection", "hero.discoverHouse": "Découvrir la Maison", "hero.discover": "Découvrir",
    "hero.stat1": "univers réunis", "hero.stat2": "clients satisfaits", "hero.stat3": "note moyenne",
    "codex.eyebrow": "Le Codex Wezon", "codex.title": "Six univers, une seule maison", "codex.desc": "Chaque niche est un chapitre. Parcourez le codex et entrez dans l'univers qui vous ressemble.", "codex.explore": "Explorer l'univers →",
    "featured.eyebrow": "Sélection du moment", "featured.title": "Les pièces les plus désirées", "featured.viewall": "Voir tout le catalogue",
    "packs.eyebrow": "Packs Wezon", "packs.title": "Nos packs & bundles", "packs.desc": "Des produits réunis en coffret, à prix réduit.", "packs.add": "Ajouter le pack", "packs.save": "Économisez",
    "art.eyebrow": "L'Art Wezon", "art.title": "Ce qui distingue la Maison",
    "recent.eyebrow": "Votre parcours", "recent.title": "Récemment consultés",
    "testi.eyebrow": "Voix de la Maison", "testi.title": "Ce qu'ils en disent",
    "news.title": "Entrez dans le cercle Wezon", "news.ph": "Votre adresse e-mail", "news.cta": "S'inscrire", "news.ok": "Merci ! Vous êtes inscrit(e).",
    "card.add": "Ajouter au panier",
    "cart.title": "Panier", "cart.empty": "Votre panier est vide.", "cart.subtotal": "Sous-total", "cart.checkout": "Finaliser la commande",
    "footer.universe": "Univers", "footer.help": "Aide", "footer.account": "Compte", "footer.legal": "Légal",
  },
  en: {
    "topbar.msg1": "Free shipping from €49", "topbar.msg2": "Customer service 7/7", "topbar.tag": "✦ Multi-universe house",
    "nav.home": "Home", "nav.categories": "Categories", "nav.shop": "Shop", "nav.track": "Track my order", "nav.contact": "Contact",
    "search.ph": "Search a product, a brand…",
    "hero.eyebrow": "Maison Wezon — Multi-Universe Edition", "hero.lede": "Beauty, fashion, home, tech, sport and kids — quality products, delivered fast, everywhere.",
    "hero.explore": "Explore the collection", "hero.discoverHouse": "Discover the House", "hero.discover": "Discover",
    "hero.stat1": "universes", "hero.stat2": "happy customers", "hero.stat3": "average rating",
    "codex.eyebrow": "The Wezon Codex", "codex.title": "Six universes, one single house", "codex.desc": "Each niche is a chapter. Browse the codex and enter the world that suits you.", "codex.explore": "Explore the universe →",
    "featured.eyebrow": "Featured now", "featured.title": "The most wanted pieces", "featured.viewall": "View full catalogue",
    "packs.eyebrow": "Wezon Packs", "packs.title": "Our packs & bundles", "packs.desc": "Products bundled in a set, at a reduced price.", "packs.add": "Add the pack", "packs.save": "Save",
    "art.eyebrow": "The Wezon Art", "art.title": "What sets the House apart",
    "recent.eyebrow": "Your journey", "recent.title": "Recently viewed",
    "testi.eyebrow": "Voices of the House", "testi.title": "What they say",
    "news.title": "Join the Wezon circle", "news.ph": "Your email address", "news.cta": "Subscribe", "news.ok": "Thanks! You're subscribed.",
    "card.add": "Add to cart",
    "cart.title": "Cart", "cart.empty": "Your cart is empty.", "cart.subtotal": "Subtotal", "cart.checkout": "Checkout",
    "footer.universe": "Universes", "footer.help": "Help", "footer.account": "Account", "footer.legal": "Legal",
  },
  de: {
    "topbar.msg1": "Kostenloser Versand ab 49€", "topbar.msg2": "Kundenservice 7/7", "topbar.tag": "✦ Multi-Universum Haus",
    "nav.home": "Startseite", "nav.categories": "Kategorien", "nav.shop": "Shop", "nav.track": "Bestellung verfolgen", "nav.contact": "Kontakt",
    "search.ph": "Produkt oder Marke suchen…",
    "hero.eyebrow": "Maison Wezon — Multi-Universum Edition", "hero.lede": "Beauty, Mode, Zuhause, Technik, Sport und Kinder — Qualitätsprodukte, schnell geliefert, überall.",
    "hero.explore": "Kollektion entdecken", "hero.discoverHouse": "Das Haus entdecken", "hero.discover": "Entdecken",
    "hero.stat1": "Universen", "hero.stat2": "zufriedene Kunden", "hero.stat3": "Durchschnittsnote",
    "codex.eyebrow": "Der Wezon Codex", "codex.title": "Sechs Universen, ein Haus", "codex.desc": "Jede Nische ist ein Kapitel. Durchstöbern Sie den Codex und betreten Sie Ihre Welt.", "codex.explore": "Universum entdecken →",
    "featured.eyebrow": "Aktuelle Auswahl", "featured.title": "Die begehrtesten Stücke", "featured.viewall": "Ganzen Katalog ansehen",
    "packs.eyebrow": "Wezon Pakete", "packs.title": "Unsere Pakete & Bundles", "packs.desc": "Produkte im Set, zum reduzierten Preis.", "packs.add": "Paket hinzufügen", "packs.save": "Sparen Sie",
    "art.eyebrow": "Die Wezon Kunst", "art.title": "Was das Haus auszeichnet",
    "recent.eyebrow": "Ihr Verlauf", "recent.title": "Kürzlich angesehen",
    "testi.eyebrow": "Stimmen des Hauses", "testi.title": "Was sie sagen",
    "news.title": "Treten Sie dem Wezon-Kreis bei", "news.ph": "Ihre E-Mail-Adresse", "news.cta": "Abonnieren", "news.ok": "Danke! Sie sind angemeldet.",
    "card.add": "In den Warenkorb",
    "cart.title": "Warenkorb", "cart.empty": "Ihr Warenkorb ist leer.", "cart.subtotal": "Zwischensumme", "cart.checkout": "Zur Kasse",
    "footer.universe": "Universen", "footer.help": "Hilfe", "footer.account": "Konto", "footer.legal": "Rechtliches",
  },
};

const LANGS = [
  { code: "fr", flag: "🇫🇷", label: "Français" },
  { code: "en", flag: "🇬🇧", label: "English" },
  { code: "de", flag: "🇩🇪", label: "Deutsch" },
];

const I18nContext = createContext(null);
export const useI18n = () => useContext(I18nContext);
export { LANGS };

export function I18nProvider({ children }) {
  const [lang, setLang] = useState(() => localStorage.getItem("wezon_lang") || "fr");
  const changeLang = useCallback((l) => { setLang(l); localStorage.setItem("wezon_lang", l); }, []);
  const t = useCallback((key) => (DICT[lang] && DICT[lang][key]) || DICT.fr[key] || key, [lang]);
  return <I18nContext.Provider value={{ lang, changeLang, t }}>{children}</I18nContext.Provider>;
}
