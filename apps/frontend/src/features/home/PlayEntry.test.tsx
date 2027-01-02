import { beforeAll, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { AdventureOverview } from "@pipou/shared";
import i18n from "../../i18n";
import { adventureService } from "../../services/adventure.service";
import { adventureOf } from "../onboarding/testData";
import PlayEntry from "./PlayEntry";

vi.mock("../../services/adventure.service", () => ({
  adventureService: { getOverview: vi.fn() },
}));
vi.mock("../../services/sound.service", () => ({
  soundService: { play: vi.fn() },
}));

function Where() {
  const { pathname, search } = useLocation();
  return <p data-testid="url">{pathname + search}</p>;
}

function renderEntry(overview: Promise<AdventureOverview>) {
  vi.mocked(adventureService.getOverview).mockReturnValue(overview);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <PlayEntry />
        <Where />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const url = () => screen.getByTestId("url").textContent;

describe("PlayEntry", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("fr");
  });

  it("propose la prochaine IA et ouvre sa fiche", async () => {
    renderEntry(Promise.resolve(adventureOf(true)));
    fireEvent.click(await screen.findByText("Continuer l'Aventure"));
    expect(screen.getByText(/IA 32 \(Monde 3\)/)).toBeInTheDocument();
    expect(url()).toBe("/adventure/3?opponent=32");
  });

  it("mène au duel entre joueurs quand il ne reste plus d'IA", async () => {
    renderEntry(
      Promise.resolve({ farmRewardsToday: 0, dailyCap: 20, worlds: [] }),
    );
    fireEvent.click(await screen.findByText("Affronte un autre joueur"));
    expect(url()).toBe("/fight");
  });

  it("mène à l'Arène tant que l'Aventure n'est pas connue", () => {
    renderEntry(new Promise(() => {}));
    fireEvent.click(screen.getByText("Jouer"));
    expect(url()).toBe("/arena");
  });

  it("garde un lien vers tous les modes", async () => {
    renderEntry(Promise.resolve(adventureOf()));
    await screen.findByText("Continuer l'Aventure");
    fireEvent.click(screen.getByText("Tous les modes"));
    expect(url()).toBe("/arena");
  });
});
