import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  AxiosError,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from "axios";
import i18n from "../../i18n";
import { authService } from "../../services/auth.service";
import { parseApiError } from "../../utils/errors";
import ChangePasswordForm from "./ChangePasswordForm";

vi.mock("../../services/auth.service", () => ({
  authService: { changePassword: vi.fn() },
}));

const refusal = (status: number, field?: string) =>
  parseApiError(
    new AxiosError("refus", undefined, {} as InternalAxiosRequestConfig, undefined, {
      status,
      data: { message: "refus", field },
    } as AxiosResponse),
  );

const renderWithClient = (ui: ReactElement) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}
    >
      {ui}
    </QueryClientProvider>,
  );

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeAll(async () => {
  await i18n.changeLanguage("fr");
});
beforeEach(() => {
  vi.clearAllMocks();
});

describe("ChangePasswordForm", () => {
  const fill = (current: string, next: string, confirm: string) => {
    type("Mot de passe actuel", current);
    type(i18n.t("login.new_password"), next);
    type(i18n.t("login.confirm_password"), confirm);
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
  };

  it("envoie les deux mots de passe puis vide le formulaire", async () => {
    vi.mocked(authService.changePassword).mockResolvedValue(undefined as never);
    renderWithClient(<ChangePasswordForm />);
    fill("ancien1", "nouveau1", "nouveau1");
    expect(await screen.findByRole("status")).toHaveTextContent("Mot de passe changé.");
    expect(authService.changePassword).toHaveBeenCalledWith("ancien1", "nouveau1");
    expect(screen.getByLabelText("Mot de passe actuel")).toHaveValue("");
  });

  it("n'envoie rien si la confirmation diffère", () => {
    renderWithClient(<ChangePasswordForm />);
    fill("ancien1", "nouveau1", "nouveau2");
    expect(screen.getByRole("alert")).toHaveTextContent(i18n.t("login.err_mismatch"));
    expect(authService.changePassword).not.toHaveBeenCalled();
  });

  it("place l'erreur sous le mot de passe actuel quand il est faux", async () => {
    vi.mocked(authService.changePassword).mockRejectedValue(refusal(400, "password"));
    renderWithClient(<ChangePasswordForm />);
    fill("faux123", "nouveau1", "nouveau1");
    await waitFor(() =>
      expect(screen.getByLabelText("Mot de passe actuel")).toBeInvalid(),
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Ce n'est pas ton mot de passe actuel",
    );
  });
});
