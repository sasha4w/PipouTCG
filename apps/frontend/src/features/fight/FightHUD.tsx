import type { TutorialHint } from "@pipou/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import "./FightHUD.css";
import type { MyState, OppState, Phase } from "./fight.types";
import { HAND_LIMIT, STARTING_PRIMES } from "@pipou/shared";
import {
  IconCards,
  IconChest,
  IconChevronDown,
  IconFlag,
  IconHand,
  IconHourglass,
  IconScroll,
  IconSkull,
} from "../../components/Icons";
import BottomSheet from "../../components/BottomSheet";
import PhaseMenu from "./PhaseMenu";
import { phaseOptions, type PhaseOption } from "./phaseOptions";

interface Props {
  me: MyState;
  opponent: OppState;
  phase: Phase;
  turnNumber: number;
  isMyTurn: boolean;
  /** null : pas de timer. */
  timeLeft: number | null;
  /** Taille de ma main : bloque « Finir le tour » au-delà de la limite. */
  handSize: number;
  onPickPhase: (option: PhaseOption) => void;
  onOpenLog: () => void;
  onOpenGraveyard: (side: "me" | "opponent") => void;
  /** Absent : pas de bouton d'abandon. */
  onSurrender?: () => void;
  /** Tutoriel : la pastille de phase est mise en avant quand il faut passer la phase. */
  coach?: TutorialHint;
}

/**
 * `primes` = primes restantes à récupérer ; les coffres se colorent à mesure
 * qu'elles sont prises. Un appui explique la règle.
 */
function PrimesRow({
  primes,
  username,
  onExplain,
}: {
  primes: number;
  username: string;
  onExplain: () => void;
}) {
  const { t } = useTranslation();
  const count = STARTING_PRIMES - primes;
  return (
    <button
      type="button"
      className="hud-primes"
      aria-haspopup="dialog"
      aria-label={t("fight.hud.primesTaken", {
        name: username,
        taken: count,
        total: STARTING_PRIMES,
      })}
      onClick={onExplain}
    >
      {Array.from({ length: STARTING_PRIMES }).map((_, i) => {
        const taken = i < count;
        return (
          <span
            key={i}
            className={`hud-prime${taken ? " hud-prime--earned" : ""}`}
          >
            <IconChest size={17} color={taken ? "#7a1c3b" : "#8a8a8a"} />
          </span>
        );
      })}
      <span className="hud-primes-count">
        {count}/{STARTING_PRIMES}
      </span>
    </button>
  );
}

