import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

type Handler = (payload?: unknown) => void;
const fake = vi.hoisted(() => ({
  handlers: new Map<string, (payload?: unknown) => void>(),
  emit: vi.fn(),
}));

vi.mock("socket.io-client", () => ({
  io: () => ({
    on: (event: string, h: Handler) => fake.handlers.set(event, h),
    emit: fake.emit,
    disconnect: vi.fn(),
  }),
}));

vi.mock("../../services/fight.service", () => ({
  fightService: {
    getMyHistory: vi.fn(() => new Promise(() => {})),
    getMyStats: vi.fn(() => new Promise(() => {})),
    getLeaderboard: vi.fn(() => new Promise(() => {})),
  },
}));

vi.mock("../../services/deck.service", () => ({
  deckService: { getMyDecks: vi.fn(() => new Promise(() => {})) },
}));

vi.mock("../deck/DeckWidget", () => ({
  default: ({ onSelectDeck }: { onSelectDeck: (id: number) => void }) => (
    <button onClick={() => onSelectDeck(12)}>choisir deck 12</button>
  ),
}));

import FightPage from "./FightPage";
import { fightService } from "../../services/fight.service";
import i18n from "../../i18n";

const serverSends = (event: string, payload?: unknown) =>
  act(() => fake.handlers.get(event)?.(payload));

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/fight"]}>
        <Routes>
          <Route
            path="/fight"
            element={<FightPage userId={1} username="Moi" />}
          />
          <Route
            path="/adventure/fight/:opponentId"
            element={<p>écran aventure</p>}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("FightPage — reprise", () => {
  beforeEach(() => {
    fake.handlers.clear();
    fake.emit.mockClear();
  });

  it("renvoie vers l'écran d'aventure si la partie reprise est contre une IA", () => {
    renderPage();
    serverSends("fight:resumed", {
      matchId: -3,
      opponentName: "Gobelin",
      adventureOpponentId: 9,
    });
    expect(screen.getByText("écran aventure")).toBeInTheDocument();
  });

  it("reste sur le duel pour une partie JcJ reprise", () => {
    renderPage();
    serverSends("fight:resumed", { matchId: 3, opponentName: "Bob" });
    expect(screen.queryByText("écran aventure")).not.toBeInTheDocument();
  });
});

describe("FightPage — envoi du deck", () => {
  const match = { matchId: 5, opponentName: "Bob" };
  const submits = () =>
    fake.emit.mock.calls.filter(([event]) => event === "fight:submit_deck");

  beforeEach(async () => {
    await i18n.changeLanguage("fr");
    fake.handlers.clear();
    fake.emit.mockClear();
  });

  it("envoie le deck choisi dès qu'un adversaire est trouvé", () => {
    renderPage();
    fireEvent.click(screen.getByText("choisir deck 12"));
    serverSends("fight:queued");
    serverSends("fight:matched", match);
    expect(submits()).toEqual([
      ["fight:submit_deck", { matchId: 5, deckId: 12 }],
    ]);
    expect(screen.getByText(/Ton deck est envoyé/)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Lancer la partie/ }),
    ).toBeNull();
  });

  it("deck refusé : raison affichée et choix manuel", () => {
    renderPage();
    fireEvent.click(screen.getByText("choisir deck 12"));
    serverSends("fight:matched", match);
    serverSends("fight:error", { message: "Deck incomplet" });
    expect(screen.getByRole("alert")).toHaveTextContent("Deck incomplet");
    fireEvent.click(screen.getByRole("button", { name: /Lancer la partie/ }));
    expect(submits()).toHaveLength(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("partie reprise avant le début : choix manuel, rien n'est envoyé", () => {
    renderPage();
    serverSends("fight:resumed", match);
    expect(submits()).toHaveLength(0);
    expect(
      screen.getByRole("button", { name: /Lancer la partie/ }),
    ).toBeDisabled();
  });
});

describe("FightPage — fin de partie", () => {
  it("recharge l'ELO et les victoires de l'historique", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fake.handlers.clear();
    const getMyStats = vi.mocked(fightService.getMyStats);
    getMyStats.mockResolvedValue({ elo: 1000, wins: 0, losses: 0 } as never);
    renderPage();
    await act(() => vi.advanceTimersByTimeAsync(100));
    const before = getMyStats.mock.calls.length;
    serverSends("fight:game_over", { winner: 1, endReason: "primes_depleted" });
    await act(() => vi.advanceTimersByTimeAsync(2500));
    expect(getMyStats.mock.calls.length).toBe(before + 1);
    vi.useRealTimers();
  });
});
