import React, { useState } from "react";
import { ChevronDown } from "lucide-react";

const FAQ = [
  ["Quels sont les délais de livraison ?", "La livraison standard est offerte dès 49€ et arrive en 7 à 10 jours ouvrés. L'express arrive en 3 à 5 jours (9,90€)."],
  ["Comment suivre ma commande ?", "Rendez-vous sur la page « Suivre ma commande » et saisissez votre numéro (format WZ-XXXXXX) reçu par e-mail."],
  ["Quelle est la politique de retour ?", "Vous disposez de 30 jours pour retourner un article non utilisé. Les retours sont gratuits."],
  ["Quels moyens de paiement acceptez-vous ?", "Carte bancaire, PayPal et Apple Pay. Toutes les transactions sont chiffrées et sécurisées."],
  ["Comment fonctionne le programme de fidélité ?", "Vous gagnez 1 point par euro dépensé. Les points sont visibles dans votre compte et échangeables contre des remises."],
  ["Puis-je modifier ou annuler ma commande ?", "Contactez-nous dans les 2 heures suivant la commande via le chat ou la page Contact ; nous ferons le maximum avant expédition."],
];

const CONTENT = {
  faq: { eyebrow: "Aide", title: "Questions fréquentes" },
  cgv: {
    eyebrow: "Légal", title: "Conditions Générales de Vente",
    body: [
      ["1. Objet", "Les présentes CGV régissent les ventes conclues sur le site Wezon, édité par AISSO International Ltd. Toute commande implique l'acceptation sans réserve des présentes conditions."],
      ["2. Prix", "Les prix sont indiqués en euros toutes taxes comprises. Wezon se réserve le droit de modifier ses prix à tout moment, les produits étant facturés sur la base des tarifs en vigueur au moment de la commande."],
      ["3. Commande", "Le client valide sa commande après vérification du récapitulatif. La vente est réputée conclue à réception de la confirmation de paiement."],
      ["4. Livraison", "Les produits sont livrés à l'adresse indiquée lors de la commande, sous 7 à 10 jours ouvrés en standard."],
      ["5. Droit de rétractation", "Conformément à la loi, le client dispose de 30 jours pour retourner un produit et obtenir un remboursement."],
    ],
  },
  mentions: {
    eyebrow: "Légal", title: "Mentions légales",
    body: [
      ["Éditeur", "Le site Wezon est édité par AISSO International Ltd., société enregistrée, dont le siège est situé à Paris, France."],
      ["Directeur de publication", "Le représentant légal d'AISSO International Ltd."],
      ["Hébergement", "Le site est hébergé sur une infrastructure cloud sécurisée."],
      ["Propriété intellectuelle", "L'ensemble des contenus (textes, visuels, logo Wezon) est protégé par le droit d'auteur. Toute reproduction est interdite sans autorisation."],
    ],
  },
  confidentialite: {
    eyebrow: "Légal", title: "Politique de confidentialité",
    body: [
      ["Données collectées", "Nous collectons les données nécessaires au traitement de vos commandes : identité, coordonnées, adresse de livraison, historique d'achat."],
      ["Utilisation", "Vos données servent à traiter les commandes, améliorer votre expérience et, avec votre accord, vous envoyer nos actualités."],
      ["Vos droits", "Conformément au RGPD, vous disposez d'un droit d'accès, de rectification et de suppression de vos données. Contactez-nous à contact@wezon.com."],
      ["Cookies", "Nous utilisons des cookies pour le bon fonctionnement du site et la mesure d'audience. Vous pouvez les gérer depuis votre navigateur."],
    ],
  },
  retours: {
    eyebrow: "Légal", title: "Politique de retour & remboursement",
    body: [
      ["Délai", "Vous disposez de 30 jours à compter de la réception pour retourner un article."],
      ["Conditions", "Les articles doivent être non utilisés, dans leur emballage d'origine avec les étiquettes."],
      ["Procédure", "Contactez notre service client via la page Contact ou le chat pour obtenir une étiquette de retour prépayée."],
      ["Remboursement", "Le remboursement est effectué sous 14 jours après réception du retour, sur le moyen de paiement d'origine."],
    ],
  },
};

function Item({ q, a }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="acc-item">
      <button className="acc-head" onClick={() => setOpen((o) => !o)} data-testid="faq-item">{q}<ChevronDown size={18} style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform .3s" }} /></button>
      <div className="acc-body" style={{ maxHeight: open ? 300 : 0, transition: "max-height .35s", paddingBottom: open ? 18 : 0 }}>{a}</div>
    </div>
  );
}

export default function Info({ page }) {
  const c = CONTENT[page] || CONTENT.faq;
  return (
    <div className="wrap" style={{ padding: "40px 32px 90px", maxWidth: 860 }}>
      <div className="section-head" style={{ display: "block" }}><span className="eyebrow">{c.eyebrow}</span><h2 data-testid="info-title">{c.title}</h2></div>
      {page === "faq" ? (
        <div className="card">{FAQ.map(([q, a], i) => <Item key={i} q={q} a={a} />)}</div>
      ) : (
        <div className="card">
          {c.body.map(([h, t], i) => (
            <div key={i} style={{ marginBottom: 26 }}>
              <h3 style={{ fontSize: 18, marginBottom: 8, color: "var(--or-clair)" }}>{h}</h3>
              <p style={{ color: "var(--pierre)", lineHeight: 1.7 }}>{t}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
