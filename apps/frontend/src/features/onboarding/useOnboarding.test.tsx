import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { adventureService } from "../../services/adventure.service";
import { starterDeckService } from "../../services/starterDeck.service";
import { tutorialService } from "../../services/tutorial.service";
import { QUERY_KEYS } from "../../utils/querykeys";
import { adventureOf, starterOf, tutorialOf } from "./testData";
import { useOnboarding } from "./useOnboarding";

vi.mock("../../services/adventure.service", () => ({
  adventureService: { getOverview: vi.fn() },
}));
vi.mock("../../services/starterDeck.service", () => ({
  starterDeckService: { getStatus: vi.fn() },
}));
vi.mock("../../services/tutorial.service", () => ({
  tutorialService: { getOverview: vi.fn() },
}));

const KEY = "onboarding-hidden:7";

function setup(userId: number | undefined = 7) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, ...renderHook(() => useOnboarding(userId), { wrapper }) };
}

describe("useOnboarding", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    vi.mocked(starterDeckService.getStatus).mockResolvedValue(starterOf());
    vi.mocked(tutorialService.getOverview).mockResolvedValue(tutorialOf(false));
    vi.mocked(adventureService.getOverview).mockResolvedValue(adventureOf());
  });

  it("retient la récompense pendant le chargement puis pendant le parcours", async () => {
    const { result } = setup();
    expect(result.current.isPending).toBe(true);
    expect(result.current.holdsDailyReward).toBe(true);
    await waitFor(() => expect(result.current.path?.current).toBe("starter"));
    expect(result.current.isPending).toBe(false);
    expect(result.current.holdsDailyReward).toBe(true);
  });

  it("« Passer » masque le parcours et l'appareil le retient", async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.path).not.toBeNull());
    act(() => result.current.skip());
    expect(result.current.path).toBeNull();
    expect(result.current.isPending).toBe(false);
    expect(window.localStorage.getItem(KEY)).toBe("1");
  });

  it("appareil déjà marqué : ne demande rien et ne retient rien", () => {
    window.localStorage.setItem(KEY, "1");
    const { result } = setup();
    expect(result.current).toMatchObject({
      path: null,
      isPending: false,
      holdsDailyReward: false,
    });
    expect(adventureService.getOverview).not.toHaveBeenCalled();
  });

  it("joueur avancé : pas de parcours, récompense libre", async () => {
    vi.mocked(adventureService.getOverview).mockResolvedValue(
      adventureOf(true),
    );
    const { result } = setup();
    await waitFor(() => expect(result.current.isPending).toBe(false));
    expect(result.current.path).toBeNull();
    expect(result.current.holdsDailyReward).toBe(false);
    await waitFor(() => expect(window.localStorage.getItem(KEY)).toBe("1"));
  });

  it("première victoire : le parcours finit, la récompense reste retenue", async () => {
    const { result, client } = setup();
    await waitFor(() => expect(result.current.path).not.toBeNull());
    act(() => {
      client.setQueryData(QUERY_KEYS.adventure, adventureOf(true));
    });
    await waitFor(() => expect(result.current.path).toBeNull());
    expect(result.current.holdsDailyReward).toBe(true);
  });

  it("erreur de chargement : accueil normal, sans marquer l'appareil", async () => {
    vi.mocked(tutorialService.getOverview).mockRejectedValue(new Error("ko"));
    const { result } = setup();
    await waitFor(() => expect(result.current.isPending).toBe(false));
    expect(result.current.path).toBeNull();
    expect(result.current.holdsDailyReward).toBe(false);
    expect(window.localStorage.getItem(KEY)).toBeNull();
  });
});
