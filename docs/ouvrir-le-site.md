# Ouvrir le site

Dans cet ordre. Aucune clé ne s'écrit dans le code ni dans un message : elles se collent dans Vercel, **Settings, Environment Variables**, environnement **Production**.

## 1. La base de données

1. Dans Vercel, ajouter Neon au projet (région Europe, Francfort).
2. Vérifier que `DATABASE_URL` (adresse avec `-pooler`) et `DATABASE_URL_UNPOOLED` (sans) existent.
3. Depuis l'ordinateur, avec ces deux adresses dans `.env` :

```bash
pnpm db:migrate
pnpm db:seed
```

Ne jamais mettre `SEED_DEMO=1` ici. Le script refuse de toute façon une base qui n'est pas locale.

## 2. Le compte du garage

1. Créer `BETTER_AUTH_SECRET` : une longue suite au hasard, au moins 32 caractères.
2. Mettre `ADMIN_PASSWORD` (8 caractères au moins) dans `.env`, lancer `pnpm admin:create`, puis effacer la ligne. Le pseudo est `admin`, ou celui d'`ADMIN_PSEUDO`.
3. Pour changer d'accès, relancer la commande : l'ancien pseudo et l'ancien mot de passe ne marchent plus.

## 3. Le domaine

1. L'acheter, puis l'ajouter dans Vercel, **Settings, Domains**, comme domaine principal.
2. Redéployer : les liens des mails et le retour de paiement prennent alors cette adresse.

L'offre gratuite de Vercel est réservée aux projets personnels. Un site de vente demande l'offre Pro.

## 4. Les mails

Un mot de passe d'application Google par boîte (Compte Google, Sécurité, validation en deux étapes activée).

| Variable | Valeur |
| --- | --- |
| `PROLUXE_SMTP_USER` | l'adresse Gmail de Proluxe |
| `PROLUXE_SMTP_PASSWORD` | son mot de passe d'application |
| `CENTRALE_SMTP_USER` | l'adresse Gmail de La Centrale |
| `CENTRALE_SMTP_PASSWORD` | son mot de passe d'application |
| `PIECES_SMTP_USER` | l'adresse Gmail de La Centrale des Pièces |
| `PIECES_SMTP_PASSWORD` | son mot de passe d'application |

Sans elles, le site fonctionne, mais aucun message ne part.

## 5. Le paiement

1. Dans Stripe, copier la clé secrète dans `STRIPE_SECRET_KEY`.
2. Créer un point d'écoute (webhook) vers `https://LE-DOMAINE/api/stripe`, avec ces événements :
   - `checkout.session.completed`
   - `checkout.session.async_payment_succeeded`
   - `checkout.session.expired`
   - `refund.created`
   - `refund.updated`
   - `refund.failed`
3. Copier son secret de signature dans `STRIPE_WEBHOOK_SECRET`.
4. Redéployer.

Commencer avec les clés d'essai : payer avec la carte `4242 4242 4242 4242`, puis rembourser une partie, puis le reste, depuis **Commandes**. Remplacer ensuite les **deux** clés par celles du mode réel.

Tant qu'une des deux clés manque, le choix « par carte » n'apparaît pas et les clients règlent à l'atelier.

## 6. Le rappel de la veille

`CRON_SECRET` : une autre longue suite au hasard. Vercel lance la tâche tous les jours vers 17 h ou 18 h, heure de Paris.

## 7. L'assistant

Facultatif : sans clé, la barre et la bulle n'apparaissent pas et tout se fait à la main.

1. Sur https://console.groq.com, créer un compte puis une clé. L'offre gratuite suffit : 100 demandes par jour au relevé
   de décembre 2026.
2. Dans Data Controls, activer « Zero Data Retention ».
3. Copier la clé dans `GROQ_API_KEY`.

Partent chez Groq : les phrases tapées, le code-barres d'une boîte inconnue et la photo de son étiquette. Jamais la base clients. La recherche par code-barres est gratuite dans la limite d'environ 100 demandes par jour ; un code déjà trouvé ne recompte pas. La page Confidentialité le dit dès que la clé est là.
L'IA prépare le geste, le garage l'accepte.

## 8. Dans le back-office, Réglages

La partie **Branchements** montre ce qui est relié et ce qui manque. À remplir pour chaque garage :

- horaires réels, pause de midi, jours de fermeture, voitures en même temps ;
- identité légale, SIRET, TVA, assurance ;
- médiateur de la consommation (obligatoire pour vendre à des particuliers) ;
- lien de la fiche Google, pour la demande d'avis ;
- voitures de prêt.

Puis les pneus, avec leur étiquette européenne.

## 9. Premier essai en vrai

1. Prendre un rendez-vous avec sa propre adresse, le confirmer au back-office, l'annuler depuis le mail.
2. Acheter un article à petit prix, le rembourser.
3. Faire une facture d'essai, puis son avoir : le numéro reste, c'est normal.
