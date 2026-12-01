# KWABO — PRD & Build Log

## Problem statement
Application mobile KWABO : marketplace sécurisée pour le Bénin. Achat/vente d'articles
(téléphones, ordinateurs, électroménager, mode). Paiement Mobile Money (MTN MoMo / Moov Money)
avec séquestre (escrow) : l'argent est gardé par KWABO jusqu'à la confirmation de réception
par l'acheteur. Négociation d'offres, badges/niveaux de confiance, modération des annonces,
résolution de litiges, espace admin. Inspiré d'une démo MVP web (4 phases + HTML).

## User choices
- Périmètre : complet (acheteur + vendeur + admin)
- Paiement : simulé (flux escrow complet, aucun débit réel)
- Auth : e-mail + mot de passe (JWT) + Google (Emergent) + téléphone OTP (mode démo)
- Recherche : mots-clés + filtres (pas d'IA pour l'instant)
- Design : identité KWABO (teal #0A3D38 + orange #D2603A), clair + sombre

## Architecture
- Frontend : Expo Router (React Native), react-query, thème clair/sombre (src/theme.ts),
  polices Bricolage Grotesque + Inter (expo-font), icônes @react-native-vector-icons MDI.
- Backend : FastAPI + MongoDB (motor). Routes préfixées /api.
  - domain.py : pricing (5% commission, 1.95% frais MoMo), trust levels/badges,
    offers (plancher 50%, 3 tours), machine à états commande/escrow, détection de contact.
  - seed.py : 4 villes, 5 catégories, 3 vendeurs démo, 9 annonces (photos Unsplash), 1 admin.
  - storage.py : Emergent Object Storage (upload photos annonces).
- Auth JWT (bcrypt) + Emergent Google (/auth/session) + OTP téléphone (dev_code).

## Personas
- Acheteur : explore, négocie, achète en paiement protégé, suit sa commande, note le vendeur.
- Vendeur : publie une annonce (modération), gère offres et commandes, reçoit les fonds après confirmation.
- Admin : tableau de bord KPI, modération des annonces, résolution des litiges.

## Implemented (2026-06)
- Accueil (hero escrow, catégories, annonces récentes, how-it-works, section confiance).
- Recherche + filtres (ville, état, tri, vendeurs vérifiés) + chips catégories.
- Détail annonce (photos, prix, badges vendeur, acheter/proposer/contacter, similaires).
- Profil vendeur (stats, badges, annonces, avis) + suivre.
- Chat + négociation (offres, contre-offres, accept/refus, avertissement partage de contact).
- Checkout Mobile Money simulé (remise, MTN/Moov, décomposition prix, escrow).
- Suivi commande (timeline escrow, code de remise, confirmation, litige, notation).
- Assistant de vente multi-étapes avec upload de photos (Object Storage).
- Mes achats / mes annonces / favoris / notifications.
- Espace admin : dashboard, modération (valider/refuser), litiges (rembourser/payer).
- Tests : 35/36 pytest backend OK ; flux escrow complet validé end-to-end ; frontend login+home vérifiés.

### Itération 2 (Phases 5 & 6 — Finance + Backoffice admin)
- Versements vendeur créés à la libération des fonds (commission 5%, grand livre), four-eyes > seuil.
- Écran "Mes ventes & versements" (vendeur) : commandes reçues + historique des versements.
- Litiges : réponse vendeur (accepter remboursement / contester → arbitrage KWABO).
- Espace admin complet avec rôles : super_admin > admin > {moderator, finance}.
  - Tableau de bord : périodes 7/30/90 j, KPIs, graphique ventes/jour, entonnoir de conversion.
  - Finance : revenus/versements/remboursements, validation des versements (double validation).
  - Catalogue : ajout de catégories et sous-catégories (reflété dans vente/recherche).
  - Équipe & rôles : attribution/révocation (super admin), garantie d'au moins 1 super admin.
  - Paramètres : commission, frais, négociation, délais, seuil double validation (versionnés).
  - Journal d'audit : toutes les actions admin tracées.
- Paramètres plateforme pilotent le calcul des prix et la négociation (compute_price, offres).
- Tests : 24/24 nouveaux tests pytest OK (59/60 global). Upload photos (Object Storage) 200 OK.

### Itération 3 (Export CSV, Suspension, Messagerie litige, FedaPay)
- Export comptable CSV depuis l'écran Finance (versements, remboursements, commissions).
- Suspension de membre (staff) : masque les annonces du vendeur, bloque ses écritures ; bannière + réactivation.
- Messagerie de litige dédiée (acheteur / vendeur / KWABO) avec photos jointes (/litige/[id]).
- Correctif : bandeau d'action de l'assistant « Vendre » remonté au-dessus de la barre d'onglets (boutons Suivant/Retour de nouveau cliquables).
- Paiement Mobile Money réel **FedaPay** branché (sandbox → live) : création de transaction, page de paiement, webhook de confirmation idempotent. Reste en mode simulé tant que les clés ne sont pas renseignées (voir /app/FEDAPAY_SETUP.md).
- Tests : 15/15 nouveaux tests pytest OK (export CSV, suspension, fil de litige) ; paiement simulé préservé vérifié.

### Itération 4 (Suivi auto paiement, Historique suspension, Clôture litige)
- Suivi auto : l'écran de commande sonde plus vite (3 s) tant que le paiement est en attente et affiche une bannière ; mise à jour automatique à la confirmation FedaPay.
- Historique de suspension : chaque suspension/réactivation enregistre motif + auteur + date, visible par le staff sur le profil du membre.
- Clôture de litige depuis le fil : KWABO peut rembourser l'acheteur ou payer le vendeur directement dans la messagerie du litige.

## Backlog
- P1 : galerie multi-photos + réorganisation, attributs dynamiques par catégorie dans le wizard.
- P2 : recherche IA (compréhension requête), mes ventes côté vendeur en onglet dédié, avis acheteur.
- P2 : mode sombre toggle manuel, carte/localisation des annonces.

## Known notes
- Paiement et OTP sont simulés (démo). Google Auth réel via Emergent.


## Connexion Google (Emergent) — terminée
- Boutons Google sur Connexion et Inscription, en parallèle de l'e-mail/mot de passe.
- Retour web (session_id dans l'URL) + démarrage à froid / lien profond sur mobile gérés.
- Le compte existant avec le même e-mail est réutilisé (pas de doublon), avatar Google récupéré.

## Sécurisation & conformité (juin 2026) — terminé côté code
- Commandes : SHIPPED → DELIVERED → AWAITING_RECEIPT_CONFIRMATION → RECEIPT_CODE_SUBMITTED → RECEIPT_CONFIRMED → PAYMENT_ELIGIBLE → ADMIN_APPROVED → SELLER_PAID. Le serveur bloque tout versement vendeur sans code de réception validé.
- Code de réception : 6 chiffres, à usage unique (consommation atomique), 5 essais max puis blocage ; visible seulement par l'acheteur ; saisi par le vendeur ; bouton « Envoyer mon code » qui le poste dans le chat (événement de commande).
- Déclaration vendeur obligatoire (3 cases), PDF généré côté serveur (reportlab) avec référence, versions, IP, empreinte SHA-256 ; nouvelle version après la vente (avec l'identifiant de commande). Accessible à l'acheteur après la confirmation de réception.
- Justificatifs de propriété privés (PDF/JPG/PNG/WebP, 10 Mo) : stockage privé et liens signés 10 min ; accès : propriétaire + super_admin/admin/moderator.
- Modération renforcée : attente, demande/acceptation/refus de documents, demande d'informations, suspension, retrait, risque ; collection moderation_history + journal d'audit.
- Signalements d'annonces (7 motifs), signalement automatique en risque pour vol/contrefaçon/fausse propriété/document suspect.
- Admin : Utilisateurs, Annonces & vérifications (dossier), Signalements, Décharges, Commandes, Fonds bloqués ; Paramètres → informations légales.
- Photos : sélection multiple, appareil photo, compression (1600 px JPEG), progression, nouvel essai, réorganisation, gestion des permissions.
- Thème Clair / Sombre / Auto, conservé (Compte → Apparence).
- Google Auth : gestion de l'annulation et du « dismiss » sur Android, schéma kwabo://.
- Backlog : FedaPay production, SMS OTP réel, validation juridique des CGU (Bénin).

## Juridique, marque et anti-contournement (2026) — terminé côté code
- Logo officiel (assets/brand/logo_256.png) en haut à gauche des écrans principaux, de l'admin et de la connexion/inscription ; image d'accueil (hero_top.jpg) avec téléphone en « alarme » toutes les 3 s (Reanimated) sur la connexion et l'inscription.
- 7 documents juridiques en base (legal_documents, versions dans legal_versions, contenu initial dans backend/legal_content.py, champs {{company_*}} remplis depuis les Paramètres). Pages /legal et /legal/[slug] (sommaire, sections dépliables, passages à valider par un juriste signalés). Éditeur admin dans /admin/juridique.
- Acceptation : case à cocher à l'inscription (backend : accept_terms obligatoire) ; LegalGate demande l'acceptation aux utilisateurs Google/téléphone et après une version majeure (legal_acceptances).
- Mot de passe : bouton 👁 dans Field (secureTextEntry), libellé d'accessibilité.
- Anti-contournement : backend/contact_guard.py (score), backend/security.py (application des sanctions). Statuts ALLOWED / REVIEW_REQUIRED / BLOCKED / USER_SUSPENDED ; suspensions de 24 h, 72 h puis 7 jours ; journal contact_exchange_attempts (conservé 180 jours) ; écran admin /admin/securite ; compte à rebours dans le chat. Appliqué au chat, aux offres (pendant la suspension), aux litiges (contenu bloqué, mais la suspension ne s'applique pas aux litiges) et aux annonces (coordonnées refusées).
- Analyse OCR des images : non (choix de l'utilisateur).

## Partage contrôlé des coordonnées (2026) — terminé côté code
- backend/permissions.py : collection contact_permissions (statuts PENDING, APPROVED, PARTIALLY_APPROVED, REJECTED, EXPIRED, REVOKED), 10 catégories (PHONE, DELIVERY_ADDRESS, MEETING_POINT, DELIVERY_INSTRUCTIONS, DRIVER_CONTACT, EMAIL, EXTERNAL_SOCIAL, EXTERNAL_MESSAGING, VIDEO_CONFERENCE, EXTERNAL_LINK), toutes bloquées par défaut.
- Demande possible par l'acheteur ou le vendeur de FUNDS_HELD à AWAITING_RECEIPT_CONFIRMATION (justification obligatoire). Les modérateurs n'accordent que les 5 catégories de base ; les admins peuvent accorder toutes les catégories, avec justification écrite pour les catégories sensibles.
- Durée : contact_permission_hours (72 h par défaut, réglable dans Paramètres). Expiration automatique (balayage « sweep ») à l'échéance ou à la fin de la commande (réception confirmée, annulation, remboursement) ; autorisation suspendue (non utilisable) pendant un litige.
- security.guard_text : le contenu détecté passe s'il est couvert par l'autorisation active de la commande de la conversation ; sinon il est bloqué avec request_permission, sans sanction quand une commande existe. Le contournement du paiement reste toujours bloqué.
- Interface : carte et formulaire de demande dans la commande et le chat (ContactPermission.tsx) ; écran admin /admin/autorisations (En attente, Actives, Historique, Incidents) ; décisions inscrites au journal d'audit et notifiées.
- Pas de rôle livreur (choix de l'utilisateur) : seule la catégorie DRIVER_CONTACT existe.

## Sécurité des accès (Super Admin unique, 2FA, invitations) — implémenté
- Super Admin unique : multiservicesdigi@gmail.com (activation par lien e-mailé 48 h, 2FA TOTP obligatoire). admin@kwabo.bj rétrogradé en Admin (accès métier conservés ; sauvegarde dans migrations_backup).
- Invitations Admin/Modérateur/Finance par e-mail réel (Emergent Resend), lien unique 48 h, statuts PENDING/ACCEPTED/EXPIRED/REVOKED/CANCELLED, renvoi/annulation.
- Gestion des accès (Super Admin) / Équipe lecture seule (Admin) : membres, invitations, historique filtrable.
- Révocation : sessions invalidées (token_version), connexion bloquée, réauth TOTP. 2FA optionnelle pour les autres membres ; codes de récupération ; anti-rejeu ; limitation des tentatives (e-mail+IP).
- Récupération contrôlée : backend/scripts/reset_super_admin.py (opérateur serveur, audité).

## Expo SDK 58 (expo 58.1.0) — mise à jour faite
- expo install --fix, expo-doctor 20/20, tsc strict propre (ScrollViewInstance, NamedStyles local, onRefresh void, ListEmptyComponent undefined).
- expo-router 58 : TabBar custom utilise emitter + navigateToTab.
