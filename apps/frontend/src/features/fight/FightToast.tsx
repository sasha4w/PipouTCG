import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";
import type { FightToast as FightToastMessage } from "./useFightConnection";
import type { FightRedirectState } from "./resumeRedirect";
import "./FightPage.css";

/** Le temps de lire deux phrases, plateau déjà affiché. */
const RESUMED_NOTICE_MS = 7000;

/**
 * Message bref d'un écran de combat. À l'arrivée par une redirection de reprise
 * (`RESUME_REDIRECT`), il explique d'abord pourquoi cet écran s'est ouvert à la
 * place de celui demandé ; une erreur de jeu passe toujours devant.
 */
export default function FightToast({
  toast,
}: {
  toast: FightToastMessage | null;
}) {
  const { t } = useTranslation();
  const location = useLocation();
  const [resumed, setResumed] = useState(
    () =>
      (location.state as FightRedirectState | null)?.resumedElsewhere === true,
  );
  useEffect(() => {
    if (!resumed) return;
    const timer = setTimeout(() => setResumed(false), RESUMED_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [resumed]);

  if (resumed && toast?.type !== "err")
    return (
      <div className="fp-toast fp-toast--info" role="status">
        {t("fight.toast.resumedElsewhere")}
      </div>
    );
  if (!toast) return null;
  return (
    <div className={`fp-toast fp-toast--${toast.type}`} role="status">
      {toast.msg}
    </div>
  );
}
