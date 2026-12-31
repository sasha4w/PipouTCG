import { beforeAll, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import i18n from "../../i18n";
import { QUERY_KEYS } from "../../utils/querykeys";
import { adventureOf } from "../onboarding/testData";
import AdventurePath from "./AdventurePath";

function setup(url: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  client.setQueryData(QUERY_KEYS.adventure, adventureOf());
  client.setQueryData(QUERY_KEYS.decks, []);
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/adventure/:worldId" element={<AdventurePath />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("AdventurePath", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("fr");
  });

  it("?opponent= ouvre la fiche de l'IA", () => {
    setup("/adventure/3?opponent=31");
    expect(screen.getByRole("heading", { name: "IA 31" })).toBeInTheDocument();
  });

  it.each(["/adventure/3", "/adventure/3?opponent=32", "/adventure/3?opponent=x"])(
    "%s n'ouvre aucune fiche",
    (url) => {
      setup(url);
      expect(screen.queryByRole("heading", { name: /^IA/ })).toBeNull();
    },
  );
});
