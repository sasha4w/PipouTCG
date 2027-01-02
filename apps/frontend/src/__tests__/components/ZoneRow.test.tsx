import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import ZoneRow from "../../features/fight/Zonerow/ZoneRow";
import { monster } from "../fixtures/monster";
import i18n from "../../i18n";

beforeAll(async () => {
  await i18n.changeLanguage("fr");
});

describe("ZoneRow inspection", () => {
  it("ne rouvre pas de grande carte quand la zone inspectée se vide puis se remplit", () => {
    const { rerender } = render(<ZoneRow label="Monstres" zones={[monster()]} />);

    fireEvent.click(screen.getByRole("button", { name: /Gobelin/ }));
    fireEvent.click(screen.getByRole("button", { name: "Informations" }));
    expect(screen.getByRole("dialog", { name: "Gobelin" })).toBeInTheDocument();

    rerender(<ZoneRow label="Monstres" zones={[null]} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    rerender(
      <ZoneRow
        label="Monstres"
        zones={[monster({ instanceId: "m2" })]}
      />,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("ZoneRow zones vides", () => {
  it("nomme ce qui se pose dans la zone", () => {
    const { rerender } = render(<ZoneRow label="L" zones={[null, null]} />);
    expect(screen.getAllByText("Monstre")).toHaveLength(2);
    rerender(<ZoneRow label="L" zones={[null]} isSupport />);
    expect(screen.getByText("Support")).toBeInTheDocument();
  });
});

describe("ZoneRow animations", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const zoneEl = (container: HTMLElement) =>
    container.querySelector(".zr-zone") as HTMLElement;

  it("invocation : palier tiré de l'événement", () => {
    const { container, rerender } = render(
      <ZoneRow label="M" zones={[null]} />,
    );
    rerender(
      <ZoneRow
        label="M"
        zones={[monster()]}
        fx={new Map([[0, { summonTier: 3 }]])}
      />,
    );
    expect(zoneEl(container)).toHaveClass("zr-zone--summon-in", "zr-zone--summon-t3");
  });

  it("invocation sans événement : palier de la rareté de la carte", () => {
    const secret = monster();
    secret.card.baseCard.rarity = "secret";
    const { container, rerender } = render(<ZoneRow label="M" zones={[null]} />);
    rerender(<ZoneRow label="M" zones={[secret]} />);
    expect(zoneEl(container)).toHaveClass("zr-zone--summon-t4");
  });

  it("le palier disparaît après sa durée", () => {
    vi.useFakeTimers();
    const { container, rerender } = render(<ZoneRow label="M" zones={[null]} />);
    rerender(
      <ZoneRow label="M" zones={[monster()]} fx={new Map([[0, { summonTier: 2 }]])} />,
    );
    act(() => vi.advanceTimersByTime(799));
    expect(zoneEl(container)).toHaveClass("zr-zone--summon-t2");
    act(() => vi.advanceTimersByTime(1));
    expect(zoneEl(container)).not.toHaveClass("zr-zone--summon-t2");
  });

  it("destruction : classe de la cause, combat par défaut", () => {
    const { container, rerender } = render(
      <ZoneRow label="M" zones={[monster(), monster({ instanceId: "m2" })]} />,
    );
    rerender(
      <ZoneRow
        label="M"
        zones={[null, null]}
        fx={new Map([[0, { destroyCause: "self_destruct" }]])}
      />,
    );
    const [first, second] = container.querySelectorAll(".zr-zone");
    expect(first).toHaveClass("zr-zone--shattering", "zr-zone--destroy-self-destruct");
    expect(second).toHaveClass("zr-zone--shattering", "zr-zone--destroy-combat");
  });

  it("zone vidée pendant l'invocation : seule la destruction s'affiche", () => {
    const { container, rerender } = render(<ZoneRow label="M" zones={[null]} />);
    rerender(
      <ZoneRow label="M" zones={[monster()]} fx={new Map([[0, { summonTier: 3 }]])} />,
    );
    rerender(
      <ZoneRow
        label="M"
        zones={[null]}
        fx={new Map([[0, { destroyCause: "effect" }]])}
      />,
    );
    expect(zoneEl(container)).toHaveClass("zr-zone--destroy-effect");
    expect(zoneEl(container)).not.toHaveClass("zr-zone--summon-in");
    expect(container.querySelector(".zr-summon-beam")).toBeNull();
  });

  it("évolution (autre monstre dans la même zone) : animation d'invocation", () => {
    const { container, rerender } = render(<ZoneRow label="M" zones={[monster()]} />);
    rerender(
      <ZoneRow label="M" zones={[monster({ instanceId: "m2" })]} fx={new Map([[0, { summonTier: 2 }]])} />,
    );
    expect(container.querySelector(".zr-zone")).toHaveClass("zr-zone--summon-t2");
    expect(container.querySelector(".zr-zone")).not.toHaveClass("zr-zone--shattering");
  });
});

describe("ZoneRow surbrillance", () => {
  it("ne surligne que les monstres listés", () => {
    const { container } = render(
      <ZoneRow
        label="M"
        zones={[monster(), monster({ instanceId: "m2" }), null]}
        highlightInstanceIds={new Set(["m2"])}
      />,
    );
    const [first, second, third] = container.querySelectorAll(".zr-zone");
    expect(first).not.toHaveClass("zr-zone--pulse-equipment");
    expect(second).toHaveClass("zr-zone--pulse-equipment");
    expect(third).not.toHaveClass("zr-zone--pulse-equipment");
  });
});

describe("ZoneRow Charge déclenchée", () => {
  it("affiche le contour en burst pendant la disparition", () => {
    const charge = monster().card;
    charge.baseCard.type = "support";
    charge.baseCard.supportType = "CHARGE";
    charge.baseCard.chargeMax = 3;
    charge.chargeCounters = 3;
    const { container, rerender } = render(
      <ZoneRow label="S" zones={[charge]} isSupport />,
    );
    rerender(
      <ZoneRow
        label="S"
        zones={[null]}
        isSupport
        fx={new Map([[0, { chargeFx: "burst" as const, destroyCause: "effect" as const }]])}
      />,
    );
    expect(container.querySelector(".zr-charge--burst")).not.toBeNull();
    expect(screen.getByText("3/3")).toBeInTheDocument();
  });
});
