import { isAchievementClaimable } from "@pipou/shared";
import { useAchievements, useQuests } from "../../hooks/useGameData";
import { hasClaimableQuest } from "./questView";

/** Une mission ou un succès attend d'être réclamé sur le profil. */
export function useHasClaimable(): boolean {
  const { data: quests } = useQuests();
  const { data: achievements } = useAchievements();
  return (
    (quests !== undefined && hasClaimableQuest(quests)) ||
    (achievements?.families.some(isAchievementClaimable) ?? false)
  );
}
