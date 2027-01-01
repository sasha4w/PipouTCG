import { SupportType, canTransform, isBoardPhase } from "@pipou/shared";
import type { Phase } from "./fight.types";
import type { HandCard } from "./handCard";

export interface MainSlot {
  labelKey: string;
  enabled: boolean;
  hintKey?: string;
}

export interface MainSlotInput {
  phase: Phase | undefined;
  isMyTurn: boolean;
  card: HandCard | null;
  attackerSelected: boolean;
  transformUsed: boolean;
  /** La carte sélectionnée peut évoluer sur un monstre allié. */
  canEvolve?: boolean;
  /** Raison pour laquelle l'Éphémère sélectionné ne peut pas être joué. */
  playBlockedReason?: string;
}

/**
 * Phrase affichée au-dessus des boutons quand l'action principale est grisée
 * sans autre indication : dit quoi faire, ou pourquoi c'est bloqué.
 */
export function barReasonKey(
  input: MainSlotInput & { choicePending?: boolean; handEmpty?: boolean },
): string | null {
  const { phase, isMyTurn, card, choicePending, handEmpty } = input;
  if (choicePending) return "fight.bar.reason.choicePending";
  if (!phase || (phase !== "battle" && !isBoardPhase(phase))) return null;
  if (!isMyTurn) return "fight.bar.reason.oppTurn";
  const slot = mainSlot(input);
  if (slot.enabled) return null;
  if (phase === "battle") return "fight.bar.reason.pickAttacker";
  if (card === null && handEmpty) return "fight.bar.reason.handEmpty";
  if (card === null)
    return phase === "end"
      ? "fight.bar.reason.pickCardEnd"
      : "fight.bar.reason.pickCard";
  if (slot.hintKey) return slot.hintKey;
  if (slot.labelKey === "fight.transform") return "fight.transformOncePerTurn";
  return card.type === "monster" && phase === "end"
    ? "fight.bar.reason.noSummon"
    : null;
}

const IDLE: MainSlot = { labelKey: "fight.bar.action", enabled: false };

/** Contenu de l'emplacement principal : toujours un seul bouton, jamais déplacé. */
export function mainSlot({
  phase,
  isMyTurn,
  card,
  attackerSelected,
  transformUsed,
  canEvolve = false,
  playBlockedReason,
}: MainSlotInput): MainSlot {
  if (!isMyTurn) return IDLE;
  if (phase === "battle") {
    return attackerSelected
      ? { labelKey: "fight.bar.directAttack", enabled: true }
      : IDLE;
  }
  if (!phase || !isBoardPhase(phase) || card === null) return IDLE;

  if (card.type === "monster") {
    const evolveHint = canEvolve ? "fight.evolveHint" : undefined;
    // Phase de contrôle : ni transformation ni invocation normale
    if (phase === "end") return { ...IDLE, hintKey: evolveHint };
    return canTransform({ stage: card.stage ?? null, lineage: card.lineage })
      ? {
          labelKey: "fight.transform",
          enabled: !transformUsed,
          hintKey: evolveHint,
        }
      : { ...IDLE, hintKey: evolveHint ?? "fight.bar.summonHint" };
  }
  switch (card.supportType) {
    case "EPHEMERAL":
      return {
        labelKey: "fight.bar.play",
        enabled: playBlockedReason === undefined,
      };
    case SupportType.PERSISTENT:
    case SupportType.CHARGE:
      return {
        labelKey: "fight.bar.play",
        enabled: false,
        hintKey: "fight.bar.terrainHint",
      };
    case "EQUIPMENT":
      return {
        labelKey: "fight.bar.play",
        enabled: false,
        hintKey: "fight.bar.equipHint",
      };
    default:
      return IDLE;
  }
}
