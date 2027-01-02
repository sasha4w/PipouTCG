# Musique de combat adaptative — design

Date : 2026-12-31
Statut : validé par Sasha

## Intention

Donner aux combats leur propre musique, dont l'ambiance change quand un joueur approche de la victoire ou de la défaite.

## Décisions (prises avec Sasha)

1. **Source** : un seul mp3 stéréo de 2 min, issu d'une banque de musique libre de droits (`public/sounds/bgm/battle.mp3`).
2. **Intensité par effets en direct** sur ce morceau (filtres, vitesse, volume). Pas de séparation en pistes.
3. **Deux ambiances de fin distinctes** : presque gagné et presque perdu.

## Niveaux

`primes` est le nombre de primes qu'il reste **à prendre** au joueur (6 au départ, 0 = victoire). La première ligne qui correspond gagne.

| Niveau | Condition | Son |
|---|---|---|
| `calm` | mulligan | légèrement étouffé, un peu moins fort |
| `danger` | l'adversaire n'a plus que 1 prime à prendre | sombre, basses renforcées, vitesse +6 %, battement de cœur discret |
| `triumph` | je n'ai plus que 1 prime à prendre | ouvert, aigus brillants, vitesse +6 % |
| `tense` | un joueur n'a plus que 2 ou 3 primes à prendre | ouvert, vitesse +2 % |
| `calm` | sinon | comme au mulligan |

Une transition dure environ 1,5 s et ne redémarre jamais le morceau. À +6 %, le ton monte d'environ un demi-ton. Le battement de cœur est synthétisé et n'est pas calé sur le tempo.

## Architecture (front uniquement)

- `features/fight/battleIntensity.ts` : fonction pure, état de partie vers niveau.
- `features/fight/battleMusic.ts` : lecteur Web Audio (`start`, `setIntensity`, `stop`). Il a son propre `AudioContext` : celui de Howler se suspend quand aucun son Howler ne joue.
- `features/fight/useBattleMusic.ts` : relie le lecteur au cycle de vie de `FightArena`.
- `services/sound.service.ts` : fondu et pause du thème principal, reprise, abonnement aux changements de volume.

## Modes

- PvP et aventure : musique adaptative.
- Tutoriel et défi du jour : musique de combat, toujours en `calm`.
- Sandbox admin : inchangé (n'utilise pas `FightArena`).

## Chargement et erreurs

- Le mp3 se charge au début d'un combat. Le thème principal continue jusqu'à ce que le morceau soit prêt.
- En cas d'échec (réseau, décodage, Web Audio absent), le thème principal continue et le combat n'est pas affecté.
- Quitter le combat pendant le chargement annule la requête.
- Le morceau décodé occupe environ 42 Mo, libérés à la fin du combat.
- Les silences ajoutés par l'encodage mp3 aux deux bouts sont exclus de la boucle.
- Les réglages de volume et de mute de la musique s'appliquent aussitôt.

## Tests

- Automatiques : seuils et priorités, démarrage, arrêt, sortie pendant le chargement, volume et mute, échec de chargement, thème principal.
- À l'oreille : raccord de la boucle et dosage des effets.
