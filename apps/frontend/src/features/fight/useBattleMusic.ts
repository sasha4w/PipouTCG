import { useEffect } from "react";
import { battleIntensity } from "./battleIntensity";
import { battleMusic } from "./battleMusic";
import type { GameState } from "./fight.types";

/** Joue la musique de combat tant que l'écran est monté ; `adaptive` : l'ambiance suit la partie. */
export function useBattleMusic(gs: GameState, adaptive: boolean): void {
  const intensity = adaptive ? battleIntensity(gs) : "calm";

  // Avant `start` : le morceau démarre directement à la bonne ambiance
  useEffect(() => {
    battleMusic.setIntensity(intensity);
  }, [intensity]);

  useEffect(() => {
    battleMusic.start();
    return () => battleMusic.stop();
  }, []);
}
