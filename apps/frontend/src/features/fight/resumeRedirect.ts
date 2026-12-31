/** État de navigation posé quand une partie en cours détourne vers son écran. */
export interface FightRedirectState {
  resumedElsewhere: true;
}

const state: FightRedirectState = { resumedElsewhere: true };

/** Options de `navigate` vers l'écran de la partie reprise. */
export const RESUME_REDIRECT = { replace: true, state };
