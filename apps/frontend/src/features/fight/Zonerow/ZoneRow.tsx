import type React from "react";
import { useState } from "react";
import "./ZoneRow.css";
import { getRarityBorderColor, monsterFaceStats } from "./zoneRow.helpers";
import { useTranslation } from "react-i18next";
import { getMonsterStatusEntries } from "./zoneRow.effects";
import { useZoneAnimations } from "./useZoneAnimations";
import MonsterZoneContent from "./MonsterZoneContent";
import SupportZoneContent from "./SupportZoneContent";
import CardFace from "../../cards/CardFace";
import CardDrawer from "../CardDrawer";
import { isMonsterZone, type BoardZone } from "../fight.types";
import { SupportType, type CombatMode } from "@pipou/shared";
import { ChargeFrame } from "./ChargeFrame";
import { IconLock, IconVirus } from "../../../components/Icons";
import { useAnimationPrefs } from "../../../contexts/useAnimationPrefs";
import type { ZoneFxMap } from "../fightEvents";
import { overlayFx, statusFlags } from "../statusFx";

interface Props {
  label: string;
  zones: (BoardZone | null)[];
  isSupport?: boolean;
  isOpponent?: boolean;
  dim?: boolean;
  onZoneClick?: (idx: number) => void;
  onMonsterClick?: (instanceId: string) => void;
  onModeChange?: (instanceId: string, mode: CombatMode) => void;
  highlightEmpty?: boolean;
  highlightFilled?: boolean;
  /** Surligne uniquement les cartes en jeu dont l'instanceId est listé. */
  highlightInstanceIds?: ReadonlySet<string>;
  /** Cartes en jeu à griser (cible invalide). */
  dimInstanceIds?: ReadonlySet<string>;
  /** Surligne aussi les cases occupées (remplacement de Terrain). */
  highlightAllEmpty?: boolean;
  highlightOpponentEmpty?: boolean;
  /** Monstres ciblables par l'attaque en cours (ex. Zeta à désinfecter). */
  attackTargetIds?: ReadonlySet<string>;
  /** Monstres inertes : instanceId -> raison affichée (ex. Zeta protégé). */
  lockedInstances?: ReadonlyMap<string, string>;
  /** Monstres dont le mode de combat ne se change pas (Zeta implanté). */
  noModeChangeIds?: ReadonlySet<string>;
  /** Défi du jour : monstre cible de l'objectif, entouré en rouge. */
  targetInstanceId?: string;
  /** Cartes actives mais sans effet possible : instanceId -> avertissement. */
  warnInstances?: ReadonlyMap<string, string>;
  onSupportRecycle?: (idx: number) => void;
  selectedZone?: number | null;
  recycleEnergy?: number;
  attackingZone?: number | null;
  damagedZones?: Set<number>;
  /** Effets serveur de l'état courant, par index de zone. */
  fx?: ZoneFxMap;
  /** Tutoriel : cartes en jeu à mettre en avant (consigne de la leçon). */
  coachInstanceIds?: ReadonlySet<string>;
  /** Tutoriel : zones vides à mettre en avant. */
  coachEmptyZones?: ReadonlySet<number>;
}

