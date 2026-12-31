import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Footer from "../../components/Footer";

vi.mock("../../services/sound.service", () => ({
  soundService: { play: vi.fn() },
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
