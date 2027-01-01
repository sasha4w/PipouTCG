import {
  QUEST_LIST_KEYS,
  type UserQuest,
  type UserQuestsResponse,
} from "@pipou/shared";

/** Avancement cumulé des conditions d'une mission. */
export function questProgress(quest: UserQuest): {
  current: number;
  target: number;
} {
  const conds = quest.progress?.conditions ?? [];
  if (conds.length === 0) return { current: 0, target: 1 };
  return {
    current: conds.reduce((s, c) => s + (c.current ?? 0), 0),
    target: conds.reduce((s, c) => s + (c.target ?? 1), 0),
  };
}

export const isQuestClaimable = (quest: UserQuest): boolean =>
  quest.isCompleted && !quest.rewardClaimed;

/** Une mission au moins, toutes catégories confondues, attend d'être réclamée. */
export const hasClaimableQuest = (quests: UserQuestsResponse): boolean =>
  QUEST_LIST_KEYS.some((key) => quests[key].some(isQuestClaimable));

/** Missions du jour de l'accueil : à réclamer d'abord, déjà réclamées exclues. */
export function homeMissions(
  quests: UserQuestsResponse,
  max: number,
): UserQuest[] {
  return quests.DAILY.filter((q) => !q.rewardClaimed)
    .sort((a, b) => Number(isQuestClaimable(b)) - Number(isQuestClaimable(a)))
    .slice(0, max);
}
