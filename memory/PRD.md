# WEZON — PRD

## Problem statement
Restructurer et moderniser la boutique e-commerce multi-univers WEZON (design noir/or/bordeaux) en application full-stack, avec import produits AliExpress via DSers (démo), tableau d'analyse ventes+trafic, logo agrandi centré dans le header, image hero personnalisée + bouton dynamique « Découvrir », espace Admin privé, page produit premium, checkout pro (démo), pages compte/wishlist/légales/FAQ/contact, et fonctionnalités bonus (chatbot, exit-intent, comparateur, badges dynamiques, fidélité, récemment consultés, recherche à facettes).

## Architecture
- Frontend: React 19 + React Router 7 + Tailwind/CSS design system + recharts + sonner. Entry `App.js` (AuthCallback via `useLocation().hash`).
- Backend: FastAPI (`/api` prefix) + MongoDB (motor). Auth JWT (bcrypt) + Emergent Google session tokens unifiés dans `get_current_user`. Seed automatique (admin, 22 produits/6 niches, avis, commandes démo).
- State global: `StoreContext` (panier, wishlist, comparateur, récemment consultés, auth) persistés en localStorage.

## User choices (verbatim)
- Auth: JWT email/mot de passe + Google (les deux).
- Paiement: checkout démo (aucun débit réel). MOCKED.
- Import DSers/AliExpress: interface démo/préparée. MOCKED.
- Chatbot: widget simple prédéfini.
- Produits: démo réalistes.

## Implemented (2026-06)
- Header moderne: logo agrandi centré (2e position), nav + méga catégories, recherche, wishlist, compte, panier drawer.
- Hero: image envoyée en pleine section (non coupée) avec textes superposés à gauche + bouton dynamique « Découvrir ».
- Home: codex des 6 niches, produits vedettes (badges auto), éditorial, récemment consultés, témoignages, newsletter.
- Catalogue avec filtres à facettes (prix, couleur, taille, marque, disponibilité) + tri + recherche.
- Page produit premium: galerie zoom au survol + vignettes + support vidéo, variantes (swatches couleur / boutons taille) mise à jour dynamique prix/stock/image, compteur stock + urgence "X regardent", ajouter au panier + achat express, trust badges, accordéons, avis (photos + filtre par note + ajout), fréquemment achetés ensemble, similaires en carrousel.
- Checkout pro multi-étapes (livraison → paiement démo → confirmation) + code promo WEZON10.
- Compte client: infos, adresses, historique commandes + timeline statut, fidélité (points/paliers). Wishlist.
- Suivi commande, Contact, FAQ, pages légales (CGV, mentions, confidentialité, retours).
- Admin privé (`/admin`, gate rôle admin): dashboard analytics ventes+trafic (KPIs, CA, trafic, catégories, top produits, sources, stock faible), CRUD produits, table commandes+adresses clients + maj statut, import DSers (aperçu + confirmation).
- Bonus: chatbot flottant, pop-up exit-intent (WEZON10), barre de comparaison, badges dynamiques (Nouveau/Bestseller/Bientôt épuisé/-x%).

## Credentials
- Admin: admin@wezon.com / Admin@2026 (voir /app/memory/test_credentials.md).

## Backlog / P1-P2
- P1: Import DSers réel (clés API), paiement Stripe réel.
- P1: Persistance panier serveur + reprise sur autre appareil.
- P2: i18n FR/EN/DE, avis modération admin, gestion stock par variante côté admin, emails transactionnels (Resend).
- P2: Google auth E2E (vérifié côté JWT uniquement).
