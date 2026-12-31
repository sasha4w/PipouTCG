import type { GameState } from "./fight.types";

export type BattleIntensity = "calm" | "tense" | "triumph" | "danger";

/** Ambiance de la partie. `primes` = primes qu'il reste à prendre (0 = victoire). */
export function battleIntensity(gs: GameState): BattleIntensity {
  if (gs.phase === "mulligan") return "calm";
  const mine = gs.me.primes;
  const theirs = gs.opponent.primes;
  // À une prime chacun, le danger l'emporte
  if (theirs <= 1) return "danger";
  if (mine <= 1) return "triumph";
  if (Math.min(mine, theirs) <= 3) return "tense";
  return "calm";
}
