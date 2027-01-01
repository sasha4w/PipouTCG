import { afterEach, describe, expect, it, vi } from "vitest";
import { clearApiCache } from "./clearApiCache";

describe("clearApiCache", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("vide le cache des réponses d'API du service worker", async () => {
    const remove = vi.fn(() => Promise.resolve(true));
    vi.stubGlobal("caches", { delete: remove });
    await clearApiCache();
    expect(remove).toHaveBeenCalledWith("api-cache");
  });

  it("un échec ne bloque pas la suite", async () => {
    vi.stubGlobal("caches", {
      delete: () => Promise.reject(new Error("SecurityError")),
    });
    await expect(clearApiCache()).resolves.toBeUndefined();
  });

  it("sans Cache Storage (navigateur ancien, http), ne fait rien", async () => {
    vi.stubGlobal("caches", undefined);
    await expect(clearApiCache()).resolves.toBeUndefined();
  });
});
