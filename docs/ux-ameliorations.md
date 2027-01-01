# Améliorations UX : suivi par étape

Suite à l'audit du parcours complet (création de compte jusqu'au duel, mobile 390×844), le travail est découpé en étapes. Chaque étape a son commit et sa section ici.

| Étape | Sujet | État |
|---|---|---|
| A | Inscription fiable, et trois bugs de parcours | Fait |
| B | Première session guidée | Fait |
| C | Accueil et navigation | Fait |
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

## Étape B : première session guidée

Un nouveau joueur suit trois étapes : choisir son deck de départ, finir la leçon 1, gagner un combat d'Aventure. L'avancement vient des données du serveur, il est donc le même sur tous les appareils.

| Avant | Maintenant |
|---|---|
| Accueil avec trois boutons concurrents (Jouer, Apprendre à jouer, deck de départ) | Une carte « Premiers pas » avec les trois étapes et un seul bouton, jusqu'à la fin du parcours |
| Après le choix du deck : retour à l'accueil | Bouton « Commencer la leçon 1 » |
| Après la leçon 1 : leçon suivante proposée | « Premier combat » en bouton principal, la leçon suivante reste proposée |
| Premier combat : trouver l'Aventure, le monde, l'adversaire, puis le deck | La fiche du premier adversaire s'ouvre avec le deck déjà choisi |
| La récompense du jour s'ouvre par-dessus le parcours | Elle ne s'ouvre plus seule pendant le parcours, mais reste à réclamer depuis l'accueil |

### Règles

- « Passer » masque la carte sur cet appareil et rend l'accueil normal.
- Un joueur qui a déjà gagné un combat d'Aventure ne voit jamais la carte.
- Une étape impossible est retirée du parcours (aucun deck de départ configuré, Aventure vide).
- Si l'avancement ne se charge pas, l'accueil normal s'affiche.

La logique est dans `apps/frontend/src/features/onboarding`. Le back n'a pas changé.

### Vérifications

- Typecheck, lint et build du front : OK.
- Tests : 875 côté front, tous verts.
- Navigateur (390×844), sur une base locale jetable avec trois decks de départ ajoutés pour l'essai : inscription, choix du deck, leçon 1 en entier, fiche du premier adversaire, début du combat, carte à l'étape 3, « Passer ».
- Non vérifié dans le navigateur : la victoire du premier combat et la disparition de la carte qui suit. Ce cas est couvert par les tests unitaires.
- Non lancé : les tests e2e Cucumber.

### Points connus

- « Passer » n'est pas enregistré côté serveur : la carte réapparaît sur un autre appareil tant que le parcours n'est pas fini.
- Après « Passer », la récompense du jour ne s'ouvre d'elle-même qu'au prochain chargement de l'application.

## Étape C : accueil et navigation

L'accueil répond à « qu'est-ce que je fais maintenant ? », et l'Arène se lit d'un coup d'œil.

| Avant | Maintenant |
|---|---|
| Bouton « Jouer » qui ouvre la liste des modes | Bouton « Continuer l'Aventure » qui nomme le prochain adversaire et ouvre sa fiche, avec un lien « Tous les modes » |
| Missions du jour visibles seulement dans le profil | Trois missions au plus sur l'accueil, celles à réclamer en premier, avec « Réclamer » et « Tout voir » |
| Boosters à ouvrir placés après la boutique | Boosters à ouvrir placés avant la boutique |
| Aucun signe qu'une récompense attend | Une pastille sur l'onglet Profil quand une mission ou un succès est à réclamer |
| Arène : grandes cartes avec listes à puces | Cartes compactes : Aventure, Combat, Défi du jour, Mes decks |
| Combat annoncé « WIP » et « non fonctionnel » | Mention retirée : le combat entre joueurs fonctionne |

### Règles

- Si toute l'Aventure est terminée, le bouton principal mène au combat entre joueurs. Si l'avancement ne se charge pas, il mène à l'Arène.
- Les missions de l'accueil restent cachées pendant « Premiers pas ».
- « Tout voir » ouvre le profil directement sur le bloc des missions (`/profile?tab=missions`).
- Réclamer une mission met à jour le solde de gold et l'inventaire.

Le calcul des missions à réclamer est dans `apps/frontend/src/features/quests/questView.ts`, commun à l'accueil, au profil et à la barre du bas. Le back n'a pas changé.

### Vérifications

- Typecheck, lint et build du front : OK.
- Tests : 893 côté front, tous verts avec 4 processus en parallèle.
- Navigateur (390×844), sur une base locale jetable : accueil pendant et après « Premiers pas », trois missions réclamées (solde passé de 5000 à 5400), « Tout voir », fiche du prochain adversaire, Arène, pastille du profil.
- Combat entre joueurs avec deux comptes : file d'attente, adversaire trouvé, mains de départ, changement de phase visible par l'adversaire, abandon, résultat et ELO des deux côtés.
- Non vérifié dans le navigateur : une partie entre joueurs jouée jusqu'au bout sans abandon.
- Non lancé : les tests e2e Cucumber.

### Points connus

- Sur un écran de 844 px, l'Arène dépasse encore d'environ 75 px : « Mes decks » est visible mais coupé en bas.
- Un nouveau compte voit tout de suite la pastille du profil : un succès est déjà à réclamer après le choix du deck de départ.
- `StarterDeckManager.test.tsx` peut dépasser son délai de 5 secondes quand toute la suite tourne sur une machine chargée. Ce test n'a pas été modifié.
