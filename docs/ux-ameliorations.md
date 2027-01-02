# Améliorations UX : suivi par étape

Suite à l'audit du parcours complet (création de compte jusqu'au duel, mobile 390×844), le travail est découpé en étapes. Chaque étape a son commit et sa section ici.

| Étape | Sujet | État |
|---|---|---|
| A | Inscription fiable, et trois bugs de parcours | Fait |
| B | Première session guidée | Fait |
| C | Accueil et navigation | Fait |
| D | Duel | Fait |
| E | Finitions (lisibilité, messages d'erreur, Marché, compte) | Fait |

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

## Étape D : duel

Le plateau dit à qui est chaque zone, ce qu'on peut faire, et pourquoi un bouton est grisé. Le plateau est commun au combat entre joueurs, à l'Aventure, au tutoriel et au Défi du jour : tous en profitent.

| Avant | Maintenant |
|---|---|
| Zones vides marquées « + » | « Monstre » ou « Support » écrit dans chaque zone vide |
| Les deux camps se ressemblent | Camp adverse en gris, le mien en rose, avec « Adversaire » et « Toi » dans la marge |
| Petits coffres sans explication pour les Primes | Coffres plus grands, compteur « 2/6 », règle affichée quand on les touche |
| « Recycler » et « Action » grisés sans raison | Une phrase au-dessus des boutons : « Tour de l'adversaire », « Choisis une carte de ta main »… |
| Bouton de phase qui ressemble à une étiquette | « Phase : Principale » avec une flèche |
| Deck choisi à confirmer une seconde fois après la mise en relation | Deck envoyé tout seul dès qu'un adversaire est trouvé |
| Fin de partie : résultat et ELO | En plus : Primes de chacun, nombre de tours, « Rejouer », « Historique » et « Retour à l'Arène » |
| ELO et victoires de l'historique pas à jour après une partie | Historique, ELO, victoires et classement rechargés environ 2 secondes après la fin |

### Règles

- L'écran de choix manuel du deck ne revient que si le deck est refusé (la raison est affichée) ou si la partie est reprise avant son début.
- La phrase propre à la carte sélectionnée passe avant la phrase générale.
- Pendant une leçon du tutoriel, la phrase générale se tait : la bulle dit déjà quoi faire.
- La hauteur de la phrase est toujours réservée : le plateau ne bouge pas quand elle change.
- Sur un terrain très bas, « Toi » disparaît pour laisser la place au compteur d'énergie.

Le choix de la phrase est dans `barReasonKey` (`apps/frontend/src/features/fight/mainSlot.ts`), l'envoi du deck dans `FightPage.tsx`. Les règles du jeu et le back n'ont pas changé.

### Vérifications

- Typecheck, lint et build du front : OK.
- Tests : 918 côté front, tous verts avec 4 processus en parallèle.
- Navigateur (390×844), sur une base locale jetable : parties entre deux comptes jouées jusqu'au bout sans abandon, terminées par les 6 Primes ou par deck vide, résultat des deux côtés, historique à jour, retour à l'Arène.
- Plateau vu aussi en Aventure, dans la leçon 1 et au Défi du jour ; leçon 1 vue en 360×640.
- Non vérifié dans le navigateur : le refus d'un deck (couvert par un test), les versions anglaise et coréenne.
- Non lancé : les tests e2e Cucumber.

### Points connus

- Lors du premier essai, l'onglet de test a planté au tour 38 d'une partie sans aucune carte posée. Une seconde longue partie, arrêtée au tour 34 par deck vide, n'a pas planté et la mémoire est restée stable. La cause n'est pas connue.
- Le message « Adversaire trouvé » recouvre quelques secondes le titre de l'écran de main de départ.
- En 360×640 pendant le tutoriel, la bulle laisse peu de hauteur : les zones sont très petites.

## Étape E : finitions

Textes lisibles, erreurs qui disent quoi faire, Marché plus dense, et gestion de son compte dans les réglages.

| Avant | Maintenant |
|---|---|
| Petits textes sous 11 px, gris ou beige pâle | Environ 11 px au minimum et couleurs plus foncées, 168 réglages CSS revus |
| Erreurs techniques ou génériques | Une phrase qui dit quoi faire, en français, anglais et coréen |
| Messages d'erreur vite disparus, avec des emojis | 6 secondes à l'écran, icônes SVG |
| Marché : une grande carte par annonce | Une ligne compacte par annonce ; toucher la carte l'ouvre en grand avec ses effets |
| Mot de passe modifiable seulement par e-mail | Réglages, section « Compte » : changer son mot de passe |
| Aucun moyen de supprimer son compte | Réglages, « Zone de danger » : suppression définitive, confirmée par le mot de passe |

### Règles

- Changer le mot de passe et supprimer le compte demandent le mot de passe actuel, avec 5 essais par minute pour le premier et 5 essais par quart d'heure pour la seconde.
- La suppression est refusée pendant une partie. Une recherche d'adversaire en cours est annulée. Un e-mail confirme la suppression.
- La suppression efface la collection, les decks, l'inventaire et la progression, et retire les annonces du Marché. Tout se fait en une transaction : en cas d'erreur, rien n'est supprimé.
- Les parties et les ventes passées restent, pour l'historique des autres joueurs. La ligne du compte est gardée mais rendue anonyme (« Joueur supprimé #… »), sans son pseudo ni son e-mail ; ce pseudo est réservé à l'inscription.
- Les éléments désactivés restent pâles exprès.
- Changer ou réinitialiser le mot de passe déconnecte tous les autres appareils ; celui qui fait le changement dans les réglages reste connecté. Supprimer le compte les déconnecte tous. Le jeton de session porte une empreinte du mot de passe, comparée à la base à chaque requête et à chaque connexion au duel (`apps/backend/src/auth/session.service.ts`).
- **Au déploiement, chaque joueur devra se reconnecter une fois** : les anciens jetons n'ont pas cette empreinte.
- Les réponses du Marché ne donnent que l'identifiant et le pseudo du vendeur et de l'acheteur.

Les messages d'erreur sont choisis dans `apps/frontend/src/utils/playerError.ts`. Le mot de passe est changé dans `apps/backend/src/auth/password.service.ts`, le compte supprimé dans `apps/backend/src/account/`, et les écrans sont dans `apps/frontend/src/features/account/`. Une nouvelle entité qui appartient à un joueur doit être ajoutée à `apps/backend/src/account/personal-data.ts`, sinon la suppression d'un compte l'oublie ou échoue.

### Vérifications

Faites avant la fusion de `main`, avec une première version de la suppression de compte, remplacée depuis par celle de `main`.

- Typecheck, lint et build : OK.
- Tests : 2004 côté back, 941 côté front, tous verts.
- Navigateur (390×844), sur une base locale jetable : achat, achat sans assez de gold (trois langues), vente, changement de mot de passe, puis suppression du compte. Après la suppression : compte anonyme en base, cartes et decks effacés, annonces retirées du Marché, connexion refusée.
- Cet essai a révélé une erreur 500 à la suppression, que les tests simulés ne voyaient pas. Elle est corrigée et un test la surveille.
- Sessions, avec un même compte ouvert deux fois : après le changement de mot de passe, la page qui l'a fait reste connectée, l'autre est renvoyée à la connexion et l'ancien jeton est refusé. Les annonces ne contiennent plus que `id` et `username` du vendeur.
- Pages principales parcourues sans débordement horizontal, et une partie entre deux comptes jouée jusqu'au bout.
- Non vérifié dans le navigateur : les autres messages d'erreur en anglais et en coréen, et la relecture du coréen par une personne qui le parle.
- Non lancé : les tests e2e Cucumber.

### Points connus

- Un duel ou un flux de notifications déjà ouvert sur un autre appareil au moment du changement de mot de passe continue jusqu'à la fermeture de la page. Tout le reste est refusé aussitôt.
- Les journaux de parties et de l'IA gardent le numéro du compte supprimé, sans son nom.
- Les textes imprimés sur les cartes miniatures restent très petits : la carte en grand sert à les lire.

## Revue des effets en duel

Chaque effet de monstre a été affiché sur le vrai plateau, seul puis combiné avec d'autres.

| Problème vu à l'écran | Correction |
|---|---|
| Les teintes (gel, étourdi, garde verrouillée) couvraient le nom, les badges et les stats | La teinte ne couvre plus que l'illustration et le fond de la case |
| Le nombre de tours de gel n'était pas visible | Badge flocon avec le nombre de tours |
| Étourdi, garde verrouillée, attaque forcée et immunité au combat n'avaient pas de badge | Un badge chacun ; les états qui empêchent d'agir passent en premier |
| L'immunité au combat ressemblait au gel | Un reflet qui passe, sans teinte bleue fixe |
| Les badges urgents s'effaçaient en clignotant | Seul leur contour clignote |
| Les badges passaient sur deux lignes | Une seule ligne, puis « +N » |
| Les pastilles d'équipement couvraient le bouton « i » | Elles sont placées dessous |
| Les cartes Charge, trop hautes, faisaient chevaucher les rangées sur petit écran | Elles suivent la taille des autres cartes ; le compteur est posé sur l'illustration |
| « a attaqué » restait en français dans toutes les langues | Texte traduit en anglais et en coréen |

La fiche du monstre explique aussi l'état « ne peut pas attaquer ce tour ». La liste et l'ordre des badges sont dans `apps/frontend/src/features/fight/statusBadges.ts`.

### Vérifications

- Typecheck et lint : OK. Tests front : 943, tous verts.
- Navigateur, avec des états de partie simulés : provocation, gel, étourdissement, immunités, attaques multiples, garde, renvoi, réduction, endurance, perçant, ignore la provocation, évolution, éclosion, compte à rebours, bonus et malus, en 390×844. Les états combinés ont aussi été vus en 360×640.
- Non vérifié à l'écran : l'anglais et le mode « mouvement réduit ». Le coréen n'a été vu que sur un plateau.

### Points connus

- Les types de carte de soutien (« Persistant », « Charge »…) imprimés sur les cartes restent en français dans toutes les langues.

## Reprise de la lisibilité sur ordinateur

Les contrôles précédents se faisaient seulement en taille téléphone. Sur ordinateur, l'application s'affiche dans un cadre de 430 px moins haut, et plusieurs écrans y étaient illisibles.

| Problème vu à l'écran | Correction |
|---|---|
| Connexion : barre de défilement et bouton du son posé sur le formulaire | Plus de barre ; le bouton du son est à côté des langues |
| Marché : illustration invisible sur les petites cartes | Carte plus grande, statistiques en colonne, illustration visible |
| Notifications : fenêtre coupée par le bord du cadre | Fenêtre alignée dans le cadre |
| Bac à sable et duel : zones décalées, cartes plus petites que leur case | Les cartes remplissent leur case ; les réductions par paliers de hauteur sont supprimées |
| Main : défilement nécessaire, noms coupés au milieu d'un mot | Cartes en éventail, noms coupés entre les mots |
| Leçons : le texte écrasait le plateau | Consigne dans une fenêtre centrée, réductible en bandeau ; un clic sur le bandeau la rouvre |
| Textes de leçon trop longs | 22 textes raccourcis en français, anglais et coréen |
| Petits téléphones : bouton des réglages coupé | L'étoile décorative de l'en-tête disparaît sous 400 px |

Pendant une leçon, la fenêtre se rouvre à chaque nouvelle étape. Quand l'adversaire joue, seul le bandeau s'affiche.

### Vérifications

- Typecheck et lint : OK. Tests front : 945, tous verts.
- Écrans vus en 1536×745, 1920×940, 390×844 et 360×640 : connexion, Marché, bac à sable, leçon et duel. Notifications vues en 1536×745, 390×844 et 360×640.
- Plateaux du bac à sable, de la leçon et du duel affichés avec des états de partie simulés.
- Défi du jour joué sur le serveur local en 1536×745 : lancement, attaque, récompense et série. Deux autres défis ont été ouverts sans être joués.

### Points connus

- Sur 360 px, une consigne longue est coupée dans le bandeau ; la fenêtre la montre en entier.
- Sur un plateau bas, un nom long est raccourci avec « … » ; la fiche de la carte donne le nom complet.

## Illustrations entières sur le plateau

Les illustrations sont enregistrées en 600×800. Sur la plupart, le dessin est un carré centré, avec environ 12 % de vide en haut et en bas. Sur le plateau de duel, une reprise précédente étirait le cadre en largeur et coupait le dessin.

- Un monstre posé est une vraie carte verticale : le nom en haut, l'illustration dans son cadre, puis une bande ATK et PV. Le dessin reste entier.
- Les PV s'affichent toujours avec leur maximum (« 1500/1500 »), même sans blessure. Cette forme remplace le libellé HP.
- Les boutons attaque et défense sont en colonne à droite de la carte.
- Pour les supports, le type et le décompte sont à droite du dessin quand la rangée est basse.
- La main, le Marché et la Collection montraient déjà le dessin entier : rien n'y change.

Cadres et débordements de texte mesurés en 1536×745, 1920×940, 390×844 et 360×640, avec les vraies illustrations et des états de partie simulés.

Points connus :

- Les noms longs sont coupés par « … » sur un téléphone de 360 px, dans le bac à sable et dans les leçons.
- Le libellé ATK disparaît sur les cartes étroites : l'ATK est alors la valeur de gauche, les PV celle de droite.
- Une carte qui porte trois états ou plus a son dessin en partie caché par les pastilles.
