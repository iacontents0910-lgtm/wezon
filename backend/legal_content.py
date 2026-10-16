"""Initial content of KWABO legal documents (v1.0, June 2026).
DRAFTS to be validated by a lawyer admitted in Benin before final publication.
Placeholders {{key}} are replaced at render time with Admin → Paramètres legal information.
Body syntax: paragraphs separated by blank lines, lines starting with '- ' are bullets."""

REVIEW_NOTE = ("Projet de document : ce texte doit être validé par un avocat ou juriste compétent au Bénin avant "
               "sa publication définitive. Les références légales citées sont données à titre indicatif.")

CONTACT = "{{company_name}} — {{company_email}} — {{company_phone}} — {{company_address}}"

DOCS = [
    {
        "slug": "confidentialite", "title": "Politique de confidentialité", "requires_acceptance": True,
        "summary": "Quelles données KWABO collecte, pourquoi, avec qui elles sont partagées et vos droits.",
        "sections": [
            {"id": "responsable", "title": "1. Qui est responsable de vos données ?", "body":
                "Le responsable du traitement est {{company_name}}, {{company_legal_form}}, RCCM {{company_rccm}}, IFU {{company_ifu}}, dont le siège est situé {{company_address}}, qui exploite la plateforme KWABO.\n\nContact pour toute question relative à vos données : {{company_email}}."},
            {"id": "donnees", "title": "2. Données que nous collectons", "body":
                "Selon les fonctionnalités que vous utilisez, KWABO peut traiter :\n- Données de compte : nom, adresse e-mail, mot de passe (stocké sous forme chiffrée, jamais en clair), numéro de téléphone, ville, photo de profil fournie par Google si vous utilisez la connexion Google.\n- Données d'annonces : titre, description, catégorie, marque, modèle, numéro de série éventuel, prix, état, photos, ville de remise.\n- Messages échangés dans la messagerie KWABO, propositions de prix et messages de litige (texte et photos).\n- Données de commande : article, montant, mode de remise, étapes de la commande, code de réception, évaluations.\n- Données de paiement : référence de transaction, moyen de paiement choisi (Mobile Money), montant et statut. Les données de paiement sensibles sont traitées par notre prestataire de paiement et non stockées par KWABO.\n- Documents de propriété (factures, reçus, certificats, documents de garantie ou d'immatriculation) déposés par les vendeurs.\n- Déclarations du vendeur : textes acceptés, date et heure, versions des conditions, adresse IP, empreinte numérique du document.\n- Données techniques nécessaires au fonctionnement et à la sécurité : identifiants techniques, adresse IP, type d'appareil ou de navigateur, journaux de sécurité."},
            {"id": "documents-sensibles", "title": "3. Documents de propriété : un traitement confidentiel", "body":
                "Les justificatifs de propriété déposés par les vendeurs :\n- ne sont jamais publiés sur l'annonce ni visibles par les acheteurs, les autres vendeurs ou les visiteurs ;\n- sont stockés dans un espace privé, consultables uniquement par le vendeur concerné et par les membres habilités de l'équipe KWABO (Super Admin, Admin, Modérateur) au moyen de liens sécurisés à durée limitée ;\n- sont utilisés uniquement pour les contrôles de modération, la prévention de la fraude et le traitement des signalements ou litiges ;\n- sont conservés pendant la durée nécessaire à ces finalités et aux obligations légales applicables.\n\nChaque consultation par un membre de l'équipe est enregistrée dans un journal d'audit."},
            {"id": "finalites", "title": "4. Pourquoi nous utilisons vos données", "body":
                "- Créer et gérer votre compte, vous authentifier (e-mail et mot de passe, Google).\n- Publier et modérer les annonces.\n- Permettre la messagerie et la négociation entre acheteurs et vendeurs.\n- Exécuter les commandes, le paiement sécurisé, le blocage puis le versement des fonds, les remboursements.\n- Générer et conserver les déclarations du vendeur.\n- Prévenir la fraude et protéger les transactions, notamment par la détection automatique des tentatives d'échange de coordonnées hors plateforme.\n- Traiter les signalements, réclamations et litiges.\n- Respecter nos obligations légales et répondre aux demandes des autorités habilitées."},
            {"id": "bases", "title": "5. Fondements des traitements", "body":
                "Les traitements reposent, selon le cas, sur l'exécution des conditions d'utilisation et de vente que vous acceptez, sur le respect d'obligations légales, sur l'intérêt légitime de {{company_name}} à sécuriser la plateforme et prévenir la fraude, ou sur votre consentement lorsqu'il est requis.", "review": True},
            {"id": "partage", "title": "6. Avec qui vos données sont partagées", "body":
                "- L'autre partie à une transaction : nom, ville, évaluations et messages échangés dans KWABO. Vos coordonnées directes ne sont pas communiquées.\n- Nos prestataires techniques, dans la limite de leur mission : hébergement et stockage des fichiers, prestataire de paiement Mobile Money, Google pour la connexion avec un compte Google.\n- Les autorités administratives ou judiciaires, lorsque la loi l'exige ou sur demande légalement fondée.\n\nKWABO ne vend pas vos données personnelles."},
            {"id": "conservation", "title": "7. Durée de conservation", "body":
                "- Données de compte : pendant la durée d'utilisation du compte, puis pendant la durée nécessaire à nos obligations légales et à la gestion d'éventuels litiges.\n- Données de commandes, paiements, déclarations du vendeur et preuves d'acceptation : pendant la durée nécessaire à la preuve des transactions et aux obligations comptables et légales applicables.\n- Journaux de détection des tentatives de contournement : 180 jours maximum, sauf procédure en cours.\n\nUne demande de suppression peut ne pas être exécutée immédiatement lorsqu'une conservation est légalement nécessaire.", "review": True},
            {"id": "securite", "title": "8. Sécurité", "body":
                "Nous mettons en œuvre des mesures adaptées : mots de passe chiffrés, accès aux documents sensibles limité par rôle, liens de téléchargement à durée limitée, journal d'audit des actions sensibles, contrôles réalisés côté serveur. Aucun système n'étant infaillible, nous vous invitons à garder vos identifiants confidentiels."},
            {"id": "droits", "title": "9. Vos droits", "body":
                "Conformément à la réglementation béninoise sur la protection des données personnelles (notamment le Livre V du Code du numérique, loi n° 2017-20 du 20 avril 2018), vous pouvez demander l'accès à vos données, leur rectification, leur effacement lorsque c'est possible, ou vous opposer à certains traitements.\n\nPour exercer vos droits, écrivez à {{company_email}} en précisant votre demande et l'adresse e-mail de votre compte. Une preuve d'identité peut être demandée. Vous pouvez également saisir l'Autorité de Protection des Données à caractère Personnel (APDP) du Bénin.", "review": True},
            {"id": "stockage-local", "title": "10. Stockage local et cookies", "body":
                "L'application conserve sur votre appareil les éléments techniques nécessaires à son fonctionnement : jeton de session pour rester connecté et préférence d'apparence (clair, sombre, automatique). KWABO n'utilise pas de cookies publicitaires."},
            {"id": "modifications", "title": "11. Modification de la politique", "body":
                "Cette politique peut évoluer. La date de mise à jour et la version sont indiquées en haut du document. En cas de modification importante, votre acceptation pourra vous être de nouveau demandée dans l'application."},
        ],
    },
    {
        "slug": "cgu", "title": "Conditions Générales d'Utilisation", "requires_acceptance": True,
        "summary": "Les règles d'utilisation de KWABO pour tous les membres.",
        "sections": [
            {"id": "objet", "title": "1. Objet", "body":
                "KWABO est une plateforme en ligne de mise en relation entre particuliers et professionnels souhaitant acheter, vendre ou échanger des biens au Bénin. Elle est exploitée par {{company_name}}.\n\nKWABO fournit des outils : publication d'annonces, messagerie, négociation de prix, paiement sécurisé avec blocage des fonds, code de réception, signalement, litiges et modération. Sauf mention contraire, {{company_name}} n'est pas le vendeur des biens proposés : chaque vendeur reste la personne qui propose et vend son bien."},
            {"id": "compte", "title": "2. Création et sécurité du compte", "body":
                "- L'inscription se fait par e-mail et mot de passe ou avec un compte Google. Une connexion par numéro de téléphone peut être proposée lorsqu'elle est disponible.\n- Vous devez fournir des informations exactes et à jour.\n- Vous êtes responsable de la confidentialité de vos identifiants et des actions réalisées depuis votre compte.\n- L'inscription implique l'acceptation des présentes CGU, des CGV et de la Politique de confidentialité."},
            {"id": "interdits", "title": "3. Comportements interdits", "body":
                "Il est notamment interdit de :\n- publier des annonces frauduleuses, trompeuses ou comportant de fausses informations ;\n- proposer des biens volés, d'origine douteuse, contrefaits, interdits par la loi ou dont vous n'avez pas le droit de disposer ;\n- usurper l'identité d'une autre personne ;\n- tenter de contourner le paiement sécurisé ou d'échanger des coordonnées pour conclure la transaction hors de KWABO ;\n- manipuler les systèmes de la plateforme (évaluations, codes, statuts) ;\n- envoyer du spam, des messages abusifs, menaçants ou illégaux."},
            {"id": "vendeurs", "title": "4. Obligations des vendeurs", "body":
                "Le vendeur s'engage à :\n- être propriétaire du bien ou disposer du droit légal de le vendre ;\n- garantir l'origine licite du bien ;\n- publier une annonce exacte : photos réelles, description, prix et état conformes ;\n- accepter les trois déclarations obligatoires avant publication (propriété, responsabilité, respect de la législation) ;\n- fournir un justificatif de propriété lorsque KWABO le demande ;\n- remettre ou expédier l'article dans les conditions annoncées."},
            {"id": "acheteurs", "title": "5. Obligations des acheteurs", "body":
                "L'acheteur s'engage à :\n- fournir des informations exactes ;\n- payer via le paiement sécurisé de KWABO ;\n- vérifier raisonnablement l'article à la réception ;\n- ne transmettre son code de réception au vendeur qu'après avoir reçu et vérifié l'article ;\n- signaler rapidement tout problème via la commande concernée."},
            {"id": "messagerie", "title": "6. Messagerie et protection anti-contournement", "body":
                "Pour protéger les transactions, l'échange de coordonnées (numéros, e-mails, liens, comptes de messageries ou réseaux externes, adresses personnelles) destiné à poursuivre l'échange hors de KWABO n'est pas autorisé. Les messages sont analysés automatiquement avant envoi.\n\nUn message concerné peut être bloqué. Une tentative avérée entraîne une suspension temporaire de la messagerie : 24 heures la première fois, 72 heures la deuxième, 7 jours ensuite avec examen par la modération. Aucune suppression de compte n'est décidée sur la seule base d'une détection automatique. Une suspension de la messagerie ne vous empêche pas de répondre dans un litige en cours."},
            {"id": "moderation", "title": "7. Modération", "body":
                "KWABO peut notamment : examiner une annonce, la mettre en attente, demander des justificatifs ou des informations, suspendre ou retirer une annonce, signaler un risque, traiter les signalements, suspendre un compte en cas de comportement suspect ou interdit. Les décisions sont motivées et enregistrées dans un historique. Voir la Politique de modération."},
            {"id": "responsabilite", "title": "8. Responsabilité", "body":
                "Chaque utilisateur est responsable des contenus qu'il publie et des engagements qu'il prend. {{company_name}} met en œuvre des moyens raisonnables pour assurer le bon fonctionnement et la sécurité de KWABO, sans garantir l'absence totale d'interruption. Rien dans les présentes ne limite la responsabilité de {{company_name}} au-delà de ce que permet la loi applicable.", "review": True},
            {"id": "resiliation", "title": "9. Suspension et fermeture de compte", "body":
                "Vous pouvez demander la fermeture de votre compte à {{company_email}}. KWABO peut suspendre un compte en cas de manquement aux présentes conditions, après examen. Les commandes en cours sont traitées jusqu'à leur terme."},
            {"id": "droit", "title": "10. Droit applicable", "body":
                "Les présentes CGU sont soumises au droit béninois. En cas de différend, une solution amiable est recherchée en priorité ; à défaut, les juridictions compétentes du Bénin peuvent être saisies, sous réserve des règles protectrices applicables aux consommateurs.", "review": True},
        ],
    },
    {
        "slug": "cgv", "title": "Conditions Générales de Vente", "requires_acceptance": True,
        "summary": "Comment se déroule un achat sur KWABO, du paiement au versement au vendeur.",
        "sections": [
            {"id": "roles", "title": "1. Les rôles de chacun", "body":
                "- KWABO / {{company_name}} : exploitant de la plateforme. Il fournit l'outil de commande, le paiement sécurisé avec blocage des fonds, le code de réception, la médiation en cas de litige et la modération.\n- Le vendeur : la personne qui propose le bien et en est responsable.\n- L'acheteur : la personne qui acquiert le bien.\n\nLe contrat de vente est conclu entre le vendeur et l'acheteur."},
            {"id": "commande", "title": "2. Commande et prix", "body":
                "L'acheteur commande depuis l'annonce, au prix affiché ou au prix convenu après négociation dans la messagerie. Avant de payer, il voit le récapitulatif : prix de l'article, frais de livraison éventuels fixés par le vendeur et frais de service KWABO. Le montant total affiché est celui débité.\n\nLe vendeur est informé du montant qu'il percevra, déduction faite de la commission KWABO."},
            {"id": "paiement", "title": "3. Paiement sécurisé", "body":
                "Le paiement s'effectue par Mobile Money (MTN MoMo, Moov Money) via un prestataire de paiement. Une fois le paiement confirmé, les fonds sont bloqués par KWABO : ils ne sont pas versés au vendeur tant que la réception n'a pas été confirmée selon la procédure ci-dessous."},
            {"id": "remise", "title": "4. Remise ou livraison", "body":
                "Selon les options de l'annonce, l'article est remis en main propre ou livré par le vendeur, avec les frais de livraison qu'il a indiqués. KWABO ne réalise pas lui-même la livraison. Le vendeur indique dans la commande qu'il a remis ou expédié l'article."},
            {"id": "code", "title": "5. Réception et code de confirmation", "body":
                "Chaque commande comporte un code de réception unique, visible uniquement par l'acheteur dans Compte → Mes achats → commande.\n- Après avoir reçu et vérifié l'article, l'acheteur transmet son code au vendeur (bouton « Envoyer mon code de réception »).\n- Le vendeur saisit le code dans la commande ; le système le vérifie.\n- Le code est à usage unique ; après plusieurs essais erronés, il est bloqué et KWABO examine la commande.\n\nLa transmission du code vaut confirmation de réception."},
            {"id": "versement", "title": "6. Versement au vendeur", "body":
                "Après validation du code, le paiement devient éligible. Le versement est ensuite validé manuellement par l'équipe KWABO, avec une double validation au-delà d'un certain montant. Aucun versement n'est possible sans confirmation de réception par code."},
            {"id": "annulation", "title": "7. Annulation, litiges et remboursements", "body":
                "Avant l'expédition, une commande peut être annulée par le vendeur ou par KWABO ; l'acheteur est alors remboursé. Si un problème survient après l'expédition, l'acheteur peut ouvrir un litige depuis la commande avant d'avoir transmis son code. Les fonds restent bloqués pendant l'examen. KWABO examine les éléments fournis par les deux parties et décide soit d'un remboursement, soit de la poursuite de la vente. Voir la page Retours et remboursements."},
            {"id": "declaration", "title": "8. Déclaration du vendeur", "body":
                "Pour chaque annonce, le vendeur accepte des déclarations de propriété, d'origine licite et de responsabilité. Une déclaration PDF est générée et conservée ; l'acheteur peut la télécharger après confirmation de la réception. Ce document est une preuve de déclaration et de traçabilité ; il ne constitue pas une garantie juridique absolue de propriété."},
            {"id": "consommateur", "title": "9. Information et protection du consommateur", "body":
                "Les informations essentielles (identité du vendeur sur la plateforme, caractéristiques du bien, prix total, modalités de paiement et de remise) sont présentées avant la commande. Les droits dont bénéficient les consommateurs en vertu de la loi béninoise, notamment la loi n° 2007-21 du 16 octobre 2007 portant protection du consommateur et les dispositions du Code du numérique relatives au commerce électronique, s'appliquent lorsque leurs conditions sont réunies, en particulier lorsque le vendeur est un professionnel.", "review": True},
        ],
    },
    {
        "slug": "retours", "title": "Retours et remboursements", "requires_acceptance": False,
        "summary": "Version simple : que faire si un achat se passe mal.",
        "sections": [
            {"id": "retour", "title": "Puis-je retourner un article ?", "body":
                "KWABO ne propose pas de retour automatique. Si l'article pose problème, signalez-le avant de transmettre votre code de réception. Selon le cas, KWABO peut demander le retour de l'article au vendeur dans le cadre de l'examen du litige."},
            {"id": "cas", "title": "Dans quels cas signaler un problème ?", "body":
                "- Article non reçu.\n- Article différent de l'annonce.\n- Article présentant un défaut important non mentionné.\n- Toute autre situation où la vente ne s'est pas déroulée comme prévu."},
            {"id": "comment", "title": "Comment signaler un problème ?", "body":
                "Compte → Mes achats → commande concernée → « Signaler un problème ». Décrivez la situation et ajoutez des photos dans le fil du litige. Le vendeur et l'équipe KWABO peuvent y répondre."},
            {"id": "paye", "title": "Quand le vendeur est-il payé ?", "body":
                "Seulement après que vous lui avez transmis votre code de réception et que le système l'a validé, puis après validation par KWABO. Tant que vous n'avez pas donné votre code, l'argent reste bloqué."},
            {"id": "remboursement", "title": "Comment fonctionne le remboursement ?", "body":
                "Si la commande est annulée avant l'expédition, ou si KWABO décide d'un remboursement après examen d'un litige, le montant est remboursé via le moyen de paiement utilisé, après validation par l'équipe financière. Aucun remboursement n'est automatique lorsqu'une vérification est nécessaire."},
            {"id": "attention", "title": "Important", "body":
                "Ne transmettez jamais votre code avant d'avoir vérifié l'article. Une fois le code validé, la réception est confirmée et le litige n'est plus possible depuis la commande. Les paiements effectués hors KWABO ne sont pas protégés."},
        ],
    },
    {
        "slug": "mentions-legales", "title": "Mentions légales", "requires_acceptance": False,
        "summary": "Identification de l'éditeur de KWABO.",
        "sections": [
            {"id": "editeur", "title": "Éditeur", "body":
                "- Dénomination : {{company_name}}\n- Sigle : {{company_sigle}}\n- Forme juridique : {{company_legal_form}}\n- RCCM : {{company_rccm}} (Registre du commerce de {{company_rccm_office}})\n- IFU : {{company_ifu}}\n- Siège social : {{company_address}}\n- Gérant, directeur de la publication : {{company_manager}}\n- Régime fiscal : {{company_tax_regime}} — {{company_tax_center}}"},
            {"id": "contact", "title": "Contact", "body": "- E-mail : {{company_email}}\n- Téléphone : {{company_phone}}"},
            {"id": "hebergement", "title": "Hébergement", "body":
                "Hébergeur : {{company_host}}\n\nLes informations relatives à l'hébergeur doivent être complétées avant la mise en production.", "review": True},
            {"id": "propriete", "title": "Propriété intellectuelle", "body":
                "La marque, le logo et les éléments graphiques de KWABO sont protégés. Les contenus publiés par les utilisateurs (photos, descriptions) restent sous leur responsabilité ; en les publiant, ils autorisent leur affichage sur KWABO pour les besoins du service."},
        ],
    },
    {
        "slug": "cadre-legal", "title": "Cadre légal et responsabilités", "requires_acceptance": False,
        "summary": "Qui est responsable de quoi sur KWABO.",
        "sections": [
            {"id": "vendeur", "title": "Responsabilité du vendeur", "body":
                "Le vendeur est notamment responsable :\n- de la propriété du bien ou de son droit de le vendre ;\n- de l'origine licite du bien ;\n- de l'exactitude de l'annonce et de l'état réel du produit ;\n- des informations qu'il fournit ;\n- du respect des lois applicables."},
            {"id": "acheteur", "title": "Responsabilité de l'acheteur", "body":
                "L'acheteur est notamment responsable :\n- de l'exactitude de ses informations ;\n- de ses paiements ;\n- de la vérification raisonnable du produit à la réception ;\n- de la transmission de son code de réception uniquement après vérification ;\n- de l'utilisation correcte des outils de la plateforme."},
            {"id": "kwabo", "title": "Rôle de {{company_name}} / KWABO", "body":
                "{{company_name}} :\n- exploite la plateforme et fournit les fonctionnalités décrites dans les CGU et CGV ;\n- met en place des mécanismes de sécurité : paiement avec blocage des fonds, code de réception, détection des tentatives de contournement ;\n- modère les annonces et peut demander des justificatifs ;\n- peut suspendre ou retirer des annonces ou des comptes selon ses règles ;\n- traite les signalements et les litiges ;\n- conserve les preuves nécessaires (déclarations, historiques, journaux) ;\n- coopère avec les autorités lorsque la loi l'exige.\n\nCes mécanismes ne suppriment pas les responsabilités que la loi attribue à {{company_name}} en tant qu'opérateur de plateforme."},
            {"id": "declaration", "title": "La déclaration du vendeur", "body":
                "Avant chaque publication, le vendeur déclare être propriétaire du bien ou avoir le droit de le vendre, en garantir l'origine licite, être responsable des informations fournies et respecter les règles de KWABO. La déclaration est enregistrée avec l'utilisateur, l'annonce, la date et l'heure, la version des conditions et celle de la déclaration, puis générée en PDF.\n\nCe document est une preuve de déclaration et de traçabilité. Il ne constitue pas une preuve absolue de propriété, ni une exonération de responsabilité de {{company_name}}."},
            {"id": "textes", "title": "Textes de référence", "body":
                "KWABO s'inscrit notamment dans le cadre du Code du numérique de la République du Bénin (loi n° 2017-20 du 20 avril 2018), qui encadre le commerce électronique et la protection des données personnelles, et des textes béninois relatifs à la protection du consommateur.", "review": True},
        ],
    },
    {
        "slug": "regles", "title": "Règles de la plateforme et produits interdits", "requires_acceptance": False,
        "summary": "Ce qui est interdit sur KWABO et comment nous modérons.",
        "sections": [
            {"id": "produits", "title": "Biens interdits", "body":
                "- Biens volés ou d'origine suspecte.\n- Contrefaçons.\n- Produits interdits ou soumis à restriction par la loi (armes, stupéfiants, médicaments, documents officiels, etc.).\n- Produits frauduleux ou dangereux.\n- Biens dont le vendeur n'a pas le droit de disposer.", "review": True},
            {"id": "comportements", "title": "Comportements interdits", "body":
                "- Annonces trompeuses ou fausses informations.\n- Échange de coordonnées pour conclure hors de KWABO.\n- Spam, harcèlement, menaces.\n- Toute activité illégale."},
            {"id": "signaler", "title": "Signaler une annonce", "body":
                "Sur chaque annonce, « Signaler cette annonce » permet d'indiquer : suspicion de vol, contrefaçon, produit interdit, fausse propriété, description trompeuse, document suspect ou autre problème. Le signalement est confidentiel et crée un dossier de modération."},
            {"id": "mesures", "title": "Mesures possibles", "body":
                "Selon la situation, KWABO peut : examiner l'annonce, demander des justificatifs ou des informations, mettre l'annonce en attente, la suspendre, la réactiver, la retirer, escalader le dossier, suspendre la messagerie ou le compte, et coopérer avec les autorités lorsque la loi l'exige. Chaque décision est historisée avec son motif."},
            {"id": "contestation", "title": "Contester une décision", "body":
                "Vous pouvez contester une décision de modération en écrivant à {{company_email}}, en indiquant la référence de l'annonce ou de la commande. La demande est examinée par un membre de l'équipe."},
        ],
    },
]
