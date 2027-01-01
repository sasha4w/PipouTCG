import { beforeAll, describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import FightLobby from "../../features/fight/FightLobby";
import i18n from "../../i18n";

const noop = vi.fn();

beforeAll(async () => {
  await i18n.changeLanguage("fr");
});

const onHistory = vi.fn();
const onArena = vi.fn();

function renderFinished(ranked?: { elo: number; delta: number }) {
  render(
    <FightLobby
      status="finished"
      selectedDeck={1}
      opponentName="Bob"
      userId={1}
      winner={ranked && ranked.delta < 0 ? 2 : 1}
      endReason="surrender"
      ranked={ranked}
      onJoinQueue={noop}
      onLeaveQueue={noop}
      onSubmitDeck={noop}
      onReplay={noop}
      onHistory={onHistory}
      onArena={onArena}
      summary={{ myPrimes: 6, opponentPrimes: 2, turns: 9 }}
      onPlayAi={noop}
    />,
  );
}

describe("FightLobby — fin de partie", () => {
  it("affiche le nouvel ELO et le gain après une victoire", () => {
    renderFinished({ elo: 1016, delta: 16 });
    expect(screen.getByText("1016")).toBeInTheDocument();
    expect(screen.getByText("+16")).toHaveClass("lobby-elo__delta--up");
  });

  it("affiche la perte avec un signe moins après une défaite", () => {
    renderFinished({ elo: 984, delta: -16 });
    expect(screen.getByText("−16")).toHaveClass("lobby-elo__delta--down");
  });

  it("montre les Primes de chacun et le nombre de tours", () => {
    renderFinished();
    expect(screen.getByText("Tes Primes").parentElement).toHaveTextContent(
      "6/6",
    );
    expect(screen.getByText("Primes de Bob").parentElement).toHaveTextContent(
      "2/6",
    );
    expect(screen.getByText("Tours").parentElement).toHaveTextContent("9");
  });

  it("propose l'historique et le retour à l'Arène", () => {
    renderFinished();
    fireEvent.click(screen.getByRole("button", { name: "Historique" }));
    expect(onHistory).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Retour à l'Arène" }));
    expect(onArena).toHaveBeenCalledTimes(1);
  });

  it("n'affiche pas de classement quand le serveur n'en envoie pas", () => {
    renderFinished();
    expect(screen.queryByText("ELO")).not.toBeInTheDocument();
  });
});
