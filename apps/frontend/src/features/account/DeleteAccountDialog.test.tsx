import { describe, it, expect, vi, beforeAll } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import i18n from "../../i18n";
import DeleteAccountDialog from "./DeleteAccountDialog";

function renderDialog(
  over: Partial<Parameters<typeof DeleteAccountDialog>[0]> = {},
) {
  const props = {
    pending: false,
    errorStatus: null,
    onConfirm: vi.fn(),
    onCancel: vi.fn(),
    ...over,
  };
  render(<DeleteAccountDialog {...props} />);
  return props;
}

describe("DeleteAccountDialog", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("fr");
  });

  it("liste ce qui sera perdu et dit que c'est irréversible", () => {
    renderDialog();
    expect(screen.getByText("tes decks")).toBeInTheDocument();
    expect(screen.getByText("C'est irréversible.")).toBeInTheDocument();
  });

  it("le bouton reste désactivé tant que le mot de passe est vide", () => {
    renderDialog();
    expect(
      screen.getByRole("button", { name: /Supprimer définitivement/ }),
    ).toBeDisabled();
  });

  it("envoie le mot de passe saisi", () => {
    const { onConfirm } = renderDialog();
    fireEvent.change(screen.getByLabelText("Mot de passe"), {
      target: { value: "secret1" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Supprimer définitivement/ }),
    );
    expect(onConfirm).toHaveBeenCalledWith("secret1");
  });

  it.each([
    [403, "Mot de passe incorrect."],
    [409, "Termine ta partie en cours avant de supprimer ton compte."],
    [500, "La suppression a échoué. Réessaie plus tard."],
  ])("affiche l'erreur du statut %i", (status, message) => {
    renderDialog({ errorStatus: status });
    expect(screen.getByRole("alert")).toHaveTextContent(message);
  });

  it("Annuler ferme sans rien envoyer", () => {
    const { onCancel, onConfirm } = renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(onCancel).toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
