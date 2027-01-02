import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { IconEye, IconEyeOff } from "../../components/Icons";

interface PasswordFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
  placeholder?: string;
  error?: string;
}

export default function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
  placeholder,
  error,
}: PasswordFieldProps) {
  const { t } = useTranslation();
  const id = useId();
  const [visible, setVisible] = useState(false);

  return (
    <div className="account-field">
      <label className="account-field__label" htmlFor={id}>
        {label}
      </label>
      <div className="account-field__control">
        <input
          id={id}
          className="account-field__input"
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        <button
          type="button"
          className="account-field__toggle"
          onClick={() => setVisible((v) => !v)}
          aria-label={t(visible ? "login.hide_password" : "login.show_password")}
          aria-pressed={visible}
        >
          {visible ? <IconEyeOff size={20} /> : <IconEye size={20} />}
        </button>
      </div>
      {error && (
        <p id={`${id}-error`} className="account-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
