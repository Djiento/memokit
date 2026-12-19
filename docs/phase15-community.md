# MemoKit — Phase 15 Communauté

## Architecture

La Phase 15 ajoute une exploration publique, des pages de mémos partagés, des profils publics optionnels et des interactions communautaires. Elle conserve les mémos personnels, la synchronisation Phase 14 et le stockage hors ligne existants.

Routes principales :

- `/communaute` : recherche communautaire publique.
- `/communaute/memos/[id]` : mémo public ou lien UNLISTED.
- `/developpeurs/[username]` : profil public autorisé.
- `/mes-publications` : gestion privée des publications.

## Visibilité

- `PRIVATE` : uniquement visible par le propriétaire.
- `UNLISTED` : accès uniquement avec le jeton actif ajouté à la route de détail.
- `PUBLIC` : visible publiquement, inclus dans la recherche communautaire et sur le profil public si activé.

Le passage en `PRIVATE` ou `PUBLIC` et la création/révocation d’un lien passent par le serveur. Les liens UNLISTED utilisent un jeton aléatoire de 32 octets, transmis une seule fois dans l’URL et stocké sous forme de hash SHA-256. Toute nouvelle génération révoque le lien actif précédent.

## Sécurité

La migration `20261219130000_phase15_community.sql` :

- active RLS sur les likes, commentaires, sauvegardes communautaires, signalements et liens de partage;
- limite les likes, favoris communautaires et commentaires aux mémos publics;
- limite les modifications et suppressions de commentaires à leur auteur;
- garde les signalements accessibles uniquement à leur auteur;
- expose les profils publics uniquement lorsque `public_profile_enabled` est activé;
- utilise des fonctions SQL à identité vérifiée pour les mutations;
- fixe `search_path` sur les fonctions `SECURITY DEFINER`;
- ne donne aucun accès de type `service_role` au navigateur.
- retire les lectures anonymes directes des profils et expose uniquement les champs explicitement prévus par le RPC public;
- réserve l’accès direct aux likes à leur propriétaire et expose les commentaires publics uniquement via un RPC filtré;
- réserve la création des commentaires et signalements à leurs RPC de validation;
- ne retourne pas les UUID Auth des auteurs; un profil masqué apparaît comme « Contributeur MemoKit »;
- n’expose jamais `avatar_path` ni le bucket privé; un éventuel `avatar_url` HTTPS n’est renvoyé que pour un profil explicitement public;
- garde la lecture UNLISTED sans écriture de métrique `last_used_at`;
- sérialise les bascules likes/sauvegardes par verrou transactionnel utilisateur/mémo.

Les commentaires sont validés avec Zod côté serveur, limités à 2 000 caractères et rendus comme du texte React. Les contenus Markdown existants continuent d’utiliser le composant Markdown sans HTML brut.

## Interactions

- Les likes sont uniques par utilisateur et mémo.
- Les favoris communautaires utilisent `community_saved_memos`, séparés des favoris personnels existants.
- Les commentaires supportent ajout, modification et suppression douce par leur auteur.
- Les signalements permettent SPAM, contenu inapproprié, contenu trompeur, violation de droits ou autre motif.
- Les signalements ne suppriment jamais automatiquement un contenu.

Les likes, commentaires et signalements nécessitent une connexion Internet. Ils ne sont pas ajoutés à la file de synchronisation Phase 14.

## Profils publics

Les utilisateurs peuvent activer leur profil public dans les paramètres et choisir l’affichage de la date d’inscription. Les profils désactivés restent privés. Les pages publiques n’affichent jamais l’adresse email.

## Migration

La migration est additive. Elle ne doit pas être appliquée automatiquement. État attendu :

- migration créée localement : `20261219130000_phase15_community.sql`;
- Supabase Cloud : non appliquée par cet agent;
- `supabase db push` : non exécuté;
- aucune donnée distante modifiée.

Après application, vérifier les politiques RLS avec au moins deux comptes réels et un visiteur anonyme.

## Limites

- Les URLs UNLISTED sont révocables mais restent partageables tant que leur jeton actif n’est pas révocable.
- La recherche communautaire est paginée côté serveur, mais les filtres de technologie/catégorie peuvent être affinés ultérieurement.
- Les pièces jointes privées ne sont pas exposées sur les pages publiques.
- Le traitement administratif des signalements est fondé sur une table de statut sans tableau de modération complexe.