export default function ZoneRow({
  label,
  zones,
  isSupport = false,
  isOpponent = false,
  dim = false,
  highlightEmpty = false,
  highlightFilled = false,
  highlightInstanceIds,
  dimInstanceIds,
  highlightAllEmpty = false,
  coachInstanceIds,
  coachEmptyZones,
  highlightOpponentEmpty = false,
  attackTargetIds,
  lockedInstances,
  noModeChangeIds,
  warnInstances,
  targetInstanceId,
  onZoneClick,
  onMonsterClick,
  onModeChange,
  selectedZone,
  recycleEnergy,
  attackingZone,
  damagedZones,
  fx,
}: Props) {
  const { t, i18n } = useTranslation();
  const { reduced } = useAnimationPrefs();
  const { summoningZones, flippingZones, dyingZones, statusBurstZones } =
    useZoneAnimations(zones, isSupport, fx, reduced);

  const [inspectId, setInspectId] = useState<string | null>(null);
  // Dernière carte touchée de cette rangée : elle reçoit le bouton « i »
  const [pickedId, setPickedId] = useState<string | null>(null);
  const inspected =
    inspectId !== null
      ? zones.find((z) => z?.instanceId === inspectId)
      : undefined;

  // Rangée de supports vide : réduite, les monstres prennent sa place
  const bare = isSupport && zones.every((z) => !z) && dyingZones.size === 0;

  return (
    <div
      className={`zr-wrap${isOpponent ? " zr-wrap--opponent" : ""}${isSupport ? " zr-wrap--support" : ""}${bare ? " zr-wrap--bare" : ""}`}
    >
      <div className="zr-label">
        {label}{" "}
        {recycleEnergy !== undefined && recycleEnergy > 0 && (
          <span className="zr-energy">⚡×{recycleEnergy}</span>
        )}
      </div>

      <div className="zr-row">
        {zones.map((zone, idx) => {
          const dying = !zone ? dyingZones.get(idx) : undefined;
          const isShattering = !!dying;
          const dyingData = dying?.zone;
          const summonTier = zone ? summoningZones.get(idx) : undefined;
          const statusOverlay =
            zone && isMonsterZone(zone) ? statusFlags(zone) : undefined;
          const statusBurst = statusBurstZones.get(idx);
          const isZetaTarget = highlightOpponentEmpty && !zone && !isShattering;
          const lockedReason = zone
            ? lockedInstances?.get(zone.instanceId)
            : undefined;
          const warning = zone ? warnInstances?.get(zone.instanceId) : undefined;
          const isAttackTarget =
            !!zone && !!attackTargetIds?.has(zone.instanceId);
          const rarityColor =
            getRarityBorderColor(zone) ?? getRarityBorderColor(dyingData);

          const zoneClasses = [
            "zr-zone",
            dim || (!!zone && !!dimInstanceIds?.has(zone.instanceId))
              ? "zr-zone--dim"
              : "",
            zone
              ? "zr-zone--filled"
              : isShattering
                ? "zr-zone--shattering"
                : "zr-zone--empty",
            selectedZone === idx ? "zr-zone--selected" : "",
            onZoneClick || (zone && onMonsterClick) ? "zr-zone--clickable" : "",
            (highlightEmpty && !zone && !isShattering) ||
            (highlightAllEmpty && !isShattering)
              ? "zr-zone--pulse-target"
              : "",
            (highlightFilled && !!zone) ||
            (!!zone && !!highlightInstanceIds?.has(zone.instanceId))
              ? "zr-zone--pulse-equipment"
              : "",
            (!!zone && !!coachInstanceIds?.has(zone.instanceId)) ||
            (!zone && !!coachEmptyZones?.has(idx))
              ? "coach-hl"
              : "",
            isZetaTarget ? "zr-zone--pulse-target zr-zone--zeta-target" : "",
            isAttackTarget ? "zr-zone--attack-target" : "",
            !!zone && zone.instanceId === targetInstanceId
              ? "zr-zone--puzzle-target"
              : "",
            lockedReason ? "zr-zone--locked" : "",
            summonTier ? `zr-zone--summon-in zr-zone--summon-t${summonTier}` : "",
            dying ? `zr-zone--destroy-${dying.cause.replace(/_/g, "-")}` : "",
            flippingZones.has(idx) ? "zr-zone--mode-flip" : "",
            attackingZone === idx ? "zr-zone--attacking" : "",
            damagedZones?.has(idx) ? "zr-zone--damaged" : "",
            statusOverlay
              ? [...statusOverlay]
                  .map((id) => `zr-zone--status-${id}`)
                  .join(" ")
              : "",
          ]
            .filter(Boolean)
            .join(" ");

          return (
            <div
              key={idx}
              className={zoneClasses}
              aria-disabled={lockedReason ? true : undefined}
              title={lockedReason}
              style={
                rarityColor
                  ? ({
                      borderColor: rarityColor,
                      "--rarity-color": rarityColor,
                    } as React.CSSProperties)
                  : undefined
              }
              onClick={() => {
                if (zone) setPickedId(zone.instanceId);
                if (zone && onMonsterClick && zone.instanceId)
                  onMonsterClick(zone.instanceId);
                else if (onZoneClick) onZoneClick(idx);
              }}
            >
              {summonTier && summonTier >= 2 && (
                <span className="zr-summon-fx" aria-hidden />
              )}
              {summonTier && summonTier >= 3 && (
                <span className="zr-summon-beam" aria-hidden />
              )}
              {statusOverlay && overlayFx(statusOverlay).length > 0 && (
                <span className="zr-status-layer" aria-hidden>
                  {overlayFx(statusOverlay).map((id) => (
                    <span
                      key={id}
                      className={`zr-status-fx zr-status-fx--${id}`}
                    />
                  ))}
                </span>
              )}
              {statusBurst?.map((id) => (
                  <span
                    key={id}
                    className={`zr-status-burst zr-status-burst--${id}`}
                    aria-hidden
                  />
                ))}
              {lockedReason && (
                <span className="zr-locked-note">
                  <IconLock size={11} /> {lockedReason}
                </span>
              )}
              {zone ? (
                isMonsterZone(zone) ? (
                  <MonsterZoneContent
                    zone={zone}
                    isOpponent={isOpponent}
                    onModeChange={
                      noModeChangeIds?.has(zone.instanceId)
                        ? undefined
                        : onModeChange
                    }
                    selected={
                      pickedId === zone.instanceId || selectedZone === idx
                    }
                    onInfo={() => setInspectId(zone.instanceId)}
                  />
                ) : (
                  <SupportZoneContent
                    zone={zone}
                    selected={pickedId === zone.instanceId}
                    chargeFx={fx?.get(idx)?.chargeFx}
                    warning={warning}
                    onInfo={() => setInspectId(zone.instanceId)}
                  />
                )
              ) : isShattering && dyingData ? (
                <div className="zr-monster zr-dying-content">
                  <div className="zr-card">
                    {isMonsterZone(dyingData) ? (
                      <CardFace
                        card={dyingData.card.baseCard}
                        size="xs"
                        stats={{
                          atk: dyingData.card.baseCard.atk,
                          hp: 0,
                          hpState: "down",
                        }}
                        guard={dyingData.mode === "guard"}
                      />
                    ) : (
                      dyingData.baseCard.supportType === SupportType.CHARGE &&
                      (fx?.get(idx)?.chargeFx === "burst" ||
                        fx?.get(idx)?.chargeFx === "fizzle") ? (
                        <ChargeFrame
                          counters={
                            dyingData.chargeCounters ??
                            dyingData.baseCard.chargeMax ??
                            1
                          }
                          max={dyingData.baseCard.chargeMax ?? 1}
                          fx={fx.get(idx)!.chargeFx}
                        >
                          <CardFace card={dyingData.baseCard} size="xs" />
                        </ChargeFrame>
                      ) : (
                        <CardFace card={dyingData.baseCard} size="xs" />
                      )
                    )}
                  </div>
                </div>
              ) : isZetaTarget ? (
                <span className="zr-zeta-hint">
                  <IconVirus size={12} /> {t("fight.zone.placeZeta")}
                </span>
              ) : (
                <span className="zr-empty-name">
                  {t(isSupport ? "fight.zone.support" : "fight.zone.monster")}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {inspected && (
        <CardDrawer
          card={
            isMonsterZone(inspected)
              ? inspected.card.baseCard
              : inspected.baseCard
          }
          stats={
            isMonsterZone(inspected) ? monsterFaceStats(inspected) : undefined
          }
          guard={isMonsterZone(inspected) && inspected.mode === "guard"}
          status={
            isMonsterZone(inspected)
              ? getMonsterStatusEntries(inspected, t, i18n.language)
              : undefined
          }
          equipments={
            isMonsterZone(inspected)
              ? inspected.equipments.map((eq) => eq.baseCard)
              : undefined
          }
          onClose={() => setInspectId(null)}
        />
      )}
    </div>
  );
}
