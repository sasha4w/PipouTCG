import { useRef, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import type { TutorialStepView } from "@pipou/shared";
import Button from "../../components/Button";
import {
  IconArrowRight,
  IconChevronDown,
  IconHourglass,
} from "../../components/Icons";

interface Props {
  step: TutorialStepView;
  onNext: () => void;
  onQuit: () => void;
}

/**
 * Consigne de la leçon : une fenêtre au centre pour la lire, puis un bandeau de
 * hauteur fixe pour la garder sous les yeux en jouant. Le plateau ne change
 * jamais de taille. Les coups de l'adversaire n'ouvrent pas de fenêtre.
 */
export default function TutorialCoach({ step, onNext, onQuit }: Props) {
  const { t } = useTranslation();
  /** Étape dont la fenêtre a été réduite ; l'étape suivante la rouvre. */
  const [reducedStep, setReducedStep] = useState<number | null>(null);
  const actionRef = useRef<HTMLButtonElement>(null);
  const open = step.kind !== "opponent" && reducedStep !== step.index;
  const reduce = () => setReducedStep(step.index);

  const stepOf = t("tutorial.ui.stepOf", {
    n: step.index + 1,
    total: step.total,
  });
  const text = <Trans i18nKey={step.textKey} components={{ b: <strong /> }} />;

  return (
    <>
      {open ? (
        <div className="tut-strip" aria-hidden="true" />
      ) : step.kind === "opponent" ? (
        <div className="tut-strip" role="status">
          <IconHourglass size={16} />
          <span className="tut-strip__text">
            <strong>{t("tutorial.ui.opponentPlaying")}</strong> {text}
          </span>
        </div>
      ) : (
        <button
          type="button"
          className="tut-strip"
          title={t("tutorial.ui.reopen")}
          onClick={() => setReducedStep(null)}
        >
          <span className="tut-strip__step">
            {step.index + 1}/{step.total}
          </span>
          <span className="tut-strip__text">{text}</span>
          <IconChevronDown size={16} />
        </button>
      )}

      {open && (
        <div
          key={step.index}
          className="tut-coach-overlay"
          onClick={step.kind === "player" ? reduce : undefined}
          onAnimationEnd={() => actionRef.current?.focus()}
        >
          <div
            className="tut-coach"
            role="dialog"
            aria-label={stepOf}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="tut-coach__head">
              <span className="tut-coach__step">{stepOf}</span>
              <button
                type="button"
                className="tut-coach__quit"
                onClick={onQuit}
              >
                {t("tutorial.ui.quit")}
              </button>
            </div>
            <p className="tut-coach__text">{text}</p>
            {step.kind === "info" ? (
              <Button ref={actionRef} onClick={onNext}>
                {t("tutorial.ui.next")}
                <IconArrowRight size={16} />
              </Button>
            ) : (
              <Button ref={actionRef} onClick={reduce}>
                {t("tutorial.ui.yourMove")}
              </Button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
