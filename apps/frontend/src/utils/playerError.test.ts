import { beforeAll, describe, expect, it } from "vitest";
import i18n from "../i18n";
import { AppError } from "./errors";
import { playerErrorMessage, translateServerText } from "./playerError";

const t = i18n.t;
const apiError = (message: string, statusCode?: number) =>
  new AppError(message, { category: "API", statusCode });

describe("playerErrorMessage", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("en");
  });

  it("traduit un texte connu du serveur dans la langue du joueur", () => {
    expect(
      playerErrorMessage(apiError("Or insuffisant.", 400), t, "shop.buy_error"),
    ).toBe(t("errors.no_gold"));
  });

  it("n'affiche jamais un texte inconnu du serveur", () => {
    expect(
      playerErrorMessage(apiError("ER_DUP_ENTRY", 400), t, "shop.buy_error"),
    ).toBe(t("shop.buy_error"));
  });

  it("distingue serveur injoignable, trop d'actions et panne", () => {
    const message = (status?: number) =>
      playerErrorMessage(apiError("x", status), t, "shop.buy_error");
    expect(message()).toBe(t("errors.network"));
    expect(message(429)).toBe(t("errors.rate_limit"));
    expect(message(503)).toBe(t("errors.server"));
  });

  it("utilise le message de repli pour une erreur qui ne vient pas de l'API", () => {
    expect(playerErrorMessage(new Error("boom"), t, "shop.buy_error")).toBe(
      t("shop.buy_error"),
    );
  });
});

describe("translateServerText", () => {
  it.each([
    ["Pas assez de gold", "no_gold"],
    ["Stock insuffisant. Disponible : 2.", "not_owned"],
    ["Tu ne possèdes pas assez d’exemplaires disponibles", "not_owned"],
    ["Starter Deck déjà réclamé", "starter_claimed"],
  ])("reconnaît « %s »", (text, key) => {
    expect(translateServerText(text, t)).toBe(t(`errors.${key}`));
  });

  it("rend undefined pour un texte inconnu", () => {
    expect(translateServerText("autre chose", t)).toBeUndefined();
  });

  it.each(["fr", "en", "ko"])("a tous ses textes en %s", (lng) => {
    const keys = Object.keys(
      i18n.getResource("fr", "translation", "errors") as Record<string, string>,
    );
    for (const key of keys)
      expect(i18n.exists(`errors.${key}`, { lng, fallbackLng: [] })).toBe(true);
  });
});
