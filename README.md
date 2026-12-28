# Proluxe Pare-Brise et La Centrale des Pneus

Deux sites et un back-office dans une seule application Next.js.

| Adresse | Contenu |
| --- | --- |
| `/` | Proluxe Pare-Brise : vitrages, assurance, rendez-vous |
| `/centrale-des-pneus` | La Centrale des Pneus : boutique, atelier, rendez-vous |
| `/admin` | Calendrier, commandes, produits, factures, clients, fournisseurs, réglages |

Mise en ligne, étape par étape : [docs/ouvrir-le-site.md](docs/ouvrir-le-site.md).

## Lancer en local

Il faut Node 22, pnpm et une base PostgreSQL. Copier `.env.example` en `.env`, puis :

```bash
pnpm install
pnpm db:migrate
pnpm db:seed          # rayons de départ ; SEED_DEMO=1 ajoute des données de démonstration, en local seulement
pnpm admin:create     # crée le compte du back-office
pnpm dev
```

## Vérifier

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

Les tests utilisent une base à part, dont le nom finit par `_test`.

## Où changer quoi

- Téléphone, horaires, offre, note Google et tarifs de montage : dans `/admin/reglages`. Les valeurs de départ sont dans `lib/settings-defaults.ts`.
- Textes de Proluxe : `lib/proluxe-content.ts`. Textes de l'atelier : `lib/centrale-content.ts`.
- Couleurs des deux garages : `data-site` dans `styles/globals.css`. Couleurs des rayons : `lib/visuals.ts`.

## Factures

Une numérotation continue par garage. Une facture créée ne se modifie plus, elle se corrige par un avoir.
L'envoi automatique demande un mot de passe d'application Gmail par garage (voir `.env.example`). Sans lui, les factures se créent sans partir.
