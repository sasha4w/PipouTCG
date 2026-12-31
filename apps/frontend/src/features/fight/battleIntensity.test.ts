import { describe, expect, it } from "vitest";
import { battleIntensity } from "./battleIntensity";
import type { GameState } from "./fight.types";

const state = (me: number, opponent: number, phase = "main") =>
  ({
    phase,
    me: { primes: me },
    opponent: { primes: opponent },
  }) as unknown as GameState;

describe("battleIntensity", () => {
  it.each([
    [6, 6, "calm"],
    [4, 4, "calm"],
    [3, 6, "tense"],
    [6, 3, "tense"],
    [2, 2, "tense"],
    [1, 6, "triumph"],
    [1, 2, "triumph"],
    [6, 1, "danger"],
    [2, 1, "danger"],
    [1, 1, "danger"],
  ])("moi %i, adversaire %i : %s", (me, opponent, expected) => {
    expect(battleIntensity(state(me, opponent))).toBe(expected);
  });

  it("reste calme pendant le mulligan", () => {
    expect(battleIntensity(state(1, 1, "mulligan"))).toBe("calm");
  });
});
