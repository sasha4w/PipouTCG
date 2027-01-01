import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const howl = vi.hoisted(() => ({
  play: vi.fn(),
  pause: vi.fn(),
  once: vi.fn<[string, () => void], void>(),
  playing: vi.fn(() => false),
  fade: vi.fn(),
  volume: vi.fn(() => 0.4),
}));
vi.mock("howler", () => ({
  Howl: vi.fn(function () {
    return howl;
  }),
  Howler: { volume: vi.fn() },
}));

async function load() {
  vi.resetModules();
  return (await import("./sound.service")).soundService;
}

describe("soundService : thème principal pendant un combat", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    vi.clearAllMocks();
    howl.playing.mockReturnValue(false);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("baisse le thème puis le met en pause", async () => {
    const service = await load();
    window.dispatchEvent(new Event("click"));
    service.duckTheme();
    expect(howl.fade).toHaveBeenCalledWith(0.4, 0, expect.any(Number));
    expect(howl.pause).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(howl.pause).toHaveBeenCalledTimes(1);
  });

  it("reprend le thème, sans pause tardive si le combat a été bref", async () => {
    const service = await load();
    window.dispatchEvent(new Event("click"));
    howl.play.mockClear();
    howl.playing.mockReturnValue(true);
    service.duckTheme();
    service.resumeTheme();
    vi.runAllTimers();
    expect(howl.pause).not.toHaveBeenCalled();
    expect(howl.play).not.toHaveBeenCalled();
    expect(howl.fade).toHaveBeenLastCalledWith(0.4, 0.4, expect.any(Number));
  });

  it("attend le début de la lecture pour remonter le volume", async () => {
    const service = await load();
    window.dispatchEvent(new Event("click"));
    service.duckTheme();
    vi.runAllTimers();
    howl.fade.mockClear();
    service.resumeTheme();
    expect(howl.fade).not.toHaveBeenCalled();
    const [event, onPlay] = howl.once.mock.calls[0];
    expect(event).toBe("play");
    onPlay();
    expect(howl.fade).toHaveBeenCalledWith(0.4, 0.4, expect.any(Number));
  });

  it("ne lance pas le thème si la première interaction a lieu en combat", async () => {
    const service = await load();
    service.duckTheme();
    window.dispatchEvent(new Event("click"));
    expect(howl.play).not.toHaveBeenCalled();
    service.resumeTheme();
    expect(howl.play).toHaveBeenCalledTimes(1);
  });

  it("garde le thème muet si le volume change en combat", async () => {
    const service = await load();
    service.duckTheme();
    service.setBgmVolume(1);
    expect(howl.volume).toHaveBeenLastCalledWith(0);
  });

  it("prévient les abonnés d'un changement de volume ou de mute", async () => {
    const service = await load();
    const listener = vi.fn();
    const unsubscribe = service.onVolumeChange(listener);
    service.setMasterVolume(1);
    expect(service.bgmVolume01()).toBe(0.5);
    service.toggleBgmMute();
    expect(service.bgmVolume01()).toBe(0);
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    service.toggleMute();
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
