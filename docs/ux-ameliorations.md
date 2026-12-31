# Améliorations UX : suivi par étape

Suite à l'audit du parcours complet (création de compte jusqu'au duel, mobile 390×844), le travail est découpé en étapes. Chaque étape a son commit et sa section ici.

| Étape | Sujet | État |
|---|---|---|
| A | Inscription fiable, et trois bugs de parcours | Fait |
| B | Première session guidée | À concevoir |
| C | Accueil et navigation | À concevoir |
| D | Duel | À concevoir |
| E | Finitions (tailles, contrastes, traductions, Marché, compte) | Au fil de l'eau |

## Étape A : inscription fiable

### Inscription et connexion

| Avant | Maintenant |
|---|---|
| Après l'inscription : formulaire vide, sans message | Connexion automatique, arrivée sur l'accueil |
| Pseudo déjà pris : erreur 500 et message générique | Réponse 409 avec le champ en cause, message sous ce champ |
| Deuxième essai dans la minute : erreur 429 | 5 essais par minute, et un message clair au-delà |
| Même message pour toutes les erreurs | Messages distincts : champ invalide, identifiants, trop d'essais, réseau, serveur |
| Écran de connexion sans présentation du jeu | Une phrase de présentation et un bouton « Créer un compte » |
| Carte coupée sur un petit écran | L'écran défile |

Le pseudo fait 3 à 20 caractères, espaces de début et de fin retirés. Ces limites sont dans `@pipou/shared`, communes au front et au back. Les comptes existants ne sont pas concernés.

### Bugs de parcours

- **Gold périmé** : le solde se met à jour après la récompense du jour, une quête, un message, une leçon ou un puzzle.
- **Redirection muette** : quand une partie en cours détourne vers un autre écran de combat, un message l'explique pendant 7 secondes.
- **Barre du bas** : l'onglet Arène reste allumé sur `/puzzle`.

### Correction annexe

`lockedOf` (`transactions.service.ts`) avait un type que TypeScript refusait ou acceptait selon l'ordre des fichiers. L'ajout de fichiers à cette étape a déclenché le refus. Son type est maintenant explicite ; le comportement est inchangé.

### Vérifications

- Typecheck, lint et build : OK.
- Tests : 852 côté front, 1958 côté back, tous verts.
- Navigateur, sur une base locale jetable : inscription, doublons de pseudo et d'email, nouvel essai immédiat, solde de gold, onglet Arène, message de reprise.
- Non lancé : les tests e2e Cucumber, dont les scénarios d'inscription ont été adaptés. La CI les lancera.

### Points connus, non modifiés

- **Limite par IP en production** : `trust proxy` n'est pas configuré dans l'API, et le nombre de proxys devant Render n'est pas confirmé. Plusieurs joueurs peuvent donc partager la même limite. À vérifier en production.
- `api/api.ts` relance trois fois les erreurs 5xx, y compris pour les `POST`.
- `ProtectedRoute.tsx` renvoie vers la connexion pour toute erreur, même un serveur indisponible.
