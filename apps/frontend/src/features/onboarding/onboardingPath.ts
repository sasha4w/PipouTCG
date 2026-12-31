import type {
  AdventureOverview,
  StarterStatus,
  TutorialLessonId,
  TutorialOverview,
} from "@pipou/shared";
import { sortWorlds } from "../adventure/adventureView";

export type OnboardingStepId = "starter" | "lesson" | "fight";

export interface OnboardingStep {
  id: OnboardingStepId;
  done: boolean;
}

export interface OnboardingPath {
  steps: OnboardingStep[];
  /** Première étape à faire. */
  current: OnboardingStepId;
  /** Fiche de la première IA à affronter, ou null si l'aventure est vide. */
  firstFightUrl: string | null;
}

/** Leçon demandée par le parcours. */
export const FIRST_LESSON: TutorialLessonId = "first-turn";

/** Écran d'aventure qui s'ouvre sur la première IA jouable. */
export function firstFightUrl(adventure: AdventureOverview): string | null {
  for (const world of sortWorlds(adventure.worlds)) {
    if (!world.unlocked) continue;
    const opponent = [...world.opponents]
      .sort((a, b) => a.position - b.position)
      .find((o) => o.state === "available");
    if (opponent) return `/adventure/${world.id}?opponent=${opponent.id}`;
  }
  return null;
}

/**
 * Parcours « Premiers pas », déduit de l'état du compte. Null quand il est
 * fini : toutes les étapes faites, ou une première IA déjà battue. Une étape
 * impossible (starters non configurés, aventure vide) est retirée.
 */
export function onboardingPath(
  starter: StarterStatus,
  tutorial: TutorialOverview,
  adventure: AdventureOverview,
): OnboardingPath | null {
  if (adventure.worlds.some((w) => w.beaten > 0)) return null;

  const fightUrl = firstFightUrl(adventure);
  const lesson = tutorial.lessons.find((l) => l.id === FIRST_LESSON);
  const steps: OnboardingStep[] = [];
  if (starter.claimed || starter.available)
    steps.push({ id: "starter", done: starter.claimed });
  if (lesson) steps.push({ id: "lesson", done: lesson.completed });
  if (fightUrl) steps.push({ id: "fight", done: false });

  const current = steps.find((s) => !s.done);
  if (!current) return null;
  return { steps, current: current.id, firstFightUrl: fightUrl };
}

/** L'étape n'est pas faite, alors qu'elle fait partie du parcours. */
export const isStepPending = (
  path: OnboardingPath | null,
  id: OnboardingStepId,
): boolean => path?.steps.some((s) => s.id === id && !s.done) ?? false;
