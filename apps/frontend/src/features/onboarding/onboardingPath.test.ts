import { describe, expect, it } from "vitest";
import { isStepPending, onboardingPath } from "./onboardingPath";
import { adventureOf, starterOf, tutorialOf } from "./testData";

const claimed = starterOf({ claimed: true, available: false });

describe("onboardingPath", () => {
  it("compte neuf : commence par le starter", () => {
    const path = onboardingPath(starterOf(), tutorialOf(false), adventureOf());
    expect(path?.current).toBe("starter");
    expect(path?.steps.map((s) => s.id)).toEqual(["starter", "lesson", "fight"]);
    expect(isStepPending(path, "lesson")).toBe(true);
  });

  it("avance à la leçon puis au combat", () => {
    expect(
      onboardingPath(claimed, tutorialOf(false), adventureOf())?.current,
    ).toBe("lesson");
    const path = onboardingPath(claimed, tutorialOf(true), adventureOf());
    expect(path?.current).toBe("fight");
    expect(isStepPending(path, "lesson")).toBe(false);
    expect(path?.firstFightUrl).toBe("/adventure/3?opponent=31");
  });

  it("disparaît dès qu'une IA est battue, même sans starter ni leçon", () => {
    expect(
      onboardingPath(starterOf(), tutorialOf(false), adventureOf(true)),
    ).toBeNull();
  });

  it("retire le starter quand il n'est pas configuré", () => {
    const path = onboardingPath(
      starterOf({ available: false }),
      tutorialOf(false),
      adventureOf(),
    );
    expect(path?.steps.map((s) => s.id)).toEqual(["lesson", "fight"]);
    expect(isStepPending(path, "starter")).toBe(false);
  });

  it("retire le combat quand l'aventure est vide", () => {
    const empty = { ...adventureOf(), worlds: [] };
    expect(
      onboardingPath(claimed, tutorialOf(false), empty)?.steps.map((s) => s.id),
    ).toEqual(["starter", "lesson"]);
    expect(onboardingPath(claimed, tutorialOf(true), empty)).toBeNull();
  });
});
