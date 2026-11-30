import { afterEach, describe, expect, it, vi } from "vitest";
import { hardReload } from "./hardReload";

describe("hardReload", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("désinscrit le service worker, vide les caches puis recharge", async () => {
    const unregister = vi.fn(async () => true);
    const remove = vi.fn(async () => true);
    const reload = vi.fn();
    vi.stubGlobal("navigator", {
      serviceWorker: { getRegistrations: async () => [{ unregister }] },
    });
    vi.stubGlobal("caches", { keys: async () => ["a", "b"], delete: remove });
    vi.stubGlobal("location", { reload });

    await hardReload();

    expect(unregister).toHaveBeenCalledOnce();
    expect(remove).toHaveBeenCalledTimes(2);
    expect(reload).toHaveBeenCalledOnce();
  });

  it("recharge même si le nettoyage échoue", async () => {
    const reload = vi.fn();
    vi.stubGlobal("navigator", {
      serviceWorker: {
        getRegistrations: async () => {
          throw new Error("bloqué");
        },
      },
    });
    vi.stubGlobal("location", { reload });

    await hardReload();

    expect(reload).toHaveBeenCalledOnce();
  });
});
