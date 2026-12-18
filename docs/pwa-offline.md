# MemoKit PWA et mode hors ligne

## Architecture

MemoKit utilise le manifest App Router (`src/app/manifest.ts`), un service worker statique (`public/sw.js`) et une interface de repli autonome (`public/pwa/offline.html`). Le service worker est enregistré en production seulement; le développement conserve le fonctionnement normal du serveur et de HMR. Le logo horizontal affiché dans l’interface provient de `public/logo.png`; le favicon et les variantes carrées PWA proviennent de `public/icon.png`.

Le manifest déclare les icônes 192×192, 512×512 et maskable, le mode `standalone`, une orientation libre et les couleurs de MemoKit. Les navigateurs déterminent eux-mêmes si l’installation native est disponible. MemoKit utilise `beforeinstallprompt` quand le navigateur le fournit et affiche autrement les instructions d’installation manuelle adaptées à la plateforme.

## Cache réseau

Le cache de service worker, versionné `memokit-static-v7`, est réservé aux fichiers `/_next/static/`, `/pwa/` et au manifest. Les réponses doivent être réussies, de même origine, sans `Set-Cookie`, et ne pas porter `private` ou `no-store`; seuls les types de contenu statiques attendus (scripts, styles, images, polices et manifest) sont conservés.

Les navigations sont toujours demandées au réseau et ne sont jamais mises en cache. En cas d’échec réseau, le worker sert uniquement le shell hors ligne. Les requêtes autres que GET, les Server Actions, les routes API, les réponses Supabase et les pages authentifiées ne sont pas mises en cache. Une nouvelle version supprime uniquement les anciens caches `memokit-static-*`; elle ne modifie pas IndexedDB. Une mise à jour est proposée sans forcer le rechargement.

## IndexedDB et données sauvegardées

Le script `public/pwa/offline-store.js` gère la base `memokit-offline`, version 2. Ses magasins sont `memos`, `options`, `resources`, `attachments`, `queue`, `preferences`, `conflicts` et `syncState`. Les clés de données privées incluent l’identifiant du propriétaire. La base conserve les mémos et options des pages déjà consultées, les ressources effectivement chargées, les préférences utiles, l’outbox et l’état local de synchronisation. Elle ne contient pas de jeton Supabase.

La capture est limitée aux pages et ressources ouvertes par l’utilisateur; elle ne télécharge pas toute la bibliothèque ni toutes les pièces jointes. Les mémos sont capturés selon la pagination de l’application et les détails consultés sont aussi enregistrés. Une pièce jointe non téléchargée n’est pas disponible hors ligne.

Les créations locales utilisent un UUID stable côté client, les modifications conservent l’identifiant déjà chargé, et les opérations de mémo/favori sont regroupées lorsqu’elles n’ont pas encore été envoyées. La file conserve l’identifiant idempotent, le compte, l’appareil, la révision de base, le payload, le statut, les tentatives et les erreurs. Un envoi ambigu est rejoué avec le même identifiant et le même contenu; il n’est pas supprimé de l’outbox avant confirmation serveur. Les mises à jour successives et favoris en attente sont consolidés; une suppression tombstone reste séquencée après une création potentiellement acceptée. Les associations héritées sont incorporées au payload complet avant envoi.

La synchronisation bidirectionnelle au premier plan démarre à l’ouverture/authentification, après une mutation locale, au retour réseau, au focus et sur demande manuelle. Le serveur dérive l’identité depuis Supabase Auth, enregistre les installations, traite les mutations idempotentes, renvoie les changements à curseur et détecte les conflits de révision. Les snapshots distants ne remplacent pas un mémo avec des opérations locales non résolues. Les mémos, tags attachés aux mémos et favoris sont couverts; catégories, technologies, collections, bibliothèque, extensions, préférences et pièces jointes ne sont pas synchronisées par cette phase.

La vue hors ligne permet la recherche et les filtres locaux par type, catégorie, technologie, collection, tag, favoris et récents. Les ressources et mémos jamais chargés sont signalés comme indisponibles. Dans le shell autonome, le retour de connexion vérifie la navigation originale et recharge l’application authentifiée lorsqu’elle est de nouveau joignable.

