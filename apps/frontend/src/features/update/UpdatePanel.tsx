import { useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "../../components/Button";
import { IconRefresh } from "../../components/Icons";
import { useIsInFight } from "./fightLock";
import { hardReload } from "./hardReload";
import { useAppVersion } from "./useAppVersion";
import "./UpdatePanel.css";

/** Panneau bloquant après un déploiement ; attend la fin d'un combat. */
export default function UpdatePanel() {
  const { t } = useTranslation();
  const updateAvailable = useAppVersion();
  const inFight = useIsInFight();
  const [reloading, setReloading] = useState(false);

  if (!updateAvailable || inFight) return null;

  const reload = () => {
    setReloading(true);
    void hardReload();
  };

  return (
    <div className="update-panel">
      <div
        className="update-panel__box"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="update-panel-title"
        aria-describedby="update-panel-text"
      >
        <IconRefresh
          size={48}
          className={reloading ? "update-panel__spin" : undefined}
        />
        <h2 id="update-panel-title">{t("update.title")}</h2>
        <p id="update-panel-text">{t("update.message")}</p>
        <Button autoFocus fullWidth onClick={reload} disabled={reloading}>
          {t(reloading ? "update.reloading" : "update.button")}
        </Button>
      </div>
    </div>
  );
}