export default function FightHUD({
  me,
  opponent,
  phase,
  turnNumber,
  isMyTurn,
  timeLeft,
  handSize,
  onPickPhase,
  onOpenLog,
  onOpenGraveyard,
  onSurrender,
  coach,
}: Props) {
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [primesHelpOpen, setPrimesHelpOpen] = useState(false);
  const options = phaseOptions(phase, handSize);
  const canPickPhase = isMyTurn && options.length > 0;
  const chipClass = `hud-phase-chip hud-phase-chip--${isMyTurn ? "mine" : "theirs"}${coach?.button === "end_phase" || coach?.button === "end_turn" ? " coach-hl" : ""}`;
  const phaseLabel = (
    <>
      <span className="hud-phase-prefix">{t("fight.hud.phasePrefix")}</span>
      <span>
        {t(phase === "end" ? "fight.hud.phaseEnd" : `fight.phase.${phase}`)}
      </span>
    </>
  );
  return (
    <div className="hud">
      {/* ── Ligne adversaire ── */}
      <div className="hud-row hud-row--opp">
        <span className="hud-name hud-name--opp">{opponent.username}</span>
        {opponent.title && (
          <span className="hud-title">
            {t(`achievements.titles.${opponent.title}`)}
          </span>
        )}
        <PrimesRow
          primes={opponent.primes}
          username={opponent.username}
          onExplain={() => setPrimesHelpOpen(true)}
        />
        <span
          className="hud-stat"
          title={t("fight.hud.deck", { count: opponent.deckCount })}
        >
          <IconCards size={12} color="currentColor" />
          {opponent.deckCount}
        </span>
        <span
          className="hud-stat"
          title={t("fight.hud.hand", { count: opponent.handCount })}
        >
          <IconHand size={12} color="currentColor" />
          {opponent.handCount}
        </span>
      </div>

      {/* ── Ligne centrale : phase + tour + timer ── */}
      <div className="hud-center">
        <span className="hud-center-left">
          <span className="hud-turn-num">
            {t("fight.hud.turn", { count: turnNumber })}
          </span>
        </span>
        <span className="hud-phase-wrap">
          {canPickPhase ? (
            <button
              type="button"
              className={chipClass}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((o) => !o)}
            >
              {phaseLabel}
              <IconChevronDown size={11} color="currentColor" />
            </button>
          ) : (
            <span className={chipClass}>{phaseLabel}</span>
          )}
          {menuOpen && canPickPhase && (
            <PhaseMenu
              phase={phase}
              options={options}
              discardCount={Math.max(0, handSize - HAND_LIMIT)}
              onPick={(o) => {
                setMenuOpen(false);
                onPickPhase(o);
              }}
              onClose={() => setMenuOpen(false)}
              coach={coach}
            />
          )}
        </span>
        <span className="hud-actions">
          <button
            type="button"
            className="hud-icon-btn"
            aria-label={t("fight.hud.log")}
            onClick={onOpenLog}
          >
            <IconScroll size={16} />
          </button>
          <button
            type="button"
            className="hud-icon-btn"
            aria-label={t("fight.hud.myGraveyard", {
              count: me.graveyard.length,
            })}
            disabled={me.graveyard.length === 0}
            onClick={() => onOpenGraveyard("me")}
          >
            <IconSkull size={16} />
          </button>
          <button
            type="button"
            className="hud-icon-btn hud-icon-btn--opp"
            aria-label={t("fight.hud.oppGraveyard", {
              count: opponent.graveyard.length,
            })}
            disabled={opponent.graveyard.length === 0}
            onClick={() => onOpenGraveyard("opponent")}
          >
            <IconSkull size={16} />
          </button>
          {onSurrender && (
            <button
              type="button"
              className="hud-icon-btn"
              aria-label={t("fight.hud.surrender")}
              onClick={onSurrender}
            >
              <IconFlag size={16} />
            </button>
          )}
        </span>
      </div>

      {/* ── Ligne moi ── */}
      <div className="hud-row hud-row--me">
        <span className="hud-name hud-name--me">{me.username}</span>
        {me.title && (
          <span className="hud-title">
            {t(`achievements.titles.${me.title}`)}
          </span>
        )}
        <PrimesRow
          primes={me.primes}
          username={me.username}
          onExplain={() => setPrimesHelpOpen(true)}
        />
        <span
          className="hud-stat"
          title={t("fight.hud.deck", { count: me.deckCount })}
        >
          <IconCards size={12} color="currentColor" />
          {me.deckCount}
        </span>
        {isMyTurn && timeLeft !== null && (
          <span
            className={`hud-timer${timeLeft < 20 ? " hud-timer--urgent" : ""}`}
          >
            <span className="hud-timer-icon">
              <IconHourglass size={12} />
            </span>
            {timeLeft}s
          </span>
        )}
      </div>

      {primesHelpOpen && (
        <BottomSheet
          title={t("fight.hud.primesHelp.title")}
          closeLabel={t("fight.confirm.close")}
          onClose={() => setPrimesHelpOpen(false)}
        >
          <ul className="hud-primes-help">
            <li>{t("fight.hud.primesHelp.goal", { count: STARTING_PRIMES })}</li>
            <li>{t("fight.hud.primesHelp.win")}</li>
            <li>{t("fight.hud.primesHelp.guard")}</li>
          </ul>
        </BottomSheet>
      )}
    </div>
  );
}
