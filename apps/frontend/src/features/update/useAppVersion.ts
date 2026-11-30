import { useEffect, useState } from "react";
import type { VersionResponse } from "@pipou/shared";
import { BUILD_ID } from "./buildId";
import { CHECK_VERSION_EVENT } from "./versionEvents";

const CHECK_INTERVAL_MS = 5 * 60 * 1000;

/** Commit publié à cette adresse, ou `null` s'il est inconnu. */
async function fetchSha(url: string): Promise<string | null> {
  try {
    // fetch nu : une vérification ratée ne doit ni réessayer ni déconnecter
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) return null;
    const { sha } = (await response.json()) as Partial<VersionResponse>;
    return typeof sha === "string" && sha !== "dev" ? sha : null;
  } catch {
    return null;
  }
}

/**
 * Vrai dès qu'un nouveau front ou un nouveau back est déployé.
 * Le front se compare au commit compilé dans la page, le back au premier
 * commit vu depuis l'ouverture.
 */
export function useAppVersion() {
  const [updateAvailable, setUpdateAvailable] = useState(false);

  useEffect(() => {
    let backBaseline: string | null = null;
    let stopped = false;

    const check = async () => {
      const [front, back] = await Promise.all([
        BUILD_ID === "dev" ? null : fetchSha("/version.json"),
        fetchSha(`${import.meta.env.VITE_API_URL}/version`),
      ]);
      if (stopped) return;
      backBaseline ??= back;
      const frontChanged = front !== null && front !== BUILD_ID;
      const backChanged = back !== null && back !== backBaseline;
      if (frontChanged || backChanged) setUpdateAvailable(true);
    };

    const onRequest = () => void check();
    const onVisible = () => {
      if (document.visibilityState === "visible") onRequest();
    };

    onRequest();
    const timer = setInterval(onRequest, CHECK_INTERVAL_MS);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener(CHECK_VERSION_EVENT, onRequest);

    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener(CHECK_VERSION_EVENT, onRequest);
    };
  }, []);

  return updateAvailable;
}
