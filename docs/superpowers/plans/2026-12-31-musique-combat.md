# Musique de combat adaptative — plan

> **For agentic workers:** exécution en ligne (superpowers:executing-plans), tâche par tâche, tests d'abord.

**Goal:** jouer une musique de combat dont l'ambiance suit les primes restantes.

**Architecture:** une fonction pure donne le niveau, un lecteur Web Audio applique les effets, un hook les relie à `FightArena`. `soundService` garde les réglages de volume et le thème principal.

**Tech Stack:** React 18, TypeScript strict, Web Audio, Howler, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-31-musique-combat-design.md`

## Global Constraints

- Front uniquement, aucune nouvelle dépendance.
- Aucune panne audio ne doit atteindre le combat.

## Tâches

- [x] **1. `battleIntensity(gs): BattleIntensity`** — `features/fight/battleIntensity.ts` et son test (seuils 4/3/2/1, priorité de `danger`, mulligan).
- [x] **2. `soundService`** — `bgmVolume01()`, `onVolumeChange(cb): () => void`, `duckTheme()`, `resumeTheme()`, et `services/sound.service.test.ts` avec Howler simulé.
- [x] **3. `battleMusic`** — `start()`, `setIntensity(level)`, `stop()` dans `features/fight/battleMusic.ts`, test avec un faux `AudioContext`. Ajout de `public/sounds/bgm/battle.mp3`.
- [x] **4. Branchement** — `useBattleMusic(gs, adaptive)`, prop `adaptiveMusic` de `FightArena` (défaut `true`), `false` dans `PuzzlePlay` et `TutorialFight`.
- [x] **5. Vérification** — tests, typecheck, lint, build, puis contrôle du lecteur dans un vrai navigateur.
