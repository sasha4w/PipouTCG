import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { UserQuestsResponse } from "@pipou/shared";
import i18n from "../../i18n";
import { questService } from "../../services/quest.service";
import { QUERY_KEYS } from "../../utils/querykeys";
import { questOf, questsOf } from "../quests/testData";
import HomeMissions from "./HomeMissions";

vi.mock("../../services/quest.service", () => ({
  questService: { getMyQuests: vi.fn(), claimReward: vi.fn() },
}));

function renderMissions(quests: UserQuestsResponse) {
  vi.mocked(questService.getMyQuests).mockResolvedValue(quests);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <HomeMissions />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...view, invalidate };
}

const done = { isCompleted: true };

describe("HomeMissions", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("fr");
  });
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("montre trois missions au plus, celle à réclamer en tête", async () => {
    renderMissions(
      questsOf({
        DAILY: [questOf(1), questOf(2), questOf(3), questOf(4, done)],
      }),
    );
    const items = await screen.findAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("Mission 4");
    expect(screen.getAllByRole("button", { name: "Réclamer" })).toHaveLength(1);
  });

  it("réclame la mission et recharge le solde et l'inventaire", async () => {
    vi.mocked(questService.claimReward).mockResolvedValue({});
    const { invalidate } = renderMissions(
      questsOf({ DAILY: [questOf(7, done)] }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Réclamer" }));
    await waitFor(() => {
      expect(questService.claimReward).toHaveBeenCalledWith(7);
      for (const queryKey of [QUERY_KEYS.myStats, QUERY_KEYS.inventory])
        expect(invalidate).toHaveBeenCalledWith({ queryKey });
    });
  });

  it("prévient quand la réclamation échoue", async () => {
    vi.mocked(questService.claimReward).mockRejectedValue(new Error("non"));
    renderMissions(questsOf({ DAILY: [questOf(7, done)] }));
    fireEvent.click(await screen.findByRole("button", { name: "Réclamer" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Réessaie/);
    expect(await screen.findByText("Mission 7")).toBeInTheDocument();
  });

  it("annonce la fin des missions du jour", async () => {
    renderMissions(
      questsOf({ DAILY: [questOf(1, { ...done, rewardClaimed: true })] }),
    );
    expect(await screen.findByText(/sont terminées/)).toBeInTheDocument();
  });

  it("n'affiche rien sans mission du jour", async () => {
    const { container } = renderMissions(questsOf());
    await waitFor(() => expect(questService.getMyQuests).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
