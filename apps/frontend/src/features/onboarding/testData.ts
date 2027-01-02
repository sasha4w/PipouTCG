import {
  TUTORIAL_LESSONS,
  type AdventureOpponentView,
  type AdventureOverview,
  type StarterStatus,
  type TutorialOverview,
} from "@pipou/shared";

/** Données de test du parcours « Premiers pas ». */
export const starterOf = (over: Partial<StarterStatus> = {}): StarterStatus => ({
  claimed: false,
  available: true,
  decks: [],
  ...over,
});

export const tutorialOf = (done: boolean): TutorialOverview => ({
  lessons: TUTORIAL_LESSONS.map((id) => ({
    id,
    completed: done && id === "first-turn",
  })),
  reward: { gold: 100, xp: 50 },
});

const opponent = (
  id: number,
  position: number,
  state: AdventureOpponentView["state"],
): AdventureOpponentView => ({
  id,
  position,
  level: position,
  name: `IA ${id}`,
  quote: "",
  portrait: { cardId: 1, imageUrl: null },
  state,
  wins: state === "beaten" ? 1 : 0,
  isBoss: false,
  firstWin: { gold: 1, xp: 1, boosterName: null, legendary: false },
  farm: { gold: 1, xp: 1, boosterPct: 0, legendaryPct: 0, card: null },
});

const world = (
  id: number,
  order: number,
  unlocked: boolean,
  opponents: AdventureOpponentView[],
): AdventureOverview["worlds"][number] => ({
  id,
  name: `Monde ${id}`,
  cardSetId: 1,
  cardSetName: "Set",
  order,
  unlocked,
  requires: [],
  beaten: opponents.filter((o) => o.state === "beaten").length,
  completed: false,
  opponents,
});

/** Deux mondes dans le désordre ; seul le monde 3 est ouvert. */
export const adventureOf = (beaten = false): AdventureOverview => ({
  farmRewardsToday: 0,
  dailyCap: 20,
  worlds: [
    world(8, 2, false, [opponent(80, 1, "locked")]),
    world(3, 1, true, [
      opponent(32, 2, beaten ? "available" : "locked"),
      opponent(31, 1, beaten ? "beaten" : "available"),
    ]),
  ],
});
