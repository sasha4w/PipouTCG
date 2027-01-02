import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import Button from "../../components/Button";
import { IconArrowRight } from "../../components/Icons";
import { useClaimReward, useQuests } from "../../hooks/useGameData";
import RewardLabel from "../quests/RewardLabel";
import { questTitle } from "../quests/questTitle";
import {
  homeMissions,
  isQuestClaimable,
  questProgress,
} from "../quests/questView";
import "./HomeMissions.css";

const MAX_MISSIONS = 3;

/** Missions du jour sur l'accueil. La liste complète reste sur le profil. */
export default function HomeMissions() {
  const { t } = useTranslation();
  const { data: quests } = useQuests();
  const claim = useClaimReward();

  if (!quests || quests.DAILY.length === 0) return null;
  const missions = homeMissions(quests, MAX_MISSIONS);

  return (
    <section className="home-missions" aria-labelledby="home-missions-title">
      <div className="home-section__header">
        <h2 id="home-missions-title" className="home-section__title">
          {t("home.missions")}
        </h2>
        <Link to="/profile?tab=missions" className="home-missions__all">
          {t("home.seeAll")}
          <IconArrowRight size={13} />
        </Link>
      </div>

      {missions.length === 0 ? (
        <p className="home-missions__empty">{t("home.missionsDone")}</p>
      ) : (
        <ul className="home-missions__list">
          {missions.map((quest) => {
            const { current, target } = questProgress(quest);
            const claimable = isQuestClaimable(quest);
            const pct = Math.min(100, Math.round((current / target) * 100));
            return (
              <li
                key={quest.id}
                className={`home-mission${claimable ? " home-mission--done" : ""}`}
              >
                <div className="home-mission__body">
                  <span className="home-mission__title">
                    {questTitle(quest.title)}
                  </span>
                  <div className="home-mission__progress">
                    <div className="home-mission__bar">
                      <div
                        className="home-mission__bar-fill"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="home-mission__count">
                      {current}/{target}
                    </span>
                  </div>
                </div>
                <div className="home-mission__side">
                  <RewardLabel
                    type={quest.rewardType}
                    amount={quest.rewardAmount}
                  />
                  {claimable && (
                    <Button
                      size="sm"
                      disabled={claim.isPending}
                      onClick={() => claim.mutate(quest.id)}
                    >
                      {t("quests.claim")}
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {claim.isError && (
        <p className="home-missions__error" role="alert">
          {t("home.claimError")}
        </p>
      )}
    </section>
  );
}
