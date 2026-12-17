# Gestion des mémos

## Modèle utilisé

Le module utilise `memos`, `categories`, `technologies`, `collections`, `tags`, `memo_tags`, `favorites` et `memo_revisions`. La migration additive Phase 09 ajoute `user_recent_memos` pour les dernières consultations.

- `memos.technology_id` est obligatoire; sa catégorie est dérivée de `technologies.category_id`.
- `memos.collection_id` est nullable. Une collection disponible doit appartenir à l’utilisateur et à la technologie choisie.
- les types et visibilités sont les ENUMs générés par Supabase;
- le propriétaire est toujours issu de `auth.getUser()` côté serveur;
- la base valide les relations par clés étrangères et triggers et filtre chaque opération par RLS.

La migration `20261216100000_phase08_organization_catalog.sql` ajoute un catalogue officiel de catégories et de technologies. Les technologies officielles consultables peuvent être ajoutées ou retirées de l’espace personnel; seules les technologies ajoutées et les technologies personnelles apparaissent dans les formulaires de mémo. Le catalogue global est en lecture seule pour les utilisateurs. Les catégories et technologies personnelles restent rattachées à `auth.uid()`. Les pages Catégories, Technologies et Collections permettent de rechercher, créer et modifier les éléments personnels; seules les catégories/technologies sans relations bloquantes peuvent être archivées.

Les collections sont personnelles et facultatives. Lorsqu’une collection est supprimée, la fonction `soft_delete_memo_collection` retire d’abord l’association des mémos du propriétaire puis archive la collection; les mémos et leur contenu sont conservés. Une collection ne peut être déplacée vers une autre technologie que si aucun mémo ne lui est encore associé.

## Fonctionnalités

- Types : `COMMAND`, `CODE`, `CONFIGURATION`, `PROCEDURE`, `NOTE`, `SQL`, `SHORTCUT`.
- Les mémos texte utilisent Markdown via `react-markdown` et `remark-gfm`; les blocs de code sont colorés avec `rehype-highlight`.
- Les commandes, snippets, configurations et requêtes SQL utilisent CodeMirror 6 avec numéros de ligne, indentation, coloration selon le langage et aperçu coloré. L’éditeur est chargé à la demande; les langages pris en charge incluent shell, PowerShell, JavaScript/TypeScript, Python, JSON, YAML, CSS, HTML et SQL. Les requêtes SQL enregistrées ne sont jamais exécutées.
- Les procédures et notes s’éditent en Markdown avec aperçu rendu. Les raccourcis utilisent un champ de combinaison dédié; application et usage sont saisis dans la description.
- La prévisualisation Markdown ne permet pas l’injection de HTML arbitraire.
- La recherche serveur utilise `memos.search_vector` pour le titre, la description et le contenu, et cherche également dans les tags et les noms de technologie. Les filtres combinables couvrent catégorie, technologie, collection, type, plusieurs tags (correspondance à au moins un tag), favori, visibilité et plages de création/modification.
- La recherche est déclenchée après une courte pause de frappe. Les filtres et la page sont conservés dans l’URL; une modification de filtre repart de la première page.
- Les listes de mémos, favoris, recherches, mémos récents et tags sont paginées côté serveur. Les pages de mémos conservent 20 éléments; tags et récents utilisent également 20 éléments. La pagination partagée affiche plage, total, page, précédent/suivant, première/dernière page et un nombre limité de numéros.
- Les favoris peuvent être créés/retirés depuis les cartes et le détail; leur contrainte unique utilisateur/mémo évite les doublons. La page dédiée trie par défaut les ajouts les plus récents.
- Les tags personnels se créent, se renomment, se colorent et se suppriment depuis `/tags`. La suppression cascade uniquement vers `memo_tags`, jamais vers les mémos. Les noms sont normalisés en slug pour éviter les doublons de casse/accents; les tags existants sont suggérés dans le formulaire mémo.
- La consultation d’un mémo actif met à jour une seule ligne par utilisateur et mémo dans `user_recent_memos`. Les écritures rapprochées sont limitées à une mise à jour par minute; l’historique masque les mémos supprimés logiquement.
- Les favoris utilisent `favorites`; les suppressions écrivent un tombstone dans `memos.deleted_at`.
- Les révisions sont exclusivement créées par le trigger SQL existant. L’application les consulte sans écrire ni restaurer de révisions.
- `UNLISTED` reste privé selon les politiques actuelles; choisir `PUBLIC` rend le mémo lisible publiquement selon RLS.

## Validation et exploitation

Les Server Actions valident les champs avec Zod, vérifient l’utilisateur confirmé et valident catégorie, technologie et collection avant écriture. Les actions tags filtrent explicitement par propriétaire; RLS et clés étrangères composites restent les protections finales. Les recherches SQL sont des fonctions `SECURITY INVOKER`, limitées à `auth.uid()`, et ne nécessitent aucune clé privilégiée.

Les opérations de tags et de mémos utilisent plusieurs appels PostgREST. Si l’écriture des tags échoue après création ou mise à jour du mémo, l’interface signale l’échec partiel sans prétendre que les tags ont été sauvegardés. La suppression de collection utilise une fonction SQL transactionnelle pour préserver les mémos tout en libérant la relation `RESTRICT`.

La migration `20261217100000_phase09_recent_search.sql` est additive et locale à ce dépôt. Elle n’a pas été appliquée à Supabase distant dans cette phase; vérifiez explicitement le Project Reference et examinez le dry-run avant toute application.

Les pages nécessitant une session réelle doivent être vérifiées avec un utilisateur Supabase confirmé. ESLint, TypeScript, tests unitaires de validation et build peuvent être exécutés avec :

```powershell
npm run test:unit
npm run lint
npm run typecheck
npm run build
```
