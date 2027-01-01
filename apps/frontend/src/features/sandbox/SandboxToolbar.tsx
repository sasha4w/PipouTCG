import { useTranslation } from "react-i18next";
import type { Seat } from "@pipou/shared";
import Button from "../../components/Button";
import {
  IconBulb,
  IconClose,
  IconSave,
  IconUndo,
  IconWrench,
} from "../../components/Icons";

interface Props {
  /** Siège affiché. */
  seat: Seat;
  /** null : la vue suit le tour. */
  forcedSeat: Seat | null;
  onForceSeat: (seat: Seat | null) => void;
  toolsOpen: boolean;
  onToggleTools: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSave: (name: string, description?: string) => void;
  /** Ouvre l'enregistrement de la position comme défi du jour. */
  onSavePuzzle: () => void;
  /** false : la position n'est pas enregistrable (phase ou tour). */
  canSavePuzzle?: boolean;
  onClose: () => void;
}

const SEAT_LABEL: Record<Seat, string> = { p1: "J1", p2: "J2" };

/** Barre du sandbox : vue jouée, annuler/refaire, outils, sauvegarde. */
export default function SandboxToolbar({
  seat,
  forcedSeat,
  onForceSeat,
  toolsOpen,
  onToggleTools,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onSave,
  onSavePuzzle,
  canSavePuzzle = true,
  onClose,
}: Props) {
  const { t } = useTranslation();
  return (
    <div className="sb-toolbar" role="toolbar" aria-label="Outils du sandbox">
      <div className="sb-toolbar__group">
        <span className="sb-toolbar__label">Vue</span>
        <Button
          size="sm"
          variant="ghost-bordeaux"
          active={forcedSeat === null}
          title="La vue suit le joueur qui doit agir"
          onClick={() => onForceSeat(null)}
        >
          Auto ({SEAT_LABEL[seat]})
        </Button>
        {(["p1", "p2"] as const).map((s) => (
          <Button
            key={s}
            size="sm"
            variant="ghost-bordeaux"
            active={forcedSeat === s}
            onClick={() => onForceSeat(s)}
          >
            {SEAT_LABEL[s]}
          </Button>
        ))}
      </div>
      <div className="sb-toolbar__group">
        <Button
          size="icon"
          variant="ghost-bordeaux"
          aria-label="Annuler"
          title="Annuler"
          disabled={!canUndo}
          onClick={onUndo}
        >
          <IconUndo />
        </Button>
        <Button
          size="icon"
          variant="ghost-bordeaux"
          aria-label="Refaire"
          title="Refaire"
          disabled={!canRedo}
          onClick={onRedo}
        >
          <IconUndo style={{ transform: "scaleX(-1)" }} />
        </Button>
        <Button
          size="icon"
          variant="ghost-bordeaux"
          active={toolsOpen}
          aria-label="Outils"
          title="Deck, mise en place, main adverse"
          onClick={onToggleTools}
        >
          <IconWrench size={18} />
        </Button>
        <Button
          size="icon"
          variant="ghost-bordeaux"
          aria-label="Sauver le scénario"
          title="Sauver le scénario"
          onClick={() => {
            const name = window.prompt("Nom du scénario ?")?.trim();
            if (!name) return;
            const description = window
              .prompt("Description (facultative) ?")
              ?.trim();
            onSave(name, description || undefined);
          }}
        >
          <IconSave size={18} />
        </Button>
        <Button
          size="icon"
          variant="ghost-bordeaux"
          aria-label={t("puzzle.admin.save_puzzle")}
          title={
            canSavePuzzle
              ? t("puzzle.admin.save_puzzle")
              : t("puzzle.admin.save_need_main")
          }
          disabled={!canSavePuzzle}
          onClick={onSavePuzzle}
        >
          <IconBulb size={18} />
        </Button>
        <Button
          size="icon"
          variant="ghost-bordeaux"
          aria-label="Fermer le sandbox"
          title="Fermer le sandbox"
          onClick={() => {
            if (
              window.confirm(
                "Fermer ce sandbox ? L'état non sauvegardé sera perdu.",
              )
            )
              onClose();
          }}
        >
          <IconClose size={16} />
        </Button>
      </div>
    </div>
  );
}
