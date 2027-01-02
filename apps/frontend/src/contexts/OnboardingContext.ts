import { createContext, useContext } from "react";
import type { OnboardingPath } from "../features/onboarding/onboardingPath";

interface OnboardingContextType {
  /** Parcours « Premiers pas » en cours, ou null. */
  path: OnboardingPath | null;
  /** On ne sait pas encore si le compte a un parcours en cours. */
  isPending: boolean;
  /** Masque le parcours sur cet appareil. */
  skip: () => void;
}

export const OnboardingContext = createContext<OnboardingContextType>({
  path: null,
  isPending: false,
  skip: () => {},
});

export const useOnboardingContext = () => useContext(OnboardingContext);
