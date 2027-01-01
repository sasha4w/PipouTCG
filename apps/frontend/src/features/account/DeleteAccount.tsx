import { useState } from "react";
import type { FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import Button from "../../components/Button";
import { authService } from "../../services/auth.service";
import { apiErrorField, apiErrorStatus } from "../../utils/errors";
import { playerErrorMessage } from "../../utils/playerError";
import PasswordField from "./PasswordField";

export default function DeleteAccount() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [missing, setMissing] = useState(false);

  const remove = useMutation({
    mutationFn: () => authService.deleteAccount(password),
    onSuccess: () => {
      queryClient.clear();
      window.location.href = "/login";
    },
  });

  const field = apiErrorField(remove.error);
  const passwordError =
    field === "password"
      ? t("settings.account.err_wrong_password")
      : missing
        ? t("login.err_password_required")
        : undefined;

  const generalError = () => {
    if (!remove.isError || field === "password") return null;
    if (field === "match") return t("settings.account.delete_match");
    if (apiErrorStatus(remove.error) === 403)
      return t("settings.account.delete_admin");
    return playerErrorMessage(remove.error, t, "settings.account.delete_error");
  };
  const error = generalError();

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setMissing(!password);
    if (password) remove.mutate();
  };

  const close = () => {
    setOpen(false);
    setPassword("");
    setMissing(false);
    remove.reset();
  };

  return (
    <form
      className="account-block account-block--danger"
      onSubmit={handleSubmit}
      noValidate
    >
      <h2 className="account-block__title">
        {t("settings.account.delete_title")}
      </h2>
      <p className="account-block__text">{t("settings.account.delete_text")}</p>

      {open ? (
        <>
          <p className="account-block__text">
            {t("settings.account.delete_kept")}
          </p>
          <PasswordField
            label={t("settings.account.delete_password")}
            autoComplete="current-password"
            value={password}
            onChange={(value) => {
              setPassword(value);
              setMissing(false);
              if (remove.isError) remove.reset();
            }}
            error={passwordError}
          />
          {error && (
            <p className="account-error" role="alert">
              {error}
            </p>
          )}
          <Button
            variant="ghost-bordeaux"
            fullWidth
            onClick={close}
            disabled={remove.isPending}
          >
            {t("settings.account.delete_cancel")}
          </Button>
          <Button
            type="submit"
            variant="danger"
            fullWidth
            disabled={remove.isPending}
          >
            {t("settings.account.delete_confirm")}
          </Button>
        </>
      ) : (
        <Button variant="danger" fullWidth onClick={() => setOpen(true)}>
          {t("settings.account.delete_open")}
        </Button>
      )}
    </form>
  );
}
