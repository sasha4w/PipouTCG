import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { adventureService } from "../../services/adventure.service";
import { starterDeckService } from "../../services/starterDeck.service";
import { tutorialService } from "../../services/tutorial.service";
import { QUERY_KEYS } from "../../utils/querykeys";
import { onboardingPath } from "./onboardingPath";

const hiddenKey = (userId: number) => `onboarding-hidden:${userId}`;

function readHidden(userId: number): boolean {
  try {
    return window.localStorage.getItem(hiddenKey(userId)) !== null;
  } catch {
    return false;
  }
}

function writeHidden(userId: number): void {
  try {
    window.localStorage.setItem(hiddenKey(userId), "1");
  } catch {
    // stockage indisponible : le parcours reste masqué jusqu'au rechargement
  }
}

/**
 * Parcours « Premiers pas » du compte. Une fois fini ou passé, l'appareil le
 * retient et les données ne sont plus demandées. En cas d'erreur de
 * chargement, pas de parcours : l'accueil normal s'affiche.
 */
export function useOnboarding(userId?: number) {
  const [skippedFor, setSkippedFor] = useState<number | undefined>();
  const [wasActive, setWasActive] = useState(false);

  const hidden =
    userId !== undefined && (skippedFor === userId || readHidden(userId));
  const enabled = userId !== undefined && !hidden;

  const starter = useQuery({
    queryKey: QUERY_KEYS.starterStatus,
    queryFn: () => starterDeckService.getStatus(),
    staleTime: 1000 * 60 * 5,
    enabled,
  });
  const tutorial = useQuery({
    queryKey: QUERY_KEYS.tutorial,
    queryFn: () => tutorialService.getOverview(),
    enabled,
  });
  const adventure = useQuery({
    queryKey: QUERY_KEYS.adventure,
    queryFn: () => adventureService.getOverview(),
    enabled,
  });

  const loaded =
    enabled && starter.data && tutorial.data && adventure.data
      ? { path: onboardingPath(starter.data, tutorial.data, adventure.data) }
      : null;
  const path = loaded?.path ?? null;
  const finished = loaded !== null && path === null;
  const failed = starter.isError || tutorial.isError || adventure.isError;
  const isPending = !hidden && !loaded && !failed;

  // Ajustement d'état pendant le rendu : le parcours a été vu dans cette session.
  if (path && !wasActive) setWasActive(true);

  useEffect(() => {
    if (finished && userId !== undefined) writeHidden(userId);
  }, [finished, userId]);

  return {
    path,
    isPending,
    /**
     * Retient l'ouverture automatique de la récompense du jour, jusqu'à la fin
     * de la session : elle s'ouvrirait sinon par-dessus la première victoire.
     */
    holdsDailyReward: isPending || path !== null || wasActive,
    skip: () => {
      if (userId === undefined) return;
      writeHidden(userId);
      setSkippedFor(userId);
    },
  };
}
