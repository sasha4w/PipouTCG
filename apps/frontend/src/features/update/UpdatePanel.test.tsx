import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../i18n";
import UpdatePanel from "./UpdatePanel";
import { useFightLock } from "./fightLock";
import { hardReload } from "./hardReload";
import { CHECK_VERSION_EVENT } from "./versionEvents";

vi.mock("./buildId", () => ({ BUILD_ID: "front-1" }));
vi.mock("./hardReload", () => ({ hardReload: vi.fn() }));

let frontSha = "front-1";
let backSha = "back-1";

function Fight() {
  useFightLock();
  return null;
}

/** Laisse les requêtes de version se terminer. */
const flush = () => act(() => vi.advanceTimersByTimeAsync(0));

const recheck = async () => {
  window.dispatchEvent(new Event(CHECK_VERSION_EVENT));
  await flush();
};

describe("UpdatePanel", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    frontSha = "front-1";
    backSha = "back-1";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => ({
        ok: true,
        json: async () => ({
          sha: url.includes("version.json") ? frontSha : backSha,
        }),
      })),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("reste caché tant que rien n'est redéployé", async () => {
    render(<UpdatePanel />);
    await flush();
    await recheck();

    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("s'affiche quand le front est redéployé", async () => {
    render(<UpdatePanel />);
    await flush();
    frontSha = "front-2";
    await recheck();

    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });

  it("s'affiche quand le back est redéployé", async () => {
    render(<UpdatePanel />);
    await flush();
    backSha = "back-2";
    await recheck();

    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });

  it("revérifie toutes les 5 minutes", async () => {
    render(<UpdatePanel />);
    await flush();
    backSha = "back-2";
    await act(() => vi.advanceTimersByTimeAsync(5 * 60 * 1000));

    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });

  it("ignore une API injoignable ou une réponse illisible", async () => {
    render(<UpdatePanel />);
    await flush();
    vi.mocked(fetch).mockRejectedValue(new Error("offline"));
    await recheck();
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: async () => ({}),
    } as Response);
    await recheck();

    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("attend la fin du combat", async () => {
    const screenWith = (fighting: boolean) => (
      <>
        {fighting && <Fight />}
        <UpdatePanel />
      </>
    );
    const view = render(screenWith(true));
    await flush();
    backSha = "back-2";
    await recheck();
    expect(screen.queryByRole("alertdialog")).toBeNull();

    view.rerender(screenWith(false));

    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });

  it("recharge en dur au clic", async () => {
    render(<UpdatePanel />);
    await flush();
    backSha = "back-2";
    await recheck();
    fireEvent.click(screen.getByRole("button"));

    expect(hardReload).toHaveBeenCalledOnce();
  });
});
