# Suppression de compte — design

## Intention

Le RGPD (art. 17, droit à l'effacement) impose qu'un joueur puisse supprimer son compte. Aujourd'hui rien ne le permet. Objectif : un bouton « Supprimer mon compte » dans les Paramètres qui efface toutes les données personnelles du joueur, sans casser l'historique des autres joueurs (matchs, ventes).

## Décisions

- **Anonymisation sur place** : la ligne `user` est conservée mais vidée de toute donnée personnelle ; les données propres au joueur sont supprimées. Les matchs et ventes terminées des autres joueurs pointent toujours vers cette ligne et affichent « Joueur supprimé #<id> ». Aucune clé étrangère n'est modifiée.
- **Immédiat et irréversible** : pas de période de grâce.
- **Confirmation par mot de passe** : le joueur retape son mot de passe.
- **Refus pendant une partie en cours (JcJ, aventure ou tutoriel)** (`409`) : le joueur doit terminer ou abandonner sa partie d'abord.
- **Email de confirmation** après suppression, à l'ancienne adresse. Son échec n'annule pas la suppression.
- Seul le joueur lui-même peut supprimer son compte. Pas de suppression par un admin dans ce périmètre.

## Contrat partagé (`@pipou/shared`)

- `api/requests.ts` : `DeleteAccountRequest { password: string }`.

## Backend

### Endpoint

`DELETE /users/me`, corps `DeleteAccountRequest`.

- `JwtAuthGuard` ; `@Throttle` 5 essais / 15 min (comme le login).
- Mot de passe faux : `403` (un `401` déclencherait la déconnexion automatique du front). Partie en cours (JcJ, aventure ou tutoriel) : `409`. Succès : `200 { deleted: true }` et cookie `token` effacé (mêmes options que `logout`).
- Le joueur est retiré de la file de matchmaking (`fightsService.leaveQueue`).

### Migration

`1791000000033-AccountDeletion` : `ALTER TABLE user ADD deleted_at TIMESTAMP NULL DEFAULT NULL`. Colonne `deletedAt` sur l'entité `User` (`name: 'deleted_at'`).

### `AccountDeletionService` (module `users`)

Méthode `deleteAccount(userId, password)` :

1. Charger l'utilisateur avec `password` et `email` explicitement (ces colonnes sont en `select: false` depuis la PR #45). Absent ou déjà supprimé : `401`.
2. `bcrypt.compare` ; faux : `403`.
3. Partie en cours pour ce joueur (JcJ, aventure ou tutoriel ; tout passe par `FightsService.adopt` / `userToMatch`) : `409`.
4. Dans **une transaction** :

| Action | Tables |
|---|---|
| Supprimer les lignes du joueur | `deck_card` (via `deck`), `deck`, `user_card`, `user_booster`, `user_bundle`, `user_quest`, `user_achievement`, `player_stats`, `login_streak`, `login_reward_history`, `streak_rescue`, `notification`, `patchnote_read`, `booster_open_card` (via `booster_open_history`), `booster_open_history`, `adventure_match`, `user_tutorial_lesson`, `user_puzzle_solve`, `ai_decision`, `ai_annotation` |
| Supprimer ses annonces en attente | `transaction` où `seller_id = userId` et `status = PENDING`. L'objet est déjà retiré de l'inventaire à la mise en vente (séquestre), il disparaît avec le compte. |
| Supprimer ses parties PvE enregistrées | `game_record` où `player1_id = userId` et `player2_id IS NULL` |
| Conserver | `match`, `transaction` terminées, `game_record` contre un humain (la trace ne contient pas de pseudo : `trace.ts` retire `username`), `daily_puzzle` |
| Anonymiser le pseudo dans les notifications des autres | `notification` de type `LISTING_SOLD` (reçues par les vendeurs) dont `payload.buyerUsername` vaut le pseudo actuel du joueur : `JSON_SET` vers `Joueur supprimé #<id>` |
| Anonymiser la ligne `user` | `username` → `Joueur supprimé #<id>` ; `email` → `deleted-<id>@invalid` ; `password` → hash bcrypt d'une valeur aléatoire jetée ; `resetTokenHash`, `resetTokenExpiry`, `equippedTitle`, `starterClaimedAt`, `lastQuestRerollAt` → `null` ; `gold`, `dust`, `experience` et tous les compteurs → `0` ; `isPrivate` → `true` ; `is_admin` → `false` ; `deletedAt` → maintenant |

Les suppressions passent par l'`EntityManager` de la transaction, enfants avant parents (`deck_card` avant `user_card`).

5. Après le commit : marquer l'id dans le cache des comptes supprimés, fermer tous les sockets du joueur (voir Invalidation des sessions), le retirer de la file, puis envoyer l'email (`MailService.sendAccountDeleted(email)`), erreur journalisée seulement. L'adresse email n'apparaît jamais dans les journaux (ni ici, ni pour la réinitialisation du mot de passe).

### Pseudo réservé

`username` est unique, en collation `utf8mb4_0900_ai_ci` (insensible à la casse et aux accents). Un joueur nommé « joueur supprime #5 » bloquerait l'anonymisation du compte 5 (clé dupliquée) et usurperait les comptes supprimés. L'inscription refuse donc (`400`, « Ce pseudo est réservé ») tout pseudo dont la forme normalisée commence par `joueur supprime` : compatibilité Unicode (NFKD), accents et caractères invisibles retirés, minuscules, espaces réduits. L'inscription est le seul endroit où un pseudo est choisi.

### Invalidation des sessions

`JwtStrategy.validate` ne consulte pas la base : un jeton d'un compte supprimé resterait valide jusqu'à 30 jours.

- `DeletedUsersCache` (injectable) : `isDeleted(userId)` lit `user.deleted_at` et garde le résultat 5 minutes en mémoire ; `markDeleted(userId)` l'inscrit immédiatement.
- `JwtStrategy.validate` devient asynchrone et lève `UnauthorizedException` si le compte est supprimé.
- Sockets (gateways fights, puzzle et sandbox) : l'authentification est un middleware Socket.io (`server.use`, posé dans `afterInit`), exécuté avant l'événement `connection`. Aucun message n'est donc traité sur un socket sans identité. Refus (`next(err)`, reçu par le client en `connect_error` sans reconnexion automatique) : jeton absent ou invalide, compte supprimé, base injoignable pendant la vérification, et non-admin sur le namespace sandbox. Le front affiche le message de refus comme il affichait l'erreur `*:error` du serveur.
- Chaque socket rejoint la room `user:<id>` à la connexion. Les trois namespaces s'inscrivent dans un registre (`UserSockets`, module `users`) ; après le commit, la suppression ferme tous les sockets du joueur dans les trois, pour que d'autres onglets ou appareils ne relancent pas une partie sur le compte anonymisé.
- Une vérification lancée avant `markDeleted` n'écrase pas le marquage à son retour.
- Limite assumée : une seule instance Render. Avec plusieurs instances, une autre instance accepterait encore le jeton jusqu'à 5 minutes.

### Exclusions

Les compteurs étant à zéro et `player_stats` supprimé, le compte n'apparaît plus au classement. La liste admin (`GET /users`) exclut `deleted_at IS NOT NULL`.

## Front

- `Settings.tsx` : section « Zone de danger » sous la déconnexion, bouton rouge « Supprimer mon compte » avec icône SVG de `Icons.tsx`.
- Modale `DeleteAccountDialog` : liste de ce qui est perdu (cartes, decks, or, progression), mention « irréversible », champ mot de passe, bouton de confirmation désactivé si vide, erreurs `403` (« Mot de passe incorrect ») et `409` (« Termine ou abandonne ta partie en cours »).
- `authService.deleteAccount(password)` → `DELETE /users/me`.
- Succès : `clearAuthToken()`, contexte d'auth remis à zéro, cache Workbox `api-cache` vidé (il garde `/users/me`, donc l'email ; un échec ne bloque pas), redirection `/login` avec message « Compte supprimé ».
- Textes en `fr.json`, `en.json`, `ko.json`.

## Tests

- **e2e** `account-deletion.feature` :
  - mauvais mot de passe → `403` ;
  - succès → `200` ; ensuite login → `401` ; ancien jeton sur `/users/me` → `401` ;
  - un acheteur d'une de ses ventes voit `Joueur supprimé #<id>` dans `/transactions/history` ;
  - un vendeur dont l'acheteur a supprimé son compte voit `Joueur supprimé #<id>` dans `/notifications`, plus l'ancien pseudo ;
  - inscription avec le pseudo `Joueur supprimé #1` (ou `joueur supprime #2`) → `400` ;
  - ses cartes et decks n'existent plus (fixture SQL).
- **Unitaires** : `AccountDeletionService` (mot de passe faux, `409` en partie, anonymisation, suppression des annonces en attente uniquement, email après commit, échec d'email non bloquant) ; `DeletedUsersCache` ; `JwtStrategy` refuse un compte supprimé.
- **Front** : tests vitest de `DeleteAccountDialog` (bouton désactivé, erreurs, succès) ; capture Playwright de la section et de la modale.

## Hors périmètre

- Export des données (art. 15/20), modification de l'email ou du pseudo.
- Purge automatique des comptes inactifs.
- Suppression par un admin.
