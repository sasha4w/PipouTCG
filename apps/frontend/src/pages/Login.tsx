import { useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  PASSWORD_MIN_LENGTH,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
} from "@pipou/shared";
import { authService } from "../services/auth.service";
import SoundButton from "../components/SoundButton";
import Button from "../components/Button";
import {
  IconAlert,
  IconCheck,
  IconEye,
  IconEyeOff,
} from "../components/Icons";
import { api } from "../api/api";
import i18n from "../i18n";
import { apiErrorField, apiErrorStatus } from "../utils/errors";
import "./Login.css";

type Mode = "login" | "register" | "forgot";
type Field = "username" | "email" | "password";
type FieldErrors = Partial<Record<Field, string>>;

const LANGS = [
  { code: "fr", flag: "FR" },
  { code: "en", flag: "EN" },
  { code: "ko", flag: "KO" },
];

/** Contrôle de forme seulement : le serveur valide l'adresse pour de bon. */
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const USERNAME_LIMITS = { min: USERNAME_MIN_LENGTH, max: USERNAME_MAX_LENGTH };

/** Attributs qui relient un champ à son message d'erreur. */
const errorProps = (id: string, error?: string) => ({
  "aria-invalid": error !== undefined,
  "aria-describedby": error !== undefined ? `${id}-error` : undefined,
});

interface FormFieldProps {
  id: string;
  label: string;
  error?: string;
  /** Affiché à droite du libellé (ex. « Mot de passe oublié ? »). */
  aside?: ReactNode;
  children: ReactNode;
}

