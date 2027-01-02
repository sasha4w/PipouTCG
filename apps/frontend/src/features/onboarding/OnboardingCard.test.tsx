import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import type { StarterStatus } from "@pipou/shared";
import i18n from "../../i18n";
import { OnboardingContext } from "../../contexts/OnboardingContext";
import { StarterDeckContext } from "../../contexts/StarterDeckContext";
import OnboardingCard from "./OnboardingCard";
import { onboardingPath } from "./onboardingPath";
import { adventureOf, starterOf, tutorialOf } from "./testData";

vi.mock("../../services/sound.service");

function Where() {
  const { pathname, search } = useLocation();
  return <p data-testid="where">{pathname + search}</p>;
}

const skip = vi.fn();
const openModal = vi.fn();

function setup(starter: StarterStatus, lessonDone: boolean) {
  const path = onboardingPath(starter, tutorialOf(lessonDone), adventureOf());
  if (!path) throw new Error("parcours attendu");
  render(
    <MemoryRouter>
      <OnboardingContext.Provider value={{ path, isPending: false, skip }}>
        <StarterDeckContext.Provider value={{ available: true, openModal }}>
          <OnboardingCard path={path} />
          <Where />
        </StarterDeckContext.Provider>
      </OnboardingContext.Provider>
    </MemoryRouter>,
  );
}

const claimed = starterOf({ claimed: true, available: false });
const click = (name: string) =>
  userEvent.click(screen.getByRole("button", { name }));

describe("OnboardingCard", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("fr");
  });
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("étape 1 : ouvre le choix du starter", async () => {
    setup(starterOf(), false);
    await click("Réclamer Starter Deck");
    expect(openModal).toHaveBeenCalled();
  });

  it("étape 2 : lance la leçon 1, l'étape 1 est cochée", async () => {
    setup(claimed, false);
    expect(screen.getByText("(fait)")).toBeInTheDocument();
    await click("Commencer la leçon 1");
    await waitFor(() =>
      expect(screen.getByTestId("where")).toHaveTextContent(
        "/tutorial/first-turn",
      ),
    );
  });

  it("étape 3 : ouvre la fiche de la première IA", async () => {
    setup(claimed, true);
    await click("Premier combat");
    await waitFor(() =>
      expect(screen.getByTestId("where")).toHaveTextContent(
        "/adventure/3?opponent=31",
      ),
    );
  });

  it("« Passer » masque le parcours", async () => {
    setup(starterOf(), false);
    await click("Passer");
    expect(skip).toHaveBeenCalled();
  });
});
