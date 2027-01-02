import { beforeAll, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import FightActionBar from "../../features/fight/FightActionBar";
import { barReasonKey, mainSlot } from "../../features/fight/mainSlot";
import type { HandCard } from "../../features/fight/handCard";
import i18n from "../../i18n";

beforeAll(async () => {
  await i18n.changeLanguage("fr");
});

const monster = (over: Partial<HandCard> = {}): HandCard => ({
  instanceId: "m1",
  id: 1,
  name: "Jeune Feros",
  type: "monster",
  atk: 100,
  hp: 500,
  cost: 2,
  rarity: "common",
  stage: "young",
  lineage: "feros",
  image: null,
  ...over,
});

const support = (supportType: HandCard["supportType"]): HandCard => ({
  ...monster(),
  type: "support",
  supportType,
  stage: null,
  lineage: null,
});

function renderBar(over: Partial<ComponentProps<typeof FightActionBar>> = {}) {
  const props: ComponentProps<typeof FightActionBar> = {
    phase: "main",
    isMyTurn: true,
    selectedCard: monster(),
    attackerSelected: false,
    transformUsed: false,
    onRecycle: vi.fn(),
    onMain: vi.fn(),
    ...over,
  };
  render(<FightActionBar {...props} />);
  return props;
}

describe("FightActionBar", () => {
  it("tour adverse : les deux boutons restent là, grisés", () => {
    renderBar({ isMyTurn: false });
    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(2);
    buttons.forEach((b) => expect(b).toBeDisabled());
  });

  it("l'ordre est toujours Recycler puis action principale", () => {
    for (const selectedCard of [null, monster(), support("EPHEMERAL")]) {
      const { unmount } = render(
        <FightActionBar
          phase="main"
          isMyTurn
          selectedCard={selectedCard}
          attackerSelected={false}
          transformUsed={false}
          onRecycle={vi.fn()}
          onMain={vi.fn()}
        />,
      );
      const names = screen.getAllByRole("button").map((b) => b.textContent);
      expect(names[0]).toMatch(/Recycler/);
      expect(names).toHaveLength(2);
      unmount();
    }
  });

  it("monstre transformable en phase principale : Transformer actif", () => {
    const props = renderBar();
    const btn = screen.getByRole("button", { name: /Transformer/ });
    expect(btn).toBeEnabled();
    fireEvent.click(btn);
    expect(props.onMain).toHaveBeenCalledTimes(1);
  });

  it("transformation déjà utilisée : Transformer grisé", () => {
    renderBar({ transformUsed: true });
    expect(screen.getByRole("button", { name: /Transformer/ })).toBeDisabled();
  });

  it("monstre non transformable : Action grisé", () => {
    renderBar({ selectedCard: monster({ stage: "baby", lineage: null }) });
    expect(screen.getByRole("button", { name: "Action" })).toBeDisabled();
  });

  it("dit pourquoi les boutons sont grisés", () => {
    renderBar({ isMyTurn: false });
    expect(screen.getByRole("status")).toHaveTextContent(
      "Tour de l'adversaire",
    );
  });

  it("l'indication propre à la carte passe avant la raison générale", () => {
    renderBar({
      selectedCard: monster({ stage: "baby", lineage: null }),
      hint: "Aucune cible valide",
    });
    expect(screen.getByRole("status")).toHaveTextContent("Aucune cible valide");
  });

  it("tutoriel : la raison générale se tait, la bulle guide déjà", () => {
    renderBar({ selectedCard: null, coach: {} });
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("garde une ligne vide quand l'action est possible : le plateau ne bouge pas", () => {
    renderBar();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("Recycler actif avec une carte sélectionnée et appelle onRecycle", () => {
    const props = renderBar();
    const btn = screen.getByRole("button", { name: /Recycler/ });
    expect(btn).toBeEnabled();
    fireEvent.click(btn);
    expect(props.onRecycle).toHaveBeenCalledTimes(1);
  });

  it("Recycler grisé sans carte sélectionnée", () => {
    renderBar({ selectedCard: null });
    expect(screen.getByRole("button", { name: /Recycler/ })).toBeDisabled();
  });

  it("phase de contrôle : Défausser actif même main non pleine, pas de Transformer", () => {
    const props = renderBar({
      phase: "end",
      selectedCard: monster(),
    });
    expect(
      screen.queryByRole("button", { name: /Transformer/ }),
    ).not.toBeInTheDocument();
    const btn = screen.getByRole("button", { name: "Défausser" });
    expect(btn).toBeEnabled();
    fireEvent.click(btn);
    expect(props.onRecycle).toHaveBeenCalledTimes(1);
  });

  it("phase de contrôle : un Éphémère se joue", () => {
    renderBar({ phase: "end", selectedCard: support("EPHEMERAL") });
    expect(screen.getByRole("button", { name: "Jouer" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Défausser" })).toBeEnabled();
  });

  it("phase de combat avec attaquant : Attaque directe actif", () => {
    renderBar({ phase: "battle", selectedCard: null, attackerSelected: true });
    expect(
      screen.getByRole("button", { name: "Attaque directe" }),
    ).toBeEnabled();
  });

  it("Éphémère : Jouer actif, grisé si aucune cible valide", () => {
    const { unmount } = render(
      <FightActionBar
        phase="main"
        isMyTurn
        selectedCard={support("EPHEMERAL")}
        attackerSelected={false}
        transformUsed={false}
        onRecycle={vi.fn()}
        onMain={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Jouer" })).toBeEnabled();
    unmount();

    renderBar({
      selectedCard: support("EPHEMERAL"),
      playBlockedReason: "Aucune cible valide",
    });
    expect(screen.getByRole("button", { name: "Jouer" })).toBeDisabled();
  });

  it("aucun libellé de bouton ne contient d'emoji", () => {
    for (const over of [
      {},
      { selectedCard: support("PERSISTENT") },
      { phase: "end" as const },
      { phase: "battle" as const, attackerSelected: true },
    ]) {
      const { unmount } = render(
        <FightActionBar
          phase="main"
          isMyTurn
          selectedCard={monster()}
          attackerSelected={false}
          transformUsed={false}
          onRecycle={vi.fn()}
          onMain={vi.fn()}
          {...over}
        />,
      );
      screen
        .getAllByRole("button")
        .forEach((b) =>
          expect(b.textContent ?? "").not.toMatch(/\p{Extended_Pictographic}/u),
        );
      unmount();
    }
  });
});

describe("barReasonKey", () => {
  const base = {
    phase: "main" as const,
    isMyTurn: true,
    card: null as HandCard | null,
    attackerSelected: false,
    transformUsed: false,
  };
  const baby = monster({ stage: "baby", lineage: null });

  it.each([
    ["tour adverse", { isMyTurn: false }, "fight.bar.reason.oppTurn"],
    [
      "choix en attente",
      { isMyTurn: false, choicePending: true },
      "fight.bar.reason.choicePending",
    ],
    ["aucune carte", {}, "fight.bar.reason.pickCard"],
    ["main vide", { handEmpty: true }, "fight.bar.reason.handEmpty"],
    [
      "aucune carte en contrôle",
      { phase: "end" as const },
      "fight.bar.reason.pickCardEnd",
    ],
    [
      "combat sans attaquant",
      { phase: "battle" as const },
      "fight.bar.reason.pickAttacker",
    ],
    [
      "attaquant choisi",
      { phase: "battle" as const, attackerSelected: true },
      null,
    ],
    [
      "transformation utilisée",
      { card: monster(), transformUsed: true },
      "fight.transformOncePerTurn",
    ],
    ["transformation possible", { card: monster() }, null],
    ["monstre à invoquer", { card: baby }, "fight.bar.summonHint"],
    [
      "monstre en contrôle",
      { card: baby, phase: "end" as const },
      "fight.bar.reason.noSummon",
    ],
    ["mulligan", { phase: "mulligan" as const }, null],
  ])("%s", (_name, over, expected) => {
    expect(barReasonKey({ ...base, ...over })).toBe(expected);
  });
});

describe("mainSlot", () => {
  const base = {
    phase: "main" as const,
    isMyTurn: true,
    attackerSelected: false,
    transformUsed: false,
  };

  it("monstre non transformable : indication d'invocation", () => {
    expect(
      mainSlot({ ...base, card: monster({ stage: "baby", lineage: null }) })
        .hintKey,
    ).toBe("fight.bar.summonHint");
  });

  it("carte pouvant évoluer : indication d'évolution", () => {
    expect(
      mainSlot({ ...base, card: monster(), canEvolve: true }).hintKey,
    ).toBe("fight.evolveHint");
  });

  it("Persistant : Jouer grisé avec l'indication de zone", () => {
    expect(
      mainSlot({
        phase: "main",
        isMyTurn: true,
        card: support("PERSISTENT"),
        attackerSelected: false,
        transformUsed: false,
      }),
    ).toEqual({
      labelKey: "fight.bar.play",
      enabled: false,
      hintKey: "fight.bar.terrainHint",
    });
  });
});
