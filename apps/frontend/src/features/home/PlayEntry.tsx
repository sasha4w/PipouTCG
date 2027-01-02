import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { IconArrowRight, IconMap, IconSwords } from "../../components/Icons";
import { soundService } from "../../services/sound.service";
import { nextOpponent, opponentPath } from "../adventure/adventureView";
import { useAdventureOverview } from "../adventure/useAdventureOverview";
import "./PlayEntry.css";

/**
 * Bouton principal de l'accueil : la prochaine IA d'Aventure, ou un duel
 * contre un joueur quand il n'en reste plus. Tant que l'Aventure n'est pas
 * connue (chargement, erreur), il mène à l'Arène.
 */
export default function PlayEntry() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data: adventure } = useAdventureOverview();
  const next = adventure ? nextOpponent(adventure) : null;

  let path = "/arena";
  let title = t("nav.play");
  let subtitle = t("nav.playSub");
  if (next) {
    path = opponentPath(next);
    title = t("home.adventure");
    subtitle = t("home.adventureSub", {
      opponent: next.opponent.name,
      world: next.world.name,
    });
  } else if (adventure) {
    path = "/fight";
    subtitle = t("home.pvpSub");
  }

  return (
    <div className="play-entry">
      <button
        type="button"
        className="play-entry__main"
        onClick={() => {
          soundService.play("select");
          navigate(path);
        }}
      >
        <span className="play-entry__icon">
          {next ? <IconMap size={24} /> : <IconSwords size={24} />}
        </span>
        <span className="play-entry__text">
          <span className="play-entry__title">{title}</span>
          <span className="play-entry__subtitle">{subtitle}</span>
        </span>
        <IconArrowRight size={18} />
      </button>
      <Link
        to="/arena"
        className="play-entry__all"
        onClick={() => soundService.play("select")}
      >
        {t("home.allModes")}
        <IconArrowRight size={13} />
      </Link>
    </div>
  );
}
