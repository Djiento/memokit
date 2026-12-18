# MemoKit Phase 14 — Synchronisation

## Périmètre et état de déploiement

La synchronisation prévue couvre les mémos, leurs tags associés et les favoris. Elle ne synchronise pas les catégories, technologies, collections, bibliothèque technologique, extensions/plugins, préférences ni pièces jointes. Les fichiers restent dans le bucket privé existant et ne sont jamais transférés automatiquement par le moteur.

Le code client et serveur et la migration additive `supabase/migrations/20261218130000_phase14_memo_sync.sql` sont présents dans le dépôt. L’état réel de son application sur Supabase Cloud n’a pas été vérifié pendant cette phase; la dernière information fournie par le propriétaire indique que l’historique est synchronisé jusqu’à cette migration. Aucun test PostgreSQL ni test réel multiappareils n’a été exécuté dans cet environnement; les tests unitaires ne prouvent pas le déploiement distant.

## Architecture

- `public/pwa/offline-store.js` conserve les données par compte dans IndexedDB et réutilise le seul magasin `queue` de la Phase 13. La version IndexedDB est 2; les magasins `conflicts` et `syncState` sont ajoutés sans effacer les anciens magasins.
- Les opérations en attente sont regroupées par mémo lorsqu’elles n’ont jamais été envoyées. Les mutations ambiguës conservent leur ID et leur payload d’origine pour un rejeu idempotent. Les suppressions logiques restent ordonnées après une création possiblement acceptée.
- `src/features/offline/sync-coordinator.tsx` lance la synchronisation à l’ouverture authentifiée du dashboard, à la suite d’une mutation, au retour réseau, au focus et sur demande manuelle. Une seule synchronisation est active par compte dans l’onglet; les reprises utilisent un curseur et des lots bornés.
- `POST /api/sync` utilise la session Supabase SSR, rejette une origine différente et vérifie que le compte fourni correspond à `auth.getUser()`. Le navigateur ne reçoit aucun rôle de service.
- La migration crée `sync_devices`, `memo_sync_operations`, `memo_sync_changes` et `memo_sync_conflicts`. Le compte SQL est dérivé de `auth.uid()`. Chaque appareil possède un curseur confirmé et un curseur maximal remis au client; les triggers mémorisent des snapshots après modifications de mémos, associations de tags, noms/couleurs de tags et favoris.
- Les mutations sont traitées dans une fonction transactionnelle. Une clé d’opération unique par compte évite de répéter l’effet métier après une réponse réseau perdue. Les changements distants sont paginés avant l’acknowledgement du curseur.

## États et traitement de la file

`PENDING` attend l’envoi; `PROCESSING` identifie une tentative en cours; `FAILED` conserve un refus explicite; `CONFLICT` attend un choix utilisateur. Les opérations ne sont retirées qu’après un résultat `ACCEPTED`. Une coupure libère l’opération avec temporisation puis elle est rejouée avec le même ID. Les erreurs Supabase Auth transitoires sont renvoyées comme indisponibilité temporaire, pas comme une déconnexion; la file reste persistée et le prochain événement `online`, focus ou timer relance la synchro. Une session réellement absente/expirée reste une erreur d’authentification; la reconnexion est nécessaire avant l’envoi et aucune mutation locale n’est supprimée. Une action Retenter crée une nouvelle clé d’idempotence et reprend le payload local actuel après un échec explicite. Les modifications et favoris non envoyés peuvent être consolidés; un mémo avec un conflit ou une opération non résolue n’est pas écrasé par un snapshot distant.

Une suppression est un tombstone versionné, pas une suppression physique. Une création qui a peut-être déjà été acceptée est rejouée à l’identique avant d’envoyer son tombstone, évitant la résurrection du mémo.

## Conflits

Les modifications et suppressions sont comparées à la révision serveur connue. Si cette base n’est plus courante, le serveur conserve le payload local et le snapshot distant comme conflit; il ne choisit pas silencieusement le gagnant d’après les dates. Les paramètres affichent les deux versions et permettent de conserver le contenu local comme nouvelle révision ou de conserver le distant. Un nouveau changement distant pendant le choix actualise le conflit et impose une nouvelle confirmation.

Les favoris utilisent des insertions/suppressions idempotentes et une contrainte unique `(owner_id, memo_id)`. Ils ne constituent pas une révision de contenu concurrente.

