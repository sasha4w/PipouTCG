import { beforeAll, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import i18n from "../../i18n";
import FightHub from "../../pages/FightHub";

vi.mock("../../services/puzzle.service", () => ({
  puzzleService: { today: () => new Promise(() => {}) },
}));
vi.mock("../../services/tutorial.service", () => ({
  tutorialService: { getOverview: () => new Promise(() => {}) },
}));

describe("FightHub", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("fr");
  });

  it("range les modes : Aventure, Combat, Défi du jour, Mes decks", () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <FightHub />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(
      screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent),
    ).toEqual(["Aventure", "Combat", "Défi du jour", "Mes decks"]);
  });
});
