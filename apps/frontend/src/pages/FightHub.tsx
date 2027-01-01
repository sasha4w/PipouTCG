import type { ComponentType } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  IconArrowRight,
  IconCards,
  IconMap,
  IconSwords,
} from "../components/Icons";
import PuzzleCard from "../features/puzzle/PuzzleCard";
import TutorialEntry from "../features/tutorial/TutorialEntry";
import "./FightHub.css";

interface ModeCardProps {
  skin: "adventure" | "fight" | "decks";
  Icon: ComponentType<{ size?: number }>;
  title: string;
  desc: string;
  cta: string;
  path: string;
}

function ModeCard({ skin, Icon, title, desc, cta, path }: ModeCardProps) {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      className={`fh-card fh-card--${skin}`}
      onClick={() => navigate(path)}
    >
      <div className="fh-card__glow" />
      <div className="fh-card__icon">
        <Icon size={34} />
      </div>
      <div className="fh-card__body">
        <h2 className="fh-card__title">{title}</h2>
        <p className="fh-card__desc">{desc}</p>
        <span className="fh-card__cta">
          {cta} <IconArrowRight size={14} className="fh-arrow" />
        </span>
      </div>
    </button>
  );
}

export default function FightHub() {
  const { t } = useTranslation();

  return (
    <div className="fh-root">
      {/* Background decoration */}
      <div className="fh-bg-orb fh-bg-orb--left" />
      <div className="fh-bg-orb fh-bg-orb--right" />

      <div className="fh-content">
        <div className="fh-header">
          <h1 className="fh-title">{t("arena.title")}</h1>
          <p className="fh-subtitle">{t("arena.subtitle")}</p>
        </div>

        <TutorialEntry />

        <div className="fh-cards">
          <ModeCard
            skin="adventure"
            Icon={IconMap}
            title={t("adventure.hub.title")}
            desc={t("adventure.hub.desc")}
            cta={t("adventure.hub.cta")}
            path="/adventure"
          />
          <ModeCard
            skin="fight"
            Icon={IconSwords}
            title={t("arena.fightTitle")}
            desc={t("arena.fightDesc")}
            cta={t("arena.fightCta")}
            path="/fight"
          />
          <PuzzleCard />
          <ModeCard
            skin="decks"
            Icon={IconCards}
            title={t("arena.decksTitle")}
            desc={t("arena.decksDesc")}
            cta={t("arena.decksCta")}
            path="/decks"
          />
        </div>
      </div>
    </div>
  );
}
