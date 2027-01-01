import type { UserQuest, UserQuestsResponse } from "@pipou/shared";

/** Données de test des missions. */
export const questOf = (
  id: number,
  over: Partial<UserQuest> = {},
): UserQuest => ({
  id,
  questId: id,
  title: `Mission ${id}`,
  description: null,
  resetType: "DAILY",
  rewardType: "GOLD",
  rewardAmount: 100,
  rewardItemId: null,
  progress: {
    operator: "AND",
    conditions: [
      { type: "OPEN_BOOSTER", current: 0, target: 1, completed: false },
    ],
    globalCompleted: false,
  },
  isCompleted: false,
  rewardClaimed: false,
  resetAt: "2027-01-02T00:00:00.000Z",
  ...over,
});

export const questsOf = (
  over: Partial<UserQuestsResponse> = {},
): UserQuestsResponse => ({
  DAILY: [],
  WEEKLY: [],
  MONTHLY: [],
  EVENT: [],
  rerollAvailable: true,
  dailyResetAt: "2027-01-02T00:00:00.000Z",
  weeklyResetAt: "2027-01-04T00:00:00.000Z",
  ...over,
});
