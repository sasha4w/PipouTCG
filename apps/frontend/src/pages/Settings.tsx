import { useState } from "react";
import { useTranslation } from "react-i18next";
import { authService } from "../services/auth.service";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import SoundSettings from "../components/SoundSettings";
import AnimationSettings from "../components/AnimationSettings";
import Button from "../components/Button";
import ChangePasswordForm from "../features/account/ChangePasswordForm";
import DeleteAccountDialog from "../features/account/DeleteAccountDialog";
import { clearApiCache } from "../features/account/clearApiCache";
import { IconTrash } from "../components/Icons";
import { apiErrorStatus } from "../utils/errors";
import i18n from "../i18n";
import "./Settings.css";

const LANGS = [
  { code: "fr", label: "Français" },
  { code: "en", label: "English" },
  { code: "ko", label: "한국어" },
];

interface SectionProps {
  label: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}

function Section({ label, children, defaultOpen = false }: SectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="settings-section">
      <button
        type="button"
        className="settings-section__header"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span className="settings-section__label">{label}</span>
        <span
          className={`settings-section__toggle${open ? " settings-section__toggle--open" : ""}`}
        >
          +
        </span>
      </button>
      {open && <div className="settings-section__body">{children}</div>}
    </div>
  );
}

const Settings = () => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [deleting, setDeleting] = useState(false);
  const deletion = useMutation({
    mutationFn: (password: string) => authService.deleteAccount(password),
    onSuccess: async () => {
      queryClient.clear();
      await clearApiCache();
      window.location.href = "/login?deleted=1";
    },
  });
  const deletionErrorStatus = deletion.isError
    ? (apiErrorStatus(deletion.error) ?? 0)
    : null;

  const handleLogout = async () => {
    try {
      // 1. On tente de prévenir le serveur (pour supprimer le cookie)
      // On ajoute un .catch() vide pour ignorer l'erreur "Aborted" si elle arrive
      await authService.logout().catch(() => {});
    } catch (err) {
      console.error("Erreur déconnexion", err);
    } finally {
      // 2. ON NETTOIE TOUT
      queryClient.clear(); // Indispensable pour éviter que le Header crash

      // 3. ON REDIRIGE (C'est le seul endroit où on le fait)
      window.location.href = "/login";
    }
  };
  return (
    <div className="settings-page">
      <h1 className="settings-page__title">{t("settings.title")}</h1>

      <Section label={t("settings.audio")} defaultOpen>
        <SoundSettings />
      </Section>

      <Section label={t("settings.animations")}>
        <AnimationSettings />
      </Section>

      <div className="settings-section">
        <div className="settings-lang">
          <span className="settings-lang__label">{t("settings.language")}</span>
          <select
            className="settings-lang__select"
            value={i18n.language.split("-")[0]}
            onChange={(e) => i18n.changeLanguage(e.target.value)}
          >
            {LANGS.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <Section label={t("settings.account.title")}>
        <ChangePasswordForm />
      </Section>

      <Button
        variant="danger"
        size="lg"
        fullWidth
        className="settings-logout"
        onClick={handleLogout}
      >
        {t("settings.logout")}
      </Button>

      <div className="settings-section settings-danger">
        <span className="settings-danger__label">{t("settings.danger_zone")}</span>
        <Button
          variant="danger"
          fullWidth
          onClick={() => {
            deletion.reset();
            setDeleting(true);
          }}
        >
          <IconTrash size={18} color="currentColor" />
          {t("settings.delete_account")}
        </Button>
      </div>

      {deleting && (
        <DeleteAccountDialog
          pending={deletion.isPending}
          errorStatus={deletionErrorStatus}
          onConfirm={(password) => deletion.mutate(password)}
          onCancel={() => setDeleting(false)}
        />
      )}
    </div>
  );
};

export default Settings;
