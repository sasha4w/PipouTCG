/** Nom du cache Workbox des réponses d'API (vite.config.ts, runtimeCaching). */
const API_CACHE = "api-cache";

/**
 * Efface les réponses d'API gardées par le service worker (dont /users/me,
 * avec l'email) : après une suppression de compte, rien ne doit rester sur
 * l'appareil. Un échec n'empêche pas la suite.
 */
export async function clearApiCache(): Promise<void> {
  // Absent hors contexte sécurisé ou sur navigateur ancien
  const storage = globalThis.caches as CacheStorage | undefined;
  if (!storage) return;
  try {
    await storage.delete(API_CACHE);
  } catch {
    // Rien à faire : la redirection doit avoir lieu quand même.
  }
}
