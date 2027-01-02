import { useState } from "react";
import type { FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { PASSWORD_MIN_LENGTH } from "@pipou/shared";
import Button from "../../components/Button";
import { authService } from "../../services/auth.service";
import { apiErrorField } from "../../utils/errors";
import { playerErrorMessage } from "../../utils/playerError";
import PasswordField from "./PasswordField";
import "./ChangePasswordForm.css";

type Field = "current" | "next" | "confirm";

const EMPTY: Record<Field, string> = { current: "", next: "", confirm: "" };

export default function ChangePasswordForm() {
  const { t } = useTranslation();
  const [values, setValues] = useState(EMPTY);
  const [invalid, setInvalid] = useState<Partial<Record<Field, string>>>({});

  const change = useMutation({
    mutationFn: () => authService.changePassword(values.current, values.next),
    onSuccess: () => setValues(EMPTY),
  });
  const wrongPassword = apiErrorField(change.error) === "password";

  const edit = (field: Field) => (value: string) => {
    setValues((v) => ({ ...v, [field]: value }));
    setInvalid((errors) => ({ ...errors, [field]: undefined }));
    if (change.isError || change.isSuccess) change.reset();
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const errors: Partial<Record<Field, string>> = {};
    if (!values.current) errors.current = t("login.err_password_required");
    if (values.next.length < PASSWORD_MIN_LENGTH)
      errors.next = t("login.err_too_short");
    else if (values.next !== values.confirm)
      errors.confirm = t("login.err_mismatch");
    setInvalid(errors);
    if (Object.keys(errors).length === 0) change.mutate();
  };

  return (
    <form className="account-block" onSubmit={handleSubmit} noValidate>
      <h2 className="account-block__title">
        {t("settings.account.password_title")}
      </h2>
      <PasswordField
        label={t("settings.account.current_password")}
        autoComplete="current-password"
        value={values.current}
        onChange={edit("current")}
        error={
          wrongPassword
            ? t("settings.account.err_wrong_password")
            : invalid.current
        }
      />
      <PasswordField
        label={t("login.new_password")}
        autoComplete="new-password"
        placeholder={t("login.password_placeholder")}
        value={values.next}
        onChange={edit("next")}
        error={invalid.next}
      />
      <PasswordField
        label={t("login.confirm_password")}
        autoComplete="new-password"
        value={values.confirm}
        onChange={edit("confirm")}
        error={invalid.confirm}
      />
      {change.isError && !wrongPassword && (
        <p className="account-error" role="alert">
          {playerErrorMessage(
            change.error,
            t,
            "settings.account.password_error",
          )}
        </p>
      )}
      {change.isSuccess && (
        <p className="account-success" role="status">
          {t("settings.account.password_done")}
        </p>
      )}
      <Button type="submit" fullWidth disabled={change.isPending}>
        {t("settings.account.password_submit")}
      </Button>
    </form>
  );
}
