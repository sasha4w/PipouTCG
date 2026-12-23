import { useState } from "react";
import { useTranslation } from "react-i18next";
import BottomSheet from "../../components/BottomSheet";
import Button from "../../components/Button";
import { IconAlert, IconTrash } from "../../components/Icons";
import "./DeleteAccountDialog.css";

interface Props {
  pending: boolean;
  /** Statut HTTP du dernier échec, null s'il n'y en a pas. */
  errorStatus: number | null;
  onConfirm: (password: string) => void;
  onCancel: () => void;
}

function errorKey(status: number | null): string | null {
  if (status === null) return null;
  if (status === 403) return "settings.delete_err_password";
  if (status === 409) return "settings.delete_err_in_game";
  return "settings.delete_err_generic";
}

/** Confirmation de suppression du compte : rien ne part avant le mot de passe. */
export default function DeleteAccountDialog({
  pending,
  errorStatus,
  onConfirm,
  onCancel,
}: Props) {
  const { t } = useTranslation();
  const [password, setPassword] = useState("");
  const error = errorKey(errorStatus);

  return (
    <BottomSheet
      title={t("settings.delete_title")}
      closeLabel={t("settings.delete_close")}
      onClose={onCancel}
    >
      <form
        className="delete-account"
        onSubmit={(e) => {
          e.preventDefault();
          if (password) onConfirm(password);
        }}
      >
        <p className="delete-account__intro">{t("settings.delete_intro")}</p>
        <ul className="delete-account__losses">
          <li>{t("settings.delete_loss_cards")}</li>
          <li>{t("settings.delete_loss_decks")}</li>
          <li>{t("settings.delete_loss_progress")}</li>
        </ul>
        <p className="delete-account__kept">{t("settings.delete_kept")}</p>
        <p className="delete-account__warning">
          <IconAlert size={16} color="currentColor" />
          {t("settings.delete_irreversible")}
        </p>

        <label className="delete-account__field">
          <span>{t("settings.delete_password_label")}</span>
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        {error && (
          <p className="delete-account__error" role="alert">
            {t(error)}
          </p>
        )}

        <div className="delete-account__actions">
          <Button type="button" variant="ghost-gold" disabled={pending} onClick={onCancel}>
            {t("settings.delete_cancel")}
          </Button>
          <Button type="submit" variant="danger" disabled={pending || !password}>
            <IconTrash size={16} color="currentColor" />
            {pending ? t("settings.delete_pending") : t("settings.delete_submit")}
          </Button>
        </div>
      </form>
    </BottomSheet>
  );
}
