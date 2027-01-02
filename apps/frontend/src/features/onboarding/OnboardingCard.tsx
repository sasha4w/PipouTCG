import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import Button from "../../components/Button";
import {
  IconCheck,
  IconGift,
  IconScroll,
  IconSwords,
} from "../../components/Icons";
import { useOnboardingContext } from "../../contexts/OnboardingContext";
import { useStarterDeck } from "../../contexts/StarterDeckContext";
import { soundService } from "../../services/sound.service";
import { lessonPath } from "../tutorial/tutorialView";
import {
  FIRST_LESSON,
  type OnboardingPath,
  type OnboardingStepId,
} from "./onboardingPath";
import "./OnboardingCard.css";

const STEP_ICONS = {
  starter: IconGift,
  lesson: IconScroll,
  fight: IconSwords,
} satisfies Record<OnboardingStepId, unknown>;

/** Carte de l'accueil : les étapes du parcours et un bouton vers la prochaine. */
export default function OnboardingCard({ path }: { path: OnboardingPath }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { skip } = useOnboardingContext();
  const { openModal } = useStarterDeck();
  const CurrentIcon = STEP_ICONS[path.current];

  const goToCurrent = () => {
    soundService.play("select");
    if (path.current === "starter") openModal();
    else if (path.current === "lesson") navigate(lessonPath(FIRST_LESSON));
    else if (path.firstFightUrl) navigate(path.firstFightUrl);
  };

  return (
    <section className="onb" aria-labelledby="onb-title">
      <div className="onb__head">
        <h2 id="onb-title" className="onb__title">
          {t("onboarding.title")}
        </h2>
        <button type="button" className="onb__skip" onClick={skip}>
          {t("onboarding.skip")}
        </button>
      </div>
      <ol className="onb__steps">
        {path.steps.map((step, i) => {
          const isCurrent = step.id === path.current;
          const classes = ["onb__step"];
          if (step.done) classes.push("onb__step--done");
          if (isCurrent) classes.push("onb__step--current");
          return (
            <li
              key={step.id}
              className={classes.join(" ")}
              aria-current={isCurrent ? "step" : undefined}
            >
              <span className="onb__num">
                {step.done ? <IconCheck size={16} /> : i + 1}
              </span>
              <span className="onb__text">
                <span className="onb__name">
                  {t(`onboarding.step.${step.id}.title`)}
                  {step.done && (
                    <span className="onb__sr"> {t("onboarding.done")}</span>
                  )}
                </span>
                {isCurrent && (
                  <span className="onb__desc">
                    {t(`onboarding.step.${step.id}.desc`)}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
      <Button size="lg" fullWidth onClick={goToCurrent}>
        <CurrentIcon size={18} />
        {t(`onboarding.step.${path.current}.action`)}
      </Button>
    </section>
  );
}
