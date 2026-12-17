# MemoKit

MemoKit (Personal Developer Knowledge Manager) est un espace personnel pour centraliser les commandes, extraits de code, configurations, procédures et notes techniques d’un développeur.

MemoKit fournit une interface française responsive, l’authentification Supabase et la gestion des mémos connectée à PostgreSQL/RLS.

## Prérequis

- Node.js 20.9 ou supérieur (Next.js 16)
- npm
- Le projet Supabase MemoKit configuré avec les migrations existantes

## Démarrage local

```bash
npm install
npm run dev
```

Ouvrez <http://localhost:3000>. Pour créer le build de production, exécutez `npm run build`, puis `npm start`.

## Variables d’environnement Supabase

Copiez `.env.example` vers `.env.local` et vérifiez les valeurs du projet Supabase : l’URL dans **Project Settings → Data API**, et la clé publishable `sb_publishable_...` dans **Project Settings → API Keys**.

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

L’URL et la clé publishable sont publiques par conception et servent au client Supabase; elles ne remplacent pas les contrôles RLS. Ne placez jamais une clé `service_role` ou une clé secrète dans une variable `NEXT_PUBLIC_*`. `NEXT_PUBLIC_SITE_URL` doit correspondre à l’origine déclarée dans Supabase Auth pour les redirections.

## Architecture

La conception des tables, des relations, des migrations, des règles RLS et les procédures locales sont décrites dans [docs/database-architecture.md](docs/database-architecture.md).

- `src/app`: App Router, pages marketing, authentification préparatoire et espace de travail
- `src/components`: composants d’interface, navigation, états vides et thème
- `src/features`: emplacements prévus pour les domaines fonctionnels
- `src/lib/supabase`: client navigateur, client serveur et renouvellement de session dans `src/proxy.ts`
- `src/lib/env.ts`: validation Zod des variables Supabase à la demande
- `supabase/migrations`: migrations SQL versionnées du socle de données
- `tests`: emplacements unitaires, intégration et e2e

Le proxy renouvelle les jetons avec `auth.getClaims()` et transmet les cookies. Les Server Actions et Server Components vérifient également la session; les données personnelles restent protégées par PostgreSQL Row Level Security.

## Pages de l’espace

- `/` accueil public
- `/connexion` et `/inscription` avec Supabase Auth
- `/dashboard`, `/memos`, `/favoris`, `/recents`, `/tags`
- `/categories`, `/technologies`, `/collections`, `/parametres`

Les listes générale, favoris, recherches, résultats filtrés par catégorie/technologie/collection/tag, mémos récents et tags sont filtrés/paginés côté serveur. Les aperçus visuels de la page d’accueil restent des illustrations et ne représentent pas des données réelles.

## Commandes qualité

```bash
npm run lint
npm run typecheck
npm run test:unit
npm run build
```

## Auth et fournisseurs OAuth

La confirmation email est requise avant d’accéder aux routes privées. Pour Google ou GitHub, créez les identifiants OAuth auprès du fournisseur, configurez le fournisseur dans **Authentication → Sign In / Providers** du projet Supabase et définissez les URL de redirection autorisées. Aucun fournisseur OAuth n’est opérationnel dans cette version.

## État du schéma

Le socle SQL existant contient les tables applicatives, des politiques RLS, le stockage privé des pièces jointes et les données initiales officielles. La migration additive Phase 09 ajoute l’historique de consultation et les fonctions de recherche; elle n’est pas appliquée au projet Supabase distant.

## Authentification

L’inscription, la confirmation email, la connexion, la récupération du mot de passe, la déconnexion et la protection des routes sont documentées dans [docs/authentication.md](docs/authentication.md).

## Gestion des mémos

La création, l’édition, la recherche, les favoris, les tags, les révisions et la suppression logique sont décrits dans [docs/memo-management.md](docs/memo-management.md).

## Supabase Cloud

Les migrations sont destinées au projet Supabase MemoKit. Toutes les commandes doivent cibler explicitement `--remote`; aucune commande locale Docker, WSL 2 ou PostgreSQL n’est requise.

```powershell
npm run db:status
npm run db:push:dry-run
npm run db:push
npm run db:lint:remote
npm run db:advisors
npm run db:types:remote
```