function FormField({ id, label, error, aside, children }: FormFieldProps) {
  return (
    <div className="login-field">
      <div className="login-label-row">
        <label className="login-label" htmlFor={id}>
          {label}
        </label>
        {aside}
      </div>
      {children}
      {error && (
        <p className="login-field__error" id={`${id}-error`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

const Login = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState<Mode>("login");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [success, setSuccess] = useState(() =>
    searchParams.get("deleted") === "1" ? t("login.account_deleted") : "",
  );
  const [submitting, setSubmitting] = useState(false);

  const clearMessages = () => {
    setError("");
    setFieldErrors({});
    setSuccess("");
  };

  /** Change d'écran en gardant l'email déjà saisi. */
  const switchMode = (nextMode: Mode) => {
    setMode(nextMode);
    clearMessages();
    setUsername("");
    setPassword("");
    setShowPassword(false);
    setRememberMe(false);
  };

  const validate = (cleanUsername: string, cleanEmail: string): FieldErrors => {
    const errors: FieldErrors = {};
    if (
      mode === "register" &&
      (cleanUsername.length < USERNAME_MIN_LENGTH ||
        cleanUsername.length > USERNAME_MAX_LENGTH)
    )
      errors.username = t("login.err_username_length", USERNAME_LIMITS);
    if (!EMAIL_SHAPE.test(cleanEmail))
      errors.email = t("login.err_email_invalid");
    if (mode === "register" && password.length < PASSWORD_MIN_LENGTH)
      errors.password = t("login.err_too_short");
    if (mode === "login" && !password)
      errors.password = t("login.err_password_required");
    return errors;
  };

  const showApiError = (e: unknown) => {
    const status = apiErrorStatus(e);
    if (status === 409) {
      if (apiErrorField(e) === "username")
        setFieldErrors({ username: t("login.err_username_used") });
      else setFieldErrors({ email: t("login.err_used") });
    } else if (status === 401) setError(t("login.err_credentials"));
    else if (status === 400) setError(t("login.err_invalid"));
    else if (status === 429) setError(t("login.err_rate_limit"));
    else if (status === undefined) setError(t("login.err_network"));
    else setError(t("login.err_generic"));
  };

  const register = async (cleanUsername: string, cleanEmail: string) => {
    await authService.register(cleanUsername, cleanEmail, password);
    try {
      await authService.login(cleanEmail, password);
    } catch {
      // Le compte existe : il ne reste qu'à se connecter à la main
      switchMode("login");
      setSuccess(t("login.success_created"));
      return;
    }
    navigate("/");
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    clearMessages();
    const cleanUsername = username.trim();
    const cleanEmail = email.trim();
    const errors = validate(cleanUsername, cleanEmail);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "register") {
        await register(cleanUsername, cleanEmail);
      } else if (mode === "login") {
        await authService.login(cleanEmail, password, rememberMe);
        navigate("/");
      } else {
        await api.post("/auth/forgot-password", { email: cleanEmail });
        setSuccess(t("login.success_reset"));
      }
    } catch (e) {
      showApiError(e);
    } finally {
      setSubmitting(false);
    }
  };

  const subtitles: Record<Mode, string> = {
    login: t("login.subtitle_login"),
    register: t("login.subtitle_register"),
    forgot: t("login.subtitle_forgot"),
  };

  const btnLabels: Record<Mode, string> = {
    login: t("login.btn_login"),
    register: t("login.btn_register"),
    forgot: t("login.btn_forgot"),
  };

  const loadingLabels: Record<Mode, string> = {
    login: t("login.btn_login_loading"),
    register: t("login.btn_register_loading"),
    forgot: t("login.btn_forgot_loading"),
  };

  return (
    <div className="login-page">
      <div className="login-bubble login-bubble--1" />
      <div className="login-bubble login-bubble--2" />
      <div className="login-bubble login-bubble--3" />
      <div className="login-card">
        {/* ── Sélecteur de langue ── */}
        <div className="login-lang-select">
          {LANGS.map((lang) => (
            <Button
              key={lang.code}
              variant="ghost-bordeaux"
              size="sm"
              active={i18n.language.startsWith(lang.code)}
              onClick={() => i18n.changeLanguage(lang.code)}
            >
              {lang.flag}
            </Button>
          ))}
          <div className="login-sound">
            <SoundButton />
          </div>
        </div>

        <div className="login-header">
          <h1 className="login-logo">{t("login.title")}</h1>
          <p className="login-subtitle">{subtitles[mode]}</p>
        </div>

        {error && (
          <div className="login-message login-message--error" role="alert">
            <IconAlert size={18} /> {error}
          </div>
        )}
        {success && (
          <div className="login-message login-message--success" role="status">
            <IconCheck size={18} /> {success}
          </div>
        )}

        {/* noValidate : nos messages, dans la langue du jeu, pas ceux du navigateur */}
        <form className="login-form" onSubmit={handleSubmit} noValidate>
          {mode === "register" && (
            <FormField
              id="login-username"
              label={t("login.username")}
              error={fieldErrors.username}
              aside={
                <span className="login-hint">
                  {t("login.username_hint", USERNAME_LIMITS)}
                </span>
              }
            >
              <input
                id="login-username"
                className="login-input"
                type="text"
                autoComplete="username"
                maxLength={USERNAME_MAX_LENGTH}
                placeholder={t("login.username_placeholder")}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                {...errorProps("login-username", fieldErrors.username)}
              />
            </FormField>
          )}

          <FormField
            id="login-email"
            label={t("login.email")}
            error={fieldErrors.email}
          >
            <input
              id="login-email"
              className="login-input"
              type="email"
              autoComplete="email"
              placeholder={t("login.email_placeholder")}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              {...errorProps("login-email", fieldErrors.email)}
            />
          </FormField>

          {mode !== "forgot" && (
            <FormField
              id="login-password"
              label={t("login.password")}
              error={fieldErrors.password}
              aside={
                mode === "login" && (
                  <button
                    type="button"
                    className="login-link login-link--sm"
                    onClick={() => switchMode("forgot")}
                  >
                    {t("login.forgot_link")}
                  </button>
                )
              }
            >
              <div className="login-password">
                <input
                  id="login-password"
                  className="login-input login-input--password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={
                    mode === "register" ? "new-password" : "current-password"
                  }
                  placeholder={t(
                    mode === "register"
                      ? "login.password_placeholder"
                      : "login.login_password_placeholder",
                  )}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  {...errorProps("login-password", fieldErrors.password)}
                />
                <button
                  type="button"
                  className="login-password-toggle"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={t(
                    showPassword
                      ? "login.hide_password"
                      : "login.show_password",
                  )}
                  aria-pressed={showPassword}
                >
                  {showPassword ? (
                    <IconEyeOff size={20} />
                  ) : (
                    <IconEye size={20} />
                  )}
                </button>
              </div>
            </FormField>
          )}

          {mode === "login" && (
            <div className="login-field login-field--checkbox">
              <input
                type="checkbox"
                id="rememberMe"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
              />
              <label htmlFor="rememberMe" className="login-label">
                {t("login.remember")}
              </label>
            </div>
          )}

          <Button
            type="submit"
            size="lg"
            fullWidth
            className="login-btn"
            disabled={submitting}
          >
            {(submitting ? loadingLabels : btnLabels)[mode]}
          </Button>
        </form>

        {mode === "login" ? (
          <div className="login-signup">
            <span className="login-switch__text">{t("login.no_account")}</span>
            <Button
              variant="ghost-bordeaux"
              size="lg"
              fullWidth
              onClick={() => switchMode("register")}
            >
              {t("login.sign_up")}
            </Button>
          </div>
        ) : (
          <div className="login-switch">
            <span className="login-switch__text">
              {t(mode === "forgot" ? "login.remember_it" : "login.has_account")}
            </span>
            <button
              type="button"
              className="login-link"
              onClick={() => switchMode("login")}
            >
              {t("login.sign_in")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default Login;
