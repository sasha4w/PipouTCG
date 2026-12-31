import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import Login from "../../pages/Login";
import i18n from "../../i18n";
import { authService } from "../../services/auth.service";
import { parseApiError } from "../../utils/errors";

vi.mock("../../components/SoundButton", () => ({ default: () => null }));
vi.mock("../../api/api", () => ({ api: { post: vi.fn() } }));
vi.mock("../../services/auth.service", () => ({
  authService: { login: vi.fn(), register: vi.fn() },
}));

// La bascule garde sa classe (élément non migré) ; Login charge le vrai i18n,
// donc on ne cible pas le libellé traduit.
const eyeButton = () =>
  document.querySelector<HTMLButtonElement>(".login-password-toggle")!;

const renderLogin = () =>
  render(
    <MemoryRouter initialEntries={["/login"]}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<p>accueil</p>} />
      </Routes>
    </MemoryRouter>,
  );

const passwordInput = () =>
  document.querySelector<HTMLInputElement>(".login-input--password")!;

describe("Login — afficher / masquer le mot de passe", () => {
  it("masque le mot de passe par défaut", () => {
    renderLogin();

    expect(passwordInput()).toHaveAttribute("type", "password");
    expect(eyeButton()).toHaveAttribute("aria-pressed", "false");
  });

  it("bascule entre visible et masqué au clic sur l'œil", async () => {
    const user = userEvent.setup();
    renderLogin();

    await user.click(eyeButton());
    expect(passwordInput()).toHaveAttribute("type", "text");
    expect(eyeButton()).toHaveAttribute("aria-pressed", "true");

    await user.click(eyeButton());
    expect(passwordInput()).toHaveAttribute("type", "password");
  });
});

describe("Login — inscription", () => {
  const login = vi.mocked(authService.login);
  const register = vi.mocked(authService.register);

  /** Rejet tel que le renvoie l'intercepteur axios. */
  const apiError = (status: number, data: object = {}) =>
    parseApiError({ config: {}, response: { status, data } });

  const signUp = async (username = "Pipou", password = "secret1") => {
    const user = userEvent.setup();
    renderLogin();
    await user.click(screen.getByRole("button", { name: "Créer un compte" }));
    if (username) await user.type(screen.getByLabelText("Pseudo"), username);
    await user.type(screen.getByLabelText("Email"), "pipou@test.com");
    await user.type(screen.getByLabelText("Mot de passe"), password);
    await user.click(screen.getByRole("button", { name: "Créer mon compte" }));
  };

  beforeAll(async () => {
    await i18n.changeLanguage("fr");
  });
  beforeEach(() => {
    login.mockReset().mockResolvedValue({});
    register.mockReset().mockResolvedValue({});
  });

  it("connecte le compte créé et ouvre l'accueil", async () => {
    await signUp(" Pipou ");
    expect(await screen.findByText("accueil")).toBeInTheDocument();
    expect(register).toHaveBeenCalledWith("Pipou", "pipou@test.com", "secret1");
    expect(login).toHaveBeenCalledWith("pipou@test.com", "secret1");
  });

  it("si la connexion échoue, annonce le compte créé et garde l'email", async () => {
    login.mockRejectedValue(apiError(500));
    await signUp();
    expect(await screen.findByRole("status")).toHaveTextContent(/Compte créé/);
    expect(screen.getByLabelText("Email")).toHaveValue("pipou@test.com");
    expect(screen.getByRole("button", { name: "Se connecter" })).toBeEnabled();
  });

  it("signale chaque champ invalide sans appeler le serveur", async () => {
    await signUp("ab", "123");
    expect(screen.getByLabelText("Pseudo")).toHaveAccessibleDescription(/entre 3 et 20/);
    expect(screen.getByLabelText("Mot de passe")).toHaveAccessibleDescription(/au moins 6/);
    expect(screen.getByLabelText("Email")).toBeValid();
    expect(register).not.toHaveBeenCalled();
  });

  it.each([
    ["username", "Pseudo", "Ce pseudo est déjà pris."],
    ["email", "Email", "Cet email a déjà un compte."],
  ])("place le conflit %s sous son champ", async (field, label, message) => {
    register.mockRejectedValue(apiError(409, { field }));
    await signUp();
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByLabelText(label)).toHaveAccessibleDescription(message);
  });

  it.each([
    [429, /Trop d'essais/],
    [400, /Vérifie les informations/],
    [500, /Le serveur a rencontré un problème/],
  ])("explique une erreur %i", async (status, message) => {
    register.mockRejectedValue(apiError(status));
    await signUp();
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.getByLabelText("Pseudo")).toHaveValue("Pipou");
  });

  it("explique un serveur injoignable", async () => {
    register.mockRejectedValue(parseApiError(new Error("Network Error")));
    await signUp();
    expect(await screen.findByRole("alert")).toHaveTextContent(/Serveur injoignable/);
  });
});
