# Activer le paiement Mobile Money réel (FedaPay)

Le code FedaPay est déjà branché. Tant que les clés sont vides, KWABO reste en
**paiement simulé**. Dès que vous renseignez la clé secrète, l'app bascule
automatiquement sur le vrai encaissement MTN MoMo / Moov Money.

## 1. Créer le compte
- Inscrivez-vous sur https://www.fedapay.com puis vérifiez l'e-mail.
- Restez en **mode Test (Sandbox)** pour commencer.

## 2. Récupérer les clés (section API du tableau de bord)
- Clé secrète de test (`sk_sandbox_...`).
- Créez un **Webhook** pointant vers :
  `https://VOTRE-DOMAINE/api/webhooks/fedapay`
  et cochez les événements `transaction.approved`, `transaction.declined`,
  `transaction.canceled`. Copiez le secret du webhook.

## 3. Renseigner les variables (backend/.env en préview, puis Secrets en production)
```
FEDAPAY_ENV=sandbox            # puis "live" en production
FEDAPAY_SECRET_KEY=sk_sandbox_xxx
FEDAPAY_WEBHOOK_SECRET=whsec_xxx   # (optionnel mais recommandé)
PUBLIC_API_URL=https://VOTRE-DOMAINE
```
En production : bouton **Publish** → onglet **Secrets** pour y mettre les clés live.

## 4. Tester en sandbox
- Numéros de succès : `64000001` (MTN), `66000001` (Moov).
- Le flux complet (webhook) n'est testable **qu'après déploiement** (bouton Publish),
  car FedaPay doit pouvoir rappeler votre serveur public.

## Fonctionnement
- `POST /api/orders/{id}/pay` : si clé présente → crée une transaction FedaPay et
  renvoie `{ mode:"fedapay", payment_url }` ; l'app ouvre la page de paiement.
- `POST /api/webhooks/fedapay` : à la confirmation `approved`, l'escrow est validé
  (fonds sécurisés) de façon idempotente. La confirmation ne se fie jamais au
  simple retour navigateur — elle revérifie la transaction côté FedaPay.
- Sans clé : `{ mode:"simulated" }`, comportement actuel inchangé.
