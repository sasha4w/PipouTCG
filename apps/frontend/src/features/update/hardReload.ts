/**
 * Équivalent d'un Ctrl+F5 pour la PWA : sans service worker ni cache, le
 * rechargement repart du réseau. La session (cookie, stockage) est conservée.
 */
export async function hardReload() {
  try {
    const registrations =
      (await navigator.serviceWorker?.getRegistrations()) ?? [];
    await Promise.all(registrations.map((r) => r.unregister()));
    if (typeof caches !== "undefined") {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
  } catch (error) {
    console.error("Nettoyage avant mise à jour impossible", error);
  } finally {
    location.reload();
  }
}
