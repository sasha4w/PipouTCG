import { beforeAll, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18n from "../../i18n";
import TutorialResult from "./TutorialResult";

function setup(completed: boolean, onFirstFight?: () => void) {
  render(
    <TutorialResult
      result={{
        lessonId: "first-turn",
        completed,
        firstCompletion: completed,
        gold: 100,
        xp: 50,
      }}
      hasNext
      onNext={() => {}}
      onFirstFight={onFirstFight}
      onReplay={() => {}}
      onBack={() => {}}
    />,
  );
}
const next = () =>
  screen.getByRole("button", { name: i18n.t("tutorial.ui.nextLesson") });

describe("TutorialResult", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("fr");
  });

  it("parcours en cours : le premier combat passe devant la leçon suivante", async () => {
    const onFirstFight = vi.fn();
    setup(true, onFirstFight);
    expect(next()).toHaveClass("btn--ghost-bordeaux");
    await userEvent.click(screen.getByRole("button", { name: "Premier combat" }));
    expect(onFirstFight).toHaveBeenCalled();
  });

  it("hors parcours : la leçon suivante reste l'action principale", () => {
    setup(true);
    expect(next()).toHaveClass("btn--primary");
    expect(screen.queryByRole("button", { name: "Premier combat" })).toBeNull();
  });

  it("leçon abandonnée : pas de premier combat", () => {
    setup(false, () => {});
    expect(screen.queryByRole("button", { name: "Premier combat" })).toBeNull();
  });
});
