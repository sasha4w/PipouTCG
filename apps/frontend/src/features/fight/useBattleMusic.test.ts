import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { battleMusic } from "./battleMusic";
import { useBattleMusic } from "./useBattleMusic";
import type { GameState } from "./fight.types";

vi.mock("./battleMusic", () => ({
  battleMusic: { start: vi.fn(), stop: vi.fn(), setIntensity: vi.fn() },
}));

const state = (me: number, opponent: number) =>
  ({
    phase: "main",
    me: { primes: me },
    opponent: { primes: opponent },
  }) as unknown as GameState;

describe("useBattleMusic", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("suit la partie du montage au démontage", () => {
    const { rerender, unmount } = renderHook(
      ({ gs }) => useBattleMusic(gs, true),
      { initialProps: { gs: state(6, 6) } },
    );
    expect(battleMusic.setIntensity).toHaveBeenLastCalledWith("calm");
    rerender({ gs: state(1, 4) });
    expect(battleMusic.setIntensity).toHaveBeenLastCalledWith("triumph");
    expect(battleMusic.start).toHaveBeenCalledTimes(1);
    expect(battleMusic.stop).not.toHaveBeenCalled();
    unmount();
    expect(battleMusic.stop).toHaveBeenCalledTimes(1);
  });

  it("reste calme quand la musique n'est pas adaptative", () => {
    renderHook(() => useBattleMusic(state(1, 1), false));
    expect(battleMusic.setIntensity).toHaveBeenCalledWith("calm");
  });
});
