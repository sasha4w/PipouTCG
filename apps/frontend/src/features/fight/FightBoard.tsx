import type React from "react";
import { useState, useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import "./FightBoard.css";
import "./coach.css";
import type { TutorialHint } from "@pipou/shared";
import {
  RARITY_COLOR,
  type GameState,
  type MonsterOnBoard,
  type Phase,
} from "./fight.types";
import FightHUD from "./FightHUD";
import FightFxLayer from "./FightFxLayer";
import { boardFxFromEvents } from "./fightEvents";
import { useFightSfx } from "./useFightSfx";
import TerrainBackground from "./TerrainBackground";
import { pickActiveTerrain, terrainWaveZone } from "./terrainSelection";
import { useAnimationPrefs } from "../../contexts/useAnimationPrefs";
import ZoneRow from "./Zonerow/ZoneRow";
import FightHand from "./FightHand";
import { IconVirus } from "../../components/Icons";
import { toHandCard, type HandCard } from "./handCard";
import FightActionBar from "./FightActionBar";
import FightLog from "./FightLog";
import GraveyardPile from "./GraveyardPile";
import EnergyCounter from "./EnergyCounter";
import TurnBanner from "./TurnBanner";
import SelectionHint from "./SelectionHint";
import { mainSlot } from "./mainSlot";
import ConfirmActionSheet from "./ConfirmActionSheet";
import { confirmText, type PendingAction } from "./pendingAction";
import { equipIntent, zoneIntent } from "./supportPlay";
import { ReplaceSupportDialog } from "./ReplaceSupportDialog";
import type { CardInstance } from "./fight.types";
import { paymentBalance } from "./payment";
import type { PhaseOption } from "./phaseOptions";
import SummonCostModal from "./SummonCostModal";
import CardPickModal from "./CardPickModal";
import { releveOptions } from "./releve";
import { unmetChargeRequirements } from "./chargeRequirements";
import type { PendingChoice, ClientChoiceCandidate } from "./fight.types";
import {
  canEvolveNow,
  canEvolveOnto,
  canImplantOn,
  canSummonFromHand,
  canSummonOnEnemySide,
  evolutionCost,
  graveyardCountRequirement,
  graveyardHasAllElements,
  isBoardPhase,
  isSpecialSummon,
  meetsGraveyardCount,
  requiresAllElements,
  summonOnlyByEffect,
  ephemeralTargetSide,
  isImplanted,
  isPlantedBy,
  isTargetableByEphemeral,
  type CardEffect,
  SupportType,
  type CombatMode,
} from "@pipou/shared";

interface Props {
  gs: GameState;
  selectedCard: number | null;
  selectedZone: number | null;
  payIndices: number[];
  /** null : pas de timer (sandbox sans timer). */
  timeLeft: number | null;
  onSetSelectedCard: React.Dispatch<React.SetStateAction<number | null>>;
  onSetSelectedZone: React.Dispatch<React.SetStateAction<number | null>>;
  onSetPayIndices: React.Dispatch<React.SetStateAction<number[]>>;
  onAttackMonster: (instanceId: string) => void;
  onDirectAttack: () => void;
  onSummon: (paymentIndices?: number[], zoneIndex?: number) => void;
  /** Invoque Noyau Zeta sur la zone adverse zoneIndex */
  onSummonZeta: (zoneIndex: number, paymentIndices?: number[]) => void;
  onSummonReleve: (zoneIndex: number, releveInstanceIds: string[]) => void;
  /** Fait évoluer la carte sélectionnée sur le monstre allié visé */
  onEvolve: (targetInstanceId: string, paymentIndices?: number[]) => void;
  onPlaySupport: (
    handIndex: number,
    zoneIndex?: number,
    targetInstanceId?: string,
    replaceInstanceId?: string,
  ) => void;
  onChangeMode: (instanceId: string, mode: CombatMode) => void;
  onRecycleSupport: (handIndex: number) => void;
  onTransform: (handIndex: number) => void;
  onDiscardCard: (handIndex: number) => void;
  onEndPhase: () => void;
  /** Absent : pas de bouton d'abandon. */
  onSurrender?: () => void;
  /** Tutoriel : ce que la bulle de la leçon désigne (rien sans cette prop). */
  coach?: TutorialHint;
  /** Défi du jour : monstre adverse à détruire, entouré en rouge. */
  highlightInstanceId?: string;
}

export default function FightBoard({
  gs: gsProp,
  selectedCard,
  selectedZone,
  payIndices,
  timeLeft,
  onSetSelectedCard,
  onSetSelectedZone,
  onSetPayIndices,
  onAttackMonster,
  onDirectAttack,
  onSummon,
  onSummonZeta,
  onSummonReleve,
  onEvolve,
  onPlaySupport,
  onChangeMode,
  onRecycleSupport,
  onTransform,
  onDiscardCard,
  onEndPhase,
  onSurrender,
  coach,
  highlightInstanceId,
}: Props) {
  const { t, i18n } = useTranslation();
  // Choix de cartes en attente : le plateau se consulte (i) mais ne joue plus
  const choicePending = gsProp.pendingChoice != null;
  const gs = choicePending ? { ...gsProp, isMyTurn: false } : gsProp;
  const phase = gs.phase;

  const { reduced } = useAnimationPrefs();
  const fx = useMemo(
    // `?? []` : état envoyé par un backend pas encore redéployé
    () => boardFxFromEvents(gs.events ?? [], gs.me.userId),
    [gs.events, gs.me.userId],
  );
  useFightSfx(gs);
  const coachIds = useMemo(
    () => new Set(coach?.cards ?? []),
    [coach?.cards],
  );
  const coachZones = (side: "me" | "opponent", kind: "monster" | "support") =>
    new Set(
      (coach?.zones ?? [])
        .filter((z) => z.side === side && z.kind === kind)
        .map((z) => z.index),
    );
  const myTerrain = pickActiveTerrain(gs.me.supportZones);
  const oppTerrain = pickActiveTerrain(gs.opponent.supportZones);

  const [replacing, setReplacing] = useState<{
    handIndex: number;
    targetInstanceId?: string;
    zoneIndex?: number;
    candidates: CardInstance[];
    kind: "equipment" | "terrain";
  } | null>(null);

  // ── Invocation légendaire / secrète : flash + secousse ───────────────────
  const [flash, setFlash] = useState<{ key: number; color: string } | null>(
    null,
  );
  const [shaking, setShaking] = useState(false);
  useEffect(() => {
    const top = fx.topSummon;
    if (reduced || !top || top.tier < 3) return;
    // Déclenchement d'un effet visuel ponctuel en réaction à de nouveaux événements
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFlash((f) => ({
      key: (f?.key ?? 0) + 1,
      color: RARITY_COLOR[top.rarity],
    }));
    setShaking(true);
  }, [fx, reduced]);

  const [showSummonModal, setShowSummonModal] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [graveyardSide, setGraveyardSide] = useState<"me" | "opponent" | null>(
    null,
  );
  // Relève sur une zone occupée : l'allié de cette zone est sacrifié d'office
  const [releveLockedId, setReleveLockedId] = useState<string | null>(null);
  // Action de carte en attente de confirmation, liée au tour, à la phase et à
  // la carte sélectionnée : si l'un change, la confirmation disparaît.
  const [pending, setPending] = useState<{
    action: PendingAction;
    phase: Phase;
    turn: number;
    card: number | null;
  } | null>(null);
  const activePending =
    pending !== null &&
    gs.isMyTurn &&
    pending.phase === phase &&
    pending.turn === gs.turnNumber &&
    pending.card === selectedCard
      ? pending.action
      : null;
  // Confirmation périmée (autre tour, phase ou carte) : on l'oublie pour de bon
  if (pending !== null && activePending === null) setPending(null);
  // Message d'énergie manquante, affiché 2 s au-dessus du dock
  const [shortage, setShortage] = useState<{
    count: number;
    id: number;
  } | null>(null);
  useEffect(() => {
    if (shortage === null) return;
    const id = setTimeout(() => setShortage(null), 2000);
    return () => clearTimeout(id);
  }, [shortage]);

  // ── Support ciblé sur monstre (CardPickModal interne) ────────────────────
  const [targetSupportHandIdx, setTargetSupportHandIdx] = useState<
    number | null
  >(null);
  const [targetSupportChoice, setTargetSupportChoice] =
    useState<PendingChoice | null>(null);

  // ── Attack animation ──────────────────────────────────────────────────────
  const [attackingZoneIdx, setAttackingZoneIdx] = useState<number | null>(null);
  const attackTimerRef = useRef<NodeJS.Timeout | null>(null);

  // ── Damage detection ──────────────────────────────────────────────────────
  const prevOppZonesRef = useRef<(MonsterOnBoard | null)[]>(
    gs.opponent.monsterZones,
  );
  const prevMyZonesRef = useRef<(MonsterOnBoard | null)[]>(gs.me.monsterZones);
  const [damagedOppZones, setDamagedOppZones] = useState<Set<number>>(
    new Set(),
  );
  const [damagedMyZones, setDamagedMyZones] = useState<Set<number>>(new Set());

  useEffect(() => {
    const prevOpp = prevOppZonesRef.current;
    const prevMy = prevMyZonesRef.current;
    const newOppDamaged = new Set<number>();
    const newMyDamaged = new Set<number>();

    gs.opponent.monsterZones.forEach((zone, idx) => {
      const prev = prevOpp[idx];
      if (prev && zone && prev.currentHp > zone.currentHp)
        newOppDamaged.add(idx);
    });
    gs.me.monsterZones.forEach((zone, idx) => {
      const prev = prevMy[idx];
      if (prev && zone && prev.currentHp > zone.currentHp)
        newMyDamaged.add(idx);
    });

    if (newOppDamaged.size > 0) {
      setDamagedOppZones(newOppDamaged);
      setTimeout(() => setDamagedOppZones(new Set()), 700);
    }
    if (newMyDamaged.size > 0) {
      setDamagedMyZones(newMyDamaged);
      setTimeout(() => setDamagedMyZones(new Set()), 700);
    }

    prevOppZonesRef.current = gs.opponent.monsterZones;
    prevMyZonesRef.current = gs.me.monsterZones;
  }, [gs.opponent.monsterZones, gs.me.monsterZones]);

  // ── Hand mapping ──────────────────────────────────────────────────────────

  const mappedHand: HandCard[] = gs.me.hand.map(toHandCard);

  const selectedHandCard =
    selectedCard !== null ? mappedHand[selectedCard] : null;

  const isZoneSupport =
    selectedHandCard?.type === "support" &&
    (selectedHandCard.supportType === SupportType.PERSISTENT ||
      selectedHandCard.supportType === SupportType.CHARGE);

  const isEquipment =
    selectedHandCard?.type === "support" &&
    selectedHandCard.supportType === "EQUIPMENT";

  // Carte invocable sur le terrain adverse (passif SUMMONABLE_ON_ENEMY_SIDE)
  const isZeta =
    selectedHandCard?.type === "monster" &&
    selectedCard !== null &&
    canSummonOnEnemySide(gs.me.hand[selectedCard]?.baseCard.effects);

  // Un seul Zeta implanté par poseur chez l'adversaire
  const myId = gs.me.userId;
  const canImplant = canImplantOn(gs.opponent.monsterZones, myId);

  // Zeta adverse implanté sur mon terrain : inutilisable par moi, désinfectable
  const implantedIds = new Set(
    gs.me.monsterZones
      .filter((m): m is MonsterOnBoard => !!m && isImplanted(m, myId))
      .map((m) => m.instanceId),
  );
  // Mon Zeta implanté chez l'adversaire : équipable, jamais attaquable par moi
  const plantedByMeIds = new Set(
    gs.opponent.monsterZones
      .filter((m): m is MonsterOnBoard => !!m && isPlantedBy(m, myId))
      .map((m) => m.instanceId),
  );
  const isMyBattle = gs.isMyTurn && phase === "battle";
  const isMyMain = gs.isMyTurn && phase === "main";
  // Phase principale ou de contrôle : supports, évolution, Relève, Origines
  const isMyBoard = gs.isMyTurn && isBoardPhase(phase);
  const attackerSelected = isMyBattle && selectedZone !== null;
  const disinfectableIds = new Set<string>();
  const lockedZetas = new Map<string, string>();
  if (attackerSelected) {
    for (const m of gs.me.monsterZones) {
      if (!m || !implantedIds.has(m.instanceId)) continue;
      if (m.disinfectImmune)
        lockedZetas.set(m.instanceId, t("fight.zetaProtected"));
      else disinfectableIds.add(m.instanceId);
    }
  }
  // Charges posées dont l'effet n'aurait aucune cible en l'état du terrain
  const unmetCharges = (
    supports: (CardInstance | null)[],
    monsters: typeof gs.me.monsterZones,
    ownerId: number,
  ) => {
    const out = new Map<string, string>();
    for (const s of supports)
      if (s && unmetChargeRequirements(s.baseCard, monsters, ownerId).length)
        out.set(s.instanceId, t("fight.chargeUnmet"));
    return out;
  };
  const myUnmetCharges = unmetCharges(
    gs.me.supportZones,
    gs.me.monsterZones,
    gs.me.userId,
  );
  const oppUnmetCharges = unmetCharges(
    gs.opponent.supportZones,
    gs.opponent.monsterZones,
    gs.opponent.userId,
  );
  const equipCard = isEquipment
    ? gs.me.hand[selectedCard!]?.baseCard
    : undefined;
  // Cibles d'un équipement : mes monstres (hors Zeta implanté) ou mon Zeta implanté
  const equippableIds = new Set(
    isEquipment && isMyBoard && equipCard
      ? gs.me.monsterZones
          .filter(
            (m): m is MonsterOnBoard =>
              !!m &&
              !implantedIds.has(m.instanceId) &&
              equipIntent(m, equipCard!).kind !== "blocked",
          )
          .map((m) => m.instanceId)
      : [],
  );

  // Monstres alliés sur lesquels la carte sélectionnée peut évoluer maintenant
  const selectedInstance =
    selectedCard !== null ? gs.me.hand[selectedCard] : undefined;
  // Jeune / Adulte Drakon : jamais posé sur une zone vide, seulement par évolution
  // Relève possible pour la carte sélectionnée (alliés Pipou en nombre suffisant)
  const releve =
    selectedInstance && canSummonFromHand(selectedInstance.baseCard)
      ? releveOptions(selectedInstance.baseCard, gs.me.monsterZones, myId)
      : null;
  // Cartes de la main dont la Relève est jouable maintenant (signalées dans la main)
  const releveReadyIds = new Set(
    isMyBoard
      ? gs.me.hand
          .filter((c) => releveOptions(c.baseCard, gs.me.monsterZones, myId))
          .map((c) => c.instanceId)
      : [],
  );
  const evolvesOnly =
    !!selectedInstance && !canSummonFromHand(selectedInstance.baseCard);
  const evolvableTargets: MonsterOnBoard[] =
    isMyBoard && selectedInstance
      ? gs.me.monsterZones.filter(
          (m): m is MonsterOnBoard =>
            !!m &&
            canEvolveOnto(selectedInstance.baseCard, m) &&
            canEvolveNow(m),
        )
      : [];
  // Drakon des Origines sélectionné, invocable car le cimetière réunit tous les éléments
  const originsReady =
    !!selectedInstance &&
    requiresAllElements(selectedInstance.baseCard.effects) &&
    graveyardHasAllElements(gs.me.graveyard.map((c) => c.baseCard));
  // Carte à condition de cimetière (Maître Magouille) : grisée tant qu'elle manque
  const graveyardBlocked =
    !!selectedInstance &&
    !meetsGraveyardCount(
      selectedInstance.baseCard.effects,
      gs.me.graveyard.map((c) => c.baseCard),
    );
  const summonBlocked = evolvesOnly || graveyardBlocked;
  // Magouille dont la condition de cimetière est remplie : invocation spéciale
  const graveyardReady =
    !!selectedInstance &&
    graveyardCountRequirement(selectedInstance.baseCard.effects) !== null &&
    !graveyardBlocked;
  // Phase de contrôle : seules l'évolution et les invocations spéciales
  // (Origines, Magouille) se paient en cartes
  const canPayWithHand =
    phase === "main" ||
    evolvableTargets.length > 0 ||
    originsReady ||
    graveyardReady;
  const evolvableIds = new Set(evolvableTargets.map((m) => m.instanceId));
  const supportIntent =
    isZoneSupport && selectedCard !== null
      ? zoneIntent(gs.me.supportZones, gs.me.hand[selectedCard]!.baseCard)
      : null;
  // Monstres qui ne peuvent pas recevoir l'équipement sélectionné : grisés
  const blockedEquipIds = new Set<string>();
  if (isEquipment && isMyBoard && equipCard) {
    for (const m of [...gs.me.monsterZones, ...gs.opponent.monsterZones]) {
      if (
        m &&
        !implantedIds.has(m.instanceId) &&
        (gs.me.monsterZones.includes(m) || plantedByMeIds.has(m.instanceId)) &&
        equipIntent(m, equipCard).kind === "blocked"
      )
        blockedEquipIds.add(m.instanceId);
    }
  }
  const myHighlightIds = new Set([...evolvableIds, ...equippableIds]);

  /** Monstres qu'un Éphémère peut viser dans ce camp (immunisés exclus). */
  const targetableZones = (
    side: "ally" | "enemy",
    effects: CardEffect[] | null | undefined,
  ): MonsterOnBoard[] =>
    (side === "ally" ? gs.me.monsterZones : gs.opponent.monsterZones).filter(
      (z): z is MonsterOnBoard =>
        z !== null && isTargetableByEphemeral(z, side, effects),
    );

  /** Ouvre le CardPickModal pour choisir la cible d'un support éphémère */
  const openTargetPick = (
    handIdx: number,
    cardName: string,
    targetSide: "ally" | "enemy",
    effects: CardEffect[] | null | undefined,
  ) => {
    const candidates: ClientChoiceCandidate[] = targetableZones(
      targetSide,
      effects,
    ).map((z) => ({
      instanceId: z.instanceId,
      baseCard: {
        id: z.card.baseCard.id,
        name: z.card.baseCard.name,
        type: z.card.baseCard.type,
        atk: z.card.baseCard.atk,
        hp: z.card.baseCard.hp,
        rarity: z.card.baseCard.rarity,
        supportType: z.card.baseCard.supportType,
        cost: z.card.baseCard.cost,
        image: z.card.baseCard.image,
        description: z.card.baseCard.description,
        element: z.card.baseCard.element,
        stage: z.card.baseCard.stage,
      },
      source: "board" as const,
    }));

    // Aucune cible : la barre d'action désactive déjà le bouton
    if (candidates.length === 0) return;

    setTargetSupportHandIdx(handIdx);
    setTargetSupportChoice({
      candidates,
      count: 1,
      prompt:
        targetSide === "ally"
          ? t("fight.targetAlly", { name: cardName })
          : t("fight.targetEnemy", { name: cardName }),
      resolution: "pick_to_hand",
    });
  };

  // ── Event handlers ────────────────────────────────────────────────────────

  const openPending = (action: PendingAction) =>
    setPending({ action, phase, turn: gs.turnNumber, card: selectedCard });

  /** Coût de la carte : 0 si l'invocation est gratuite. */
  const summonCost = (card: HandCard): number =>
    gs.me.freeSummonInstanceIds.includes(card.instanceId)
      ? 0
      : (card.cost ?? 0);

  /**
   * Ouvre la confirmation d'une action payante, sauf s'il manque de l'énergie :
   * le joueur en est alors informé et rien n'est envoyé.
   */
  const requestPayment = (
    cost: number,
    action: Extract<PendingAction, { payIndices: number[] }>,
  ) => {
    const { missing } = paymentBalance(
      cost,
      gs.me.recycleEnergy,
      payIndices.length,
    );
    if (missing > 0) {
      // `id` change à chaque appui : le délai de 2 s repart de zéro
      setShortage((prev) => ({ count: missing, id: (prev?.id ?? 0) + 1 }));
      return;
    }
    openPending(action);
  };

  const handleCardClick = (idx: number) => {
    if (!gs.isMyTurn) return;

    if (!isBoardPhase(phase)) return;
    if (selectedCard === idx) {
      onSetSelectedCard(null);
      onSetPayIndices([]);
      return;
    }
    if (selectedCard === null) {
      onSetSelectedCard(idx);
      return;
    }
    // Phase de contrôle : une carte sans coût à payer cède la sélection
    if (!canPayWithHand) {
      onSetSelectedCard(idx);
      onSetPayIndices([]);
      return;
    }
    onSetPayIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx],
    );
  };

  /** Équipe `occupant` : joue direct, ou demande quel équipement remplacer. */
  const requestEquip = (occupant: MonsterOnBoard) => {
    if (selectedCard === null || !equipCard) return;
    const intent = equipIntent(occupant, equipCard);
    if (intent.kind === "blocked") return;
    if (intent.kind === "confirm") {
      setReplacing({
        handIndex: selectedCard,
        targetInstanceId: occupant.instanceId,
        candidates: occupant.equipments.filter((e) =>
          intent.replaceable.includes(e.instanceId),
        ),
        kind: "equipment",
      });
      return;
    }
    openPending({
      kind: "playSupport",
      handIndex: selectedCard,
      targetInstanceId: occupant.instanceId,
    });
  };

  // Clic sur zone monstre ALLIÉE
  const handleZoneClick = (idx: number) => {
    if (isBoardPhase(phase)) {
      if (selectedCard !== null) {
        if (isZoneSupport || isZeta) return; // ces cartes ne vont pas en zone alliée monstre
        const occupant = gs.me.monsterZones[idx];
        if (occupant && implantedIds.has(occupant.instanceId)) return; // Zeta adverse : intouchable
        if (
          occupant &&
          evolvableIds.has(occupant.instanceId) &&
          selectedInstance
        ) {
          requestPayment(evolutionCost(selectedInstance.baseCard, occupant), {
            kind: "evolve",
            handIndex: selectedCard,
            targetInstanceId: occupant.instanceId,
            payIndices,
          });
          return;
        }
        // Relève : la zone d'un allié Pipou accueille le monstre à sa place
        if (
          occupant &&
          releve?.allies.some((a) => a.instanceId === occupant.instanceId)
        ) {
          onSetSelectedZone(idx);
          setReleveLockedId(occupant.instanceId);
          setShowSummonModal(true);
          return;
        }
        if (summonBlocked) return;
        const card = mappedHand[selectedCard];

        if (card?.type === "monster") {
          if (occupant) return; // on n'invoque que sur une zone libre
          // Phase de contrôle : invocation spéciale seulement (Origines, Magouille)
          if (
            phase === "end" &&
            !(selectedInstance && isSpecialSummon(selectedInstance.baseCard))
          )
            return;
          requestPayment(summonCost(card), {
            kind: "summon",
            handIndex: selectedCard,
            zoneIndex: idx,
            payIndices,
          });
        } else if (
          card?.type === "support" &&
          card.supportType === "EQUIPMENT"
        ) {
          // EQUIPMENT : équiper directement le monstre sur cette zone
          if (!occupant) return; // zone vide, pas de cible
          requestEquip(occupant);
        } else {
          onSetSelectedZone(idx);
        }
      } else if (
        phase === "main" &&
        gs.me.monsterZones[idx] &&
        !implantedIds.has(gs.me.monsterZones[idx].instanceId)
      ) {
        onSetSelectedZone(idx);
      }
    } else if (phase === "battle") {
      const m = gs.me.monsterZones[idx];
      if (!m) return;
      if (implantedIds.has(m.instanceId)) {
        // Désinfecter : l'attaquant choisi frappe le Zeta posé chez moi
        if (selectedZone !== null && disinfectableIds.has(m.instanceId))
          handleAttackMonster(m.instanceId);
        return;
      }
      if (m.mode === "attack" && !m.hasAttackedThisTurn) onSetSelectedZone(idx);
    }
  };

  // Clic sur zone monstre ADVERSE
  const handleOpponentZoneClick = (idx: number) => {
    if (!isMyBoard) return;

    // Équipement sur mon Zeta implanté chez l'adversaire
    const occupant = gs.opponent.monsterZones[idx];
    if (isEquipment && selectedCard !== null) {
      if (!occupant || !plantedByMeIds.has(occupant.instanceId)) return;
      requestEquip(occupant);
      return;
    }

    // Zeta : placement sur zone adverse vide (un seul implanté à la fois)
    if (
      phase === "main" &&
      isZeta &&
      canImplant &&
      selectedCard !== null &&
      !gs.opponent.monsterZones[idx]
    ) {
      requestPayment(summonCost(mappedHand[selectedCard]), {
        kind: "summonZeta",
        handIndex: selectedCard,
        oppZoneIndex: idx,
        payIndices,
      });
    }
  };

  const handleSupportZoneClick = (idx: number) => {
    if (!isMyBoard || selectedCard === null) return;
    if (!isZoneSupport) return;
    const intent = zoneIntent(
      gs.me.supportZones,
      gs.me.hand[selectedCard]!.baseCard,
    );
    if (intent.kind === "blocked") return;
    if (intent.kind === "confirm_terrain") {
      setReplacing({
        handIndex: selectedCard,
        zoneIndex: intent.zoneIndex,
        candidates: [gs.me.supportZones[intent.zoneIndex]!],
        kind: "terrain",
      });
      return;
    }
    if (gs.me.supportZones[idx]) return;

    openPending({
      kind: "playSupport",
      handIndex: selectedCard,
      zoneIndex: idx,
    });
  };

  /** Envoie l'action confirmée puis vide la sélection. */
  const confirmPending = (a: PendingAction) => {
    setPending(null);
    switch (a.kind) {
      case "summon":
        onSummon(a.payIndices, a.zoneIndex);
        break;
      case "summonZeta":
        onSummonZeta(a.oppZoneIndex, a.payIndices);
        break;
      case "evolve":
        onEvolve(a.targetInstanceId, a.payIndices);
        break;
      case "playSupport":
        onPlaySupport(a.handIndex, a.zoneIndex, a.targetInstanceId);
        break;
      case "transform":
        onTransform(a.handIndex);
        break;
      case "recycle":
        onRecycleSupport(a.handIndex);
        break;
      case "discard":
        onDiscardCard(a.handIndex);
        break;
    }
    onSetSelectedCard(null);
    onSetSelectedZone(null);
    onSetPayIndices([]);
  };

  /** Fenêtre de la Relève : seul chemin qui garde la modale de coût. */
  const handleModalConfirm = () => {
    setShowSummonModal(false);
    onSummon();
  };

  const handleModalClose = () => {
    setReleveLockedId(null);
    setShowSummonModal(false);
    onSetSelectedZone(null);
    onSetPayIndices([]);
  };

  const handleTogglePay = (idx: number) => {
    onSetPayIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx],
    );
  };

  /** Recycler (phase principale) ou défausser (phase de contrôle) la carte sélectionnée. */
  const handleBarRecycle = () => {
    if (selectedCard === null) return;
    openPending({
      kind: phase === "end" ? "discard" : "recycle",
      handIndex: selectedCard,
    });
  };

  /** Action de l'emplacement principal : transformer, jouer un Éphémère ou attaquer. */
  const handleBarMain = () => {
    if (phase === "battle") {
      handleDirectAttack();
      return;
    }
    if (selectedCard === null || !selectedHandCard) return;
    if (selectedHandCard.type === "monster") {
      openPending({ kind: "transform", handIndex: selectedCard });
      return;
    }
    // Éphémère ciblé : le choix de la cible tient lieu de confirmation
    const instance = gs.me.hand[selectedCard];
    const side = ephemeralTargetSide(instance?.baseCard.effects);
    if (instance && side) {
      openTargetPick(
        selectedCard,
        instance.baseCard.name,
        side,
        instance.baseCard.effects,
      );
      return;
    }
    openPending({ kind: "playSupport", handIndex: selectedCard });
  };

  /** Change de phase : un `end_phase` par étape, sans jamais revenir en arrière. */
  const handlePickPhase = (option: PhaseOption) => {
    if (option.disabledReason) return;
    for (let i = 0; i < option.steps; i++) onEndPhase();
  };

  const triggerAttackAnim = (zoneIdx: number) => {
    if (attackTimerRef.current) clearTimeout(attackTimerRef.current);
    setAttackingZoneIdx(zoneIdx);
    attackTimerRef.current = setTimeout(() => setAttackingZoneIdx(null), 700);
  };

  const handleAttackMonster = (targetInstanceId: string) => {
    if (selectedZone !== null) triggerAttackAnim(selectedZone);
    onAttackMonster(targetInstanceId);
  };

  // Mon propre Zeta, implanté chez l'adversaire, n'est pas une cible
  const handleAttackOpponent = (targetInstanceId: string) => {
    if (plantedByMeIds.has(targetInstanceId)) return;
    handleAttackMonster(targetInstanceId);
  };

  const handleDirectAttack = () => {
    if (selectedZone !== null) triggerAttackAnim(selectedZone);
    onDirectAttack();
  };

  // Éphémère ciblé sans cible possible : bouton « Jouer » désactivé
  const selectedTargetSide =
    selectedCard !== null
      ? ephemeralTargetSide(gs.me.hand[selectedCard]?.baseCard.effects)
      : null;
  /** Cartes support de la main qu'aucune cible ni case ne peut accueillir. */
  const unplayableReasons = new Map<string, string>();
  if (isMyBoard) {
    const equipTargets = [
      ...gs.me.monsterZones.filter(
        (m): m is MonsterOnBoard => !!m && !implantedIds.has(m.instanceId),
      ),
      ...gs.opponent.monsterZones.filter(
        (m): m is MonsterOnBoard => !!m && plantedByMeIds.has(m.instanceId),
      ),
    ];
    for (const c of gs.me.hand) {
      const base = c.baseCard;
      if (base.type === "monster") {
        if (summonOnlyByEffect(base.effects))
          unplayableReasons.set(
            c.instanceId,
            t("fight.unplayable.onlyByEffect"),
          );
        else if (
          !meetsGraveyardCount(
            base.effects,
            gs.me.graveyard.map((g) => g.baseCard),
          )
        )
          unplayableReasons.set(
            c.instanceId,
            t("fight.unplayable.graveyardCount", {
              count: graveyardCountRequirement(base.effects)?.value ?? 0,
            }),
          );
        continue;
      }
      if (base.type !== "support") continue;
      if (base.supportType === "EQUIPMENT") {
        if (equipTargets.every((m) => equipIntent(m, base).kind === "blocked"))
          unplayableReasons.set(
            c.instanceId,
            t("fight.unplayable.noEquipTarget"),
          );
      } else if (
        base.supportType === SupportType.PERSISTENT ||
        base.supportType === SupportType.CHARGE
      ) {
        const z = zoneIntent(gs.me.supportZones, base);
        // Se pose seulement avec une carte précise sur le terrain (Alerte générale)
        const required = unmetChargeRequirements(
          base,
          gs.me.monsterZones,
          gs.me.userId,
        ).find((r) => r.kind === "card");
        if (required)
          unplayableReasons.set(
            c.instanceId,
            t("fight.unplayable.needsCard", {
              name: required.filter?.name ?? "",
            }),
          );
        else if (z.kind === "blocked")
          unplayableReasons.set(
            c.instanceId,
            t(
              z.reason === "full"
                ? "fight.unplayable.supportZonesFull"
                : "fight.unplayable.alreadyInPlay",
            ),
          );
      }
    }
  }
  const supportBlockedReason = selectedInstance
    ? unplayableReasons.get(selectedInstance.instanceId)
    : undefined;
  const playBlockedReason =
    supportBlockedReason ??
    (selectedTargetSide !== null &&
    targetableZones(
      selectedTargetSide,
      gs.me.hand[selectedCard ?? 0]?.baseCard.effects,
    ).length === 0
      ? t("fight.noTarget")
      : undefined);

  // Indication de la carte sélectionnée, montrée au centre de l'écran
  const hintSlot = mainSlot({
    phase,
    isMyTurn: gs.isMyTurn,
    card: selectedHandCard,
    attackerSelected,
    transformUsed: gs.me.transformUsedThisTurn,
    canEvolve: evolvableTargets.length > 0,
    playBlockedReason,
  });
  const hintText =
    gs.isMyTurn && selectedHandCard !== null
      ? supportBlockedReason
        ? supportBlockedReason
        : hintSlot.hintKey === "fight.bar.equipHint" &&
            selectedHandCard.equipmentSlot
          ? t("fight.bar.equipHintSlot", {
              slot: t(
                `glossary.equipmentSlot.${selectedHandCard.equipmentSlot}`,
              ),
            })
          : hintSlot.hintKey
            ? t(hintSlot.hintKey)
            : (playBlockedReason ?? "")
      : "";

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div
      className={[
        "fb-wrap",
        reduced ? "fb--reduced-motion" : "",
        shaking ? "fb-wrap--shake" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget && e.animationName === "fb-shake")
          setShaking(false);
      }}
    >
      <FightFxLayer flash={flash} />
      <FightHUD
        me={gs.me}
        opponent={gs.opponent}
        phase={phase}
        turnNumber={gs.turnNumber}
        isMyTurn={gsProp.isMyTurn}
        timeLeft={timeLeft}
        handSize={gs.me.hand.length}
        onPickPhase={handlePickPhase}
        onOpenLog={() => setLogOpen(true)}
        onOpenGraveyard={setGraveyardSide}
        onSurrender={onSurrender}
        coach={coach}
      />
      <EnergyCounter value={gs.me.recycleEnergy} />
      <TurnBanner isMyTurn={gsProp.isMyTurn} turnNumber={gs.turnNumber} />
      <SelectionHint text={hintText} resetKey={selectedCard} />

      <div className="fb-side-row fb-side-row--opp">
        <span className="fb-side-tag" aria-hidden>
          {t("fight.zone.oppSide")}
        </span>
        <TerrainBackground
          terrain={oppTerrain}
          side="opponent"
          waveFromZone={terrainWaveZone(
            oppTerrain,
            gs.opponent.supportZones,
            fx.opponent.supports,
          )}
          reduced={reduced}
        />
        <div className="fb-zones-col">
          <ZoneRow
            label={t("fight.zone.oppSupports")}
            zones={gs.opponent.supportZones}
            fx={fx.opponent.supports}
            isSupport
            dim
            warnInstances={oppUnmetCharges}
            coachInstanceIds={coachIds}
          />
          <ZoneRow
            label={t("fight.zone.oppMonsters")}
            zones={gs.opponent.monsterZones}
            fx={fx.opponent.monsters}
            isOpponent
            targetInstanceId={highlightInstanceId}
            damagedZones={damagedOppZones}
            highlightOpponentEmpty={isMyMain && isZeta && canImplant}
            coachInstanceIds={coachIds}
            coachEmptyZones={coachZones("opponent", "monster")}
            dimInstanceIds={blockedEquipIds}
            highlightInstanceIds={
              isEquipment && isMyBoard ? plantedByMeIds : undefined
            }
            onZoneClick={
              (isMyMain && isZeta) || (isMyBoard && isEquipment)
                ? handleOpponentZoneClick
                : undefined
            }
            onMonsterClick={attackerSelected ? handleAttackOpponent : undefined}
          />
        </div>
      </div>

      {isZeta && isMyMain && (
        <div className="fb-zeta-hint">
          <IconVirus size={14} />{" "}
          {canImplant
            ? t("fight.zetaImplantHint", { name: selectedHandCard?.name })
            : t("fight.zetaAlreadyImplanted")}
        </div>
      )}

      {attackerSelected && disinfectableIds.size > 0 && (
        <div className="fb-zeta-hint">
          <IconVirus size={14} /> {t("fight.zetaDisinfectHint")}
        </div>
      )}

      <div className="fb-side-row fb-side-row--me">
        <span className="fb-side-tag" aria-hidden>
          {t("fight.zone.mySide")}
        </span>
        <TerrainBackground
          terrain={myTerrain}
          side="me"
          waveFromZone={terrainWaveZone(
            myTerrain,
            gs.me.supportZones,
            fx.me.supports,
          )}
          reduced={reduced}
        />
        <div className="fb-zones-col">
          <ZoneRow
            label={t("fight.zone.myMonsters")}
            zones={gs.me.monsterZones}
            fx={fx.me.monsters}
            onZoneClick={gs.isMyTurn && !isZeta ? handleZoneClick : undefined}
            onModeChange={
              phase === "main" && gs.isMyTurn ? onChangeMode : undefined
            }
            selectedZone={selectedZone}
            attackingZone={attackingZoneIdx}
            damagedZones={damagedMyZones}
            highlightEmpty={
              gs.isMyTurn &&
              (phase === "main" ||
                (phase === "end" && (originsReady || graveyardReady))) &&
              selectedHandCard?.type === "monster" &&
              !isZeta &&
              !summonBlocked
            }
            highlightInstanceIds={myHighlightIds}
            dimInstanceIds={blockedEquipIds}
            attackTargetIds={disinfectableIds}
            lockedInstances={lockedZetas}
            noModeChangeIds={implantedIds}
            coachInstanceIds={coachIds}
            coachEmptyZones={coachZones("me", "monster")}
          />

          <ZoneRow
            label={t("fight.zone.mySupports")}
            zones={gs.me.supportZones}
            fx={fx.me.supports}
            isSupport
            warnInstances={myUnmetCharges}
            coachInstanceIds={coachIds}
            coachEmptyZones={coachZones("me", "support")}
            recycleEnergy={gs.me.recycleEnergy}
            onZoneClick={
              isMyBoard && isZoneSupport
                ? handleSupportZoneClick
                : undefined
            }
            highlightEmpty={
              gs.isMyTurn &&
              isBoardPhase(phase) &&
              isZoneSupport &&
              supportIntent?.kind !== "blocked"
            }
            highlightAllEmpty={supportIntent?.kind === "confirm_terrain"}
            dim={
              gs.isMyTurn &&
              isBoardPhase(phase) &&
              selectedHandCard?.type === "support" &&
              !isZoneSupport
            }
          />
        </div>
      </div>

      <FightHand
        hand={mappedHand}
        phase={phase}
        isMyTurn={gs.isMyTurn}
        inspectOnly={choicePending}
        selectedCard={selectedCard}
        payIndices={payIndices}
        freeSummonInstanceIds={gs.me.freeSummonInstanceIds}
        releveInstanceIds={releveReadyIds}
        unplayableReasons={unplayableReasons}
        canPayWithHand={canPayWithHand}
        onCardClick={handleCardClick}
        coach={coach}
      />

      <FightActionBar
        phase={phase}
        isMyTurn={gs.isMyTurn}
        selectedCard={selectedHandCard}
        attackerSelected={attackerSelected}
        transformUsed={gs.me.transformUsedThisTurn}
        playBlockedReason={playBlockedReason}
        hint={hintText}
        choicePending={choicePending}
        handEmpty={mappedHand.length === 0}
        onRecycle={handleBarRecycle}
        onMain={handleBarMain}
        coach={coach}
      />

      {showSummonModal &&
        selectedHandCard !== null &&
        selectedCard !== null && (
          <SummonCostModal
            card={selectedHandCard}
            hand={mappedHand}
            selectedCardIdx={selectedCard}
            recycleEnergy={gs.me.recycleEnergy}
            payIndices={payIndices}
            onTogglePay={handleTogglePay}
            onConfirm={handleModalConfirm}
            onClose={handleModalClose}
            releve={
              releve && !isZeta
                ? {
                    needed: releve.needed,
                    allies: releve.allies.map((m) => ({
                      instanceId: m.instanceId,
                      name: m.card.baseCard.name,
                      atk: m.card.baseCard.atk ?? 0,
                      hp: m.currentHp,
                    })),
                    lockedId: releveLockedId ?? undefined,
                    onConfirm: (ids) => {
                      setShowSummonModal(false);
                      setReleveLockedId(null);
                      if (selectedZone !== null)
                        onSummonReleve(selectedZone, ids);
                    },
                  }
                : undefined
            }
          />
        )}

      {replacing !== null && (
        <ReplaceSupportDialog
          card={gs.me.hand[replacing.handIndex]?.baseCard.name ?? ""}
          candidates={replacing.candidates}
          kind={replacing.kind}
          onConfirm={(id) => {
            const r = replacing;
            setReplacing(null);
            onPlaySupport(r.handIndex, r.zoneIndex, r.targetInstanceId, id);
            onSetSelectedCard(null);
            onSetSelectedZone(null);
            onSetPayIndices([]);
          }}
          onCancel={() => setReplacing(null)}
        />
      )}

      {shortage !== null && (
        <div className="fb-notice" role="status">
          {t("fight.confirm.missing", { count: shortage.count })}
        </div>
      )}

      {activePending !== null && (
        <ConfirmActionSheet
          text={confirmText(activePending, {
            handNames: gs.me.hand.map((c) => c.baseCard.name),
            targetName:
              activePending.kind === "evolve"
                ? gs.me.monsterZones.find(
                    (m) => m?.instanceId === activePending.targetInstanceId,
                  )?.card.baseCard.name
                : undefined,
            cost:
              activePending.kind === "evolve" && selectedInstance
                ? evolutionCost(
                    selectedInstance.baseCard,
                    gs.me.monsterZones.find(
                      (m) => m?.instanceId === activePending.targetInstanceId,
                    ) as MonsterOnBoard,
                  )
                : selectedHandCard
                  ? summonCost(selectedHandCard)
                  : 0,
            reserve: gs.me.recycleEnergy,
            locale: i18n.language,
          })}
          onConfirm={() => confirmPending(activePending)}
          onCancel={() => setPending(null)}
        />
      )}

      {/* Modal de choix de cible pour support éphémère ciblé ──────────── */}
      {targetSupportChoice !== null && targetSupportHandIdx !== null && (
        <CardPickModal
          choice={targetSupportChoice}
          confirmLabel={t("fight.target")}
          onConfirm={(instanceIds) => {
            const [targetId] = instanceIds;
            onPlaySupport(targetSupportHandIdx, undefined, targetId);
            onSetSelectedCard(null);
            onSetSelectedZone(null);
            onSetPayIndices([]);
            setTargetSupportChoice(null);
            setTargetSupportHandIdx(null);
          }}
          onCancel={() => {
            setTargetSupportChoice(null);
            setTargetSupportHandIdx(null);
          }}
        />
      )}

      {logOpen && <FightLog log={gs.log} onClose={() => setLogOpen(false)} />}
      {graveyardSide && (
        <GraveyardPile
          graveyard={
            graveyardSide === "me" ? gs.me.graveyard : gs.opponent.graveyard
          }
          label={
            graveyardSide === "me" ? t("fight.zone.me") : gs.opponent.username
          }
          onClose={() => setGraveyardSide(null)}
        />
      )}
    </div>
  );
}