## Comptes, session et limites de sécurité

Le gestionnaire de session associe la base locale à un seul identifiant utilisateur Supabase actif. Une transition de compte vide les magasins avant d’activer l’autre identifiant; une déconnexion explicitement reconnue vide les données privées. Si la vérification Supabase échoue faute de réseau, le gestionnaire ne considère pas cette erreur comme une déconnexion. Une nouvelle authentification Supabase reste impossible hors ligne: le marqueur local n’est ni un mot de passe, ni un jeton, ni une authentification parallèle.

Après une coupure réseau, l’interface autonome peut continuer à lire et modifier les données déjà disponibles pour le compte actif sur cet appareil. Cette continuité ne permet pas de vérifier une nouvelle identité auprès du serveur; les mutations restent dans l’outbox jusqu’au rétablissement du réseau et de la session du même compte. Une transition de compte efface l’espace local partagé, évitant de transmettre une file sous une autre identité. L’effacement des données locales dans les paramètres ou le shell hors ligne ne supprime aucune donnée Supabase.

**IndexedDB n’est pas chiffrée automatiquement au repos.** Toute personne ayant accès au profil navigateur ou aux outils de développement de l’appareil peut potentiellement examiner son contenu. Ne stockez pas de secrets dans les mémos. Les données peuvent également être supprimées par le navigateur, manquer d’espace ou être indisponibles en navigation privée. Les préférences et la file locale ne sont pas synchronisées à ce stade.

## Erreurs et compatibilité

L’absence d’IndexedDB, une erreur de quota ou une erreur d’écriture est présentée comme une erreur, sans annoncer que la sauvegarde a réussi. Le service worker et l’installation dépendent des capacités du navigateur et d’un contexte sécurisé (HTTPS, ou localhost pour les tests). Les instructions manuelles sont proposées quand l’invite native n’est pas fournie.

## Tester le mode hors ligne

1. Construire et démarrer la version de production (`npm run build`, puis `npm run start`).
2. Ouvrir MemoKit en HTTPS ou sur localhost, se connecter et consulter une liste de mémos, puis ouvrir quelques détails et ressources.
3. Vérifier dans les outils de développement que le service worker contrôle la page et qu’IndexedDB contient seulement le compte actif, les pages consultées et les opérations nécessaires.
4. Passer le navigateur en mode hors ligne. Recharger une navigation déjà visitée; le shell local doit apparaître. Tester recherche, filtres, création/modification, suppressions et favoris.
5. Recharger puis vérifier que les mutations restent en file et qu’aucune donnée distante n’est modifiée pendant la coupure.
6. Repasser en ligne; vérifier le retour vers l’application authentifiée, la reprise de l’outbox et la conservation du cache IndexedDB lors de la mise à jour du worker.
7. Tester une déconnexion explicite et un autre compte : les données locales du compte précédent ne doivent plus être visibles. Tester aussi le bouton d’effacement; le contenu Supabase doit rester intact.
8. Refaire les vérifications responsive à 320, 376, 430, 768, 1024 et 1440 px, ainsi qu’en mode standalone, sur les navigateurs réellement ciblés.

Les tests unitaires automatisés vérifient les filtres locaux et les limites de cache du service worker. Ils ne remplacent pas un test hors ligne réel dans chaque navigateur ou sur un appareil physique.

## Migration et limites de validation

La migration additive `20261218130000_phase14_memo_sync.sql` crée les structures et fonctions de synchro, mais n’a pas été appliquée sur Supabase Cloud. Un propriétaire doit vérifier le projet `ufabmbnmsmxhmkqixplz`, examiner la migration, puis l’appliquer manuellement via le Dashboard SQL avant d’activer la synchro en production. L’application retourne un état indisponible tant que les fonctions de cette migration n’existent pas. Aucun `db push` n’est lancé par ce projet.

Les tests unitaires valident la file IndexedDB, les filtres et le cache du worker. Ils ne constituent pas une preuve de synchronisation multiutilisateur réelle. L’environnement sans PostgreSQL local ni moteur de conteneur ne permet pas de valider ici les fonctions SQL, les politiques RLS ou les scénarios réels multiappareils. L’IndexedDB n’est pas chiffrée automatiquement.
