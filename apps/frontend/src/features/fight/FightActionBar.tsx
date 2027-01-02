import type { TutorialHint } from "@pipou/shared";
import { useTranslation } from "react-i18next";
import "./FightActionBar.css";
import type { Phase } from "./fight.types";
import type { HandCard } from "./handCard";
import { barReasonKey, mainSlot } from "./mainSlot";

interface Props {
  phase: Phase | undefined;
  isMyTurn: boolean;
  selectedCard: HandCard | null;
  attackerSelected: boolean;
  /** Transformation déjà utilisée ce tour. */
  transformUsed: boolean;
  /** Raison pour laquelle l'Éphémère sélectionné ne peut pas être joué. */
  playBlockedReason?: string;
  /** Indication propre à la carte sélectionnée ; prioritaire sur la raison générale. */
  hint?: string;
  /** Un choix de carte attend ma réponse : les boutons sont suspendus. */
  choicePending?: boolean;
  handEmpty?: boolean;
  onRecycle: () => void;
  onMain: () => void;
  /** Tutoriel : bouton à mettre en avant. */
  coach?: TutorialHint;
}

/** Deux emplacements fixes : Recycler à gauche, action principale à droite. */
export default function FightActionBar({
  phase,
  isMyTurn,
  selectedCard,
  attackerSelected,
  transformUsed,
  playBlockedReason,
  hint,
  choicePending = false,
  handEmpty = false,
  onRecycle,
  onMain,
  coach,
}: Props) {
  const { t } = useTranslation();

  // Phase de contrôle : Recycler devient Défausser, toujours proposé
  const discarding = phase === "end";
  const canRecycle =
    isMyTurn && selectedCard !== null && (phase === "main" || discarding);
  const slotInput = {
    phase,
    isMyTurn,
    card: selectedCard,
    attackerSelected,
    transformUsed,
    playBlockedReason,
  };
  const slot = mainSlot(slotInput);
  const reasonKey = barReasonKey({ ...slotInput, choicePending, handEmpty });
  // Tutoriel : la bulle dit déjà quoi faire, une autre consigne la contredirait
  const reason = hint || (reasonKey && !coach ? t(reasonKey) : "");

  return (
    <div className="fab-bar">
      {/* Hauteur réservée même vide : le plateau ne bouge pas */}
      <p className="fab-reason" role="status">
        {reason}
      </p>
      <div className="fab-btns">
        <button
          type="button"
          className={`fab-btn fab-btn--recycle${coach?.button === "recycle" ? " coach-hl" : ""}`}
          disabled={!canRecycle}
          title={t("fight.bar.recycleTitle")}
          onClick={onRecycle}
        >
          {t(discarding ? "fight.bar.discardAction" : "fight.bar.recycle")}
        </button>
        <button
          type="button"
          className="fab-btn fab-btn--main"
          disabled={!slot.enabled}
          title={
            slot.labelKey === "fight.transform" && transformUsed
              ? t("fight.transformOncePerTurn")
              : slot.labelKey === "fight.transform"
                ? t("fight.transformTitle")
                : undefined
          }
          onClick={onMain}
        >
          {t(slot.labelKey)}
        </button>
      </div>
    </div>
  );
}
