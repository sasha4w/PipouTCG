import { beforeEach, describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Footer from "../../components/Footer";

vi.mock("../../services/sound.service", () => ({
  soundService: { play: vi.fn() },
}));

const claimable = vi.hoisted(() => ({ value: false }));
vi.mock("../../features/quests/useHasClaimable", () => ({
  useHasClaimable: () => claimable.value,
}));

const activeIndex = (path: string) => {
  const { container } = render(
    <MemoryRouter initialEntries={[path]}>
      <Footer />
    </MemoryRouter>,
  );
  return [...container.querySelectorAll("button")].findIndex(
    (b) => b.getAttribute("aria-current") === "page",
  );
};

describe("Footer", () => {
  beforeEach(() => {
    claimable.value = false;
  });

  it.each([true, false])("point sur le Profil si à réclamer : %s", (value) => {
    claimable.value = value;
    const { container } = render(
      <MemoryRouter>
        <Footer />
      </MemoryRouter>,
    );
    const dots = [...container.querySelectorAll("button")].map(
      (b) => b.querySelector(".cc-footer__dot") !== null,
    );
    expect(dots).toEqual([false, false, false, false, value]);
  });

  it.each(["/arena", "/fight", "/decks", "/adventure/1", "/tutorial/first-turn", "/puzzle"])(
    "garde l'onglet Arène allumé sur %s",
    (path) => {
      expect(activeIndex(path)).toBe(2);
    },
  );

  it("allume l'accueil sur /", () => {
    expect(activeIndex("/")).toBe(0);
  });
});
