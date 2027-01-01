import type { TFunction } from "i18next";
import { AppError, apiErrorMessage, parseApiError } from "./errors";

/**
 * Textes du serveur reconnus, et la clé `errors.*` qui dit au joueur quoi faire.
 * Le premier motif qui correspond gagne : les plus précis sont en haut.
 */
const KNOWN_SERVER_TEXTS: readonly (readonly [RegExp, string])[] = [
  [/pas assez de gold|not enough gold|or insuffisant/i, "no_gold"],
  [/propre annonce/i, "own_listing"],
  [/annonce (indisponible|introuvable|non active)|déjà vendue/i, "listing_gone"],
  [/quantité invalide/i, "quantity"],
  [
    /stock insuffisant|quantité de .+ insuffisante|pas assez d'exemplaires|possèdes pas cette carte|verrou supérieur/i,
    "not_owned",
  ],
  [/ne poss[eè]de[sz]? pas ce (booster|bundle)|inventaire introuvable/i, "item_gone"],
  [/starter deck déjà réclamé/i, "starter_claimed"],
  [/starter decks? ne sont pas disponibles/i, "starter_unavailable"],
  [/déjà réclamée?|already claimed/i, "already_claimed"],
  [/pas encore atteint|not completed yet/i, "not_ready"],
  [/relance du jour déjà utilisée/i, "reroll_used"],
  [/aucune autre quête/i, "no_other_quest"],
  [/seul un jour manqué/i, "rescue_expired"],
  [/bannière n'est plus disponible/i, "banner_gone"],
  [/plus le défi du jour/i, "puzzle_expired"],
  [/déjà une partie en cours/i, "match_running"],
];

/** Texte du serveur traduit, undefined s'il n'est pas connu. */
export function translateServerText(
  text: string,
  t: TFunction,
): string | undefined {
  const normalized = text.replace(/’/g, "'");
  const known = KNOWN_SERVER_TEXTS.find(([pattern]) => pattern.test(normalized));
  return known && t(`errors.${known[1]}`);
}

/**
 * Message d'erreur à montrer au joueur : toujours dans sa langue, et toujours
 * avec la marche à suivre. Le texte brut du serveur n'est jamais affiché.
 */
export function playerErrorMessage(
  error: unknown,
  t: TFunction,
  fallbackKey: string,
): string {
  const { context } = error instanceof AppError ? error : parseApiError(error);
  const status = context.statusCode;

  // Erreur d'API sans statut : la requête n'a reçu aucune réponse
  if (
    context.category === "Network" ||
    (context.category === "API" && status === undefined)
  )
    return t("errors.network");
  if (status === 429) return t("errors.rate_limit");
  if (status !== undefined && status >= 500) return t("errors.server");

  const text = apiErrorMessage(error);
  return (text && translateServerText(text, t)) || t(fallbackKey);
}
