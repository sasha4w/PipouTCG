import { describe, expect, it } from "vitest";
import { questOf, questsOf } from "./testData";
import { hasClaimableQuest, homeMissions, questProgress } from "./questView";

const done = { isCompleted: true };
const claimed = { isCompleted: true, rewardClaimed: true };

describe("homeMissions", () => {
  it("met les missions à réclamer d'abord et garde l'ordre des autres", () => {
    const quests = questsOf({
      DAILY: [questOf(1), questOf(2), questOf(3, done)],
    });
    expect(homeMissions(quests, 3).map((q) => q.id)).toEqual([3, 1, 2]);
  });

  it("exclut les missions réclamées et s'arrête au maximum", () => {
    const quests = questsOf({
      DAILY: [questOf(1, claimed), questOf(2), questOf(3), questOf(4, done)],
    });
    expect(homeMissions(quests, 2).map((q) => q.id)).toEqual([4, 2]);
  });

  it("ne modifie pas la liste d'origine", () => {
    const quests = questsOf({ DAILY: [questOf(1), questOf(2, done)] });
    homeMissions(quests, 3);
    expect(quests.DAILY.map((q) => q.id)).toEqual([1, 2]);
  });
});

describe("hasClaimableQuest", () => {
  it("regarde toutes les catégories", () => {
    expect(hasClaimableQuest(questsOf({ WEEKLY: [questOf(1, done)] }))).toBe(true);
  });
  it("ignore les missions en cours ou déjà réclamées", () => {
    const quests = questsOf({ DAILY: [questOf(1), questOf(2, claimed)] });
    expect(hasClaimableQuest(quests)).toBe(false);
  });
});

it("questProgress cumule les conditions", () => {
  const quest = questOf(1, {
    progress: {
      operator: "AND",
      globalCompleted: false,
      conditions: [
        { type: "OPEN_BOOSTER", current: 1, target: 2, completed: false },
        { type: "WIN_FIGHT", current: 1, target: 1, completed: true },
      ],
    },
  });
  expect(questProgress(quest)).toEqual({ current: 2, target: 3 });
});