Le journal `memo_sync_changes` n’a pas encore de politique de purge : son volume croît avec les mutations. Une politique de rétention nécessitera une stratégie de resynchronisation complète pour les appareils qui resteraient hors ligne au-delà de cette rétention.

## Appareils et sécurité

L’identifiant UUID persistant distingue une installation; le nom peut être modifié. La liste montre création, dernière activité, dernière synchronisation et révocation. Révoquer un appareil bloque ses prochains RPC mais ne supprime ni son compte ni les données du compte.

L’ID de l’appareil n’est jamais une authentification. Chaque appel exige la session Supabase Auth; les fonctions définissent `search_path`, vérifient `auth.uid()` et l’appareil actif. Les nouvelles tables ont RLS activée, les privilèges directs sont révoqués et seuls les RPC nécessaires sont exécutables par `authenticated`. Aucun token n’est écrit dans IndexedDB. Lors d’un changement de compte, l’espace IndexedDB partagé est vidé avant de servir le nouvel utilisateur.

**Limite importante : IndexedDB n’est pas chiffrée automatiquement.** Un utilisateur de l’appareil ou du profil navigateur peut lire les données locales. L’effacement local et la révocation d’appareil ne sont pas un effacement cryptographique des copies ou sauvegardes du navigateur.

## Configuration des emails

Définir `NEXT_PUBLIC_SITE_URL=https://memokit.vercel.app` dans l’environnement de production Vercel. Le serveur utilise `http://localhost:3000` en développement, `VERCEL_URL` pour un preview sans URL explicite, et refuse localhost ou HTTP si l’environnement est en production. `SITE_URL` demeure un alias serveur de compatibilité.

Le propriétaire doit configurer manuellement le Site URL et les Redirect URLs dans **Supabase → Authentication → URL Configuration** pour le projet `ufabmbnmsmxhmkqixplz`, y compris les URLs de preview qu’il autorise. Le flux continue par `/auth/callback` avec PKCE. Ce dépôt ne modifie pas le Dashboard Supabase ni les réglages Vercel.

## Application manuelle de la migration

1. Vérifier que le projet affiché est exactement `ufabmbnmsmxhmkqixplz`.
2. Examiner `supabase/migrations/20261218130000_phase14_memo_sync.sql` et vérifier son ordre après les migrations Phase 12.
3. Le propriétaire applique cette migration manuellement dans l’éditeur SQL du Dashboard Supabase.
4. Vérifier ensuite les tables, fonctions, privilèges, RLS et la première synchronisation avec deux sessions de test distinctes.

Ne pas exécuter `supabase db reset --remote`, ne pas pousser la migration depuis l’application et ne pas appliquer cette migration à un autre projet. L’historique de production n’a pas été interrogé pendant cette session. La dernière information communiquée au projet indique qu’il est synchronisé jusqu’à la Phase 14; la procédure ci-dessus reste réservée à l’application manuelle autorisée.

## Dépannage

- **API 503 / migration requise** : vérifier manuellement que la migration est appliquée au projet autorisé et que ses RPC existent.
- **Appareil révoqué** : l’installation ne synchronise plus; un nouveau navigateur/profil possède un autre UUID d’appareil.
- **File qui reste en attente** : vérifier le réseau, la session du même compte, l’état de l’appareil et les opérations `FAILED`/`CONFLICT` dans les paramètres.
- **Liens email localhost** : vérifier `NEXT_PUBLIC_SITE_URL` dans l’environnement de déploiement, puis le Site URL et les Redirect URLs du Dashboard; les valeurs du Dashboard ne sont pas contrôlées par le code.
- **Perte ou effacement IndexedDB** : les opérations jamais confirmées peuvent être irrécupérables si le stockage local est supprimé avant leur synchronisation.

## Vérifications

Les tests unitaires couvrent la file locale, la consolidation, la reprise d’une création ambiguë avant suppression, la protection des mutations locales contre un snapshot distant, l’isolation locale de compte, l’identifiant d’appareil, le cache PWA et la construction des URL. Ils ne valident pas les fonctions SQL, RLS, les interruptions réseau réelles, les sessions de plusieurs utilisateurs ni l’installation sur appareils physiques. Ces tests restent nécessaires avant d’annoncer la synchronisation de production comme vérifiée.
