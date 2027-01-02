import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { battleMusic } from "./battleMusic";

const sound = vi.hoisted(() => ({
  bgmVolume01: vi.fn(() => 0.4),
  onVolumeChange: vi.fn(),
  duckTheme: vi.fn(),
  resumeTheme: vi.fn(),
}));
vi.mock("../../services/sound.service", () => ({ soundService: sound }));

const param = () => ({ value: 0, setTargetAtTime: vi.fn() });
const node = () => ({
  connect: vi.fn((next: unknown) => next),
  disconnect: vi.fn(),
});
type Source = ReturnType<typeof makeSource>;
const makeSource = () => ({
  ...node(),
  buffer: null,
  loop: false,
  loopStart: 0,
  loopEnd: 0,
  playbackRate: param(),
  start: vi.fn(),
  stop: vi.fn(),
});

let sources: Source[];
let gains: { gain: ReturnType<typeof param> }[];
const resume = vi.fn(async () => {});
const fetchMock = vi.fn<[string, RequestInit], Promise<Partial<Response>>>();
const unsubscribe = vi.fn();

/** 1 s à 1000 Hz, avec 30 ms de silence au début et 10 ms à la fin. */
function track() {
  const data = new Float32Array(1000).fill(0.5);
  data.fill(0, 0, 30);
  data.fill(0, 990);
  return {
    length: 1000,
    sampleRate: 1000,
    duration: 1,
    numberOfChannels: 1,
    getChannelData: () => data,
  };
}

class FakeContext {
  currentTime = 0;
  sampleRate = 1000;
  destination = {};
  resume = resume;
  suspend = vi.fn(() => Promise.resolve());
  decodeAudioData = vi.fn(async () => track());
  createBuffer = (_c: number, length: number) => ({
    getChannelData: () => new Float32Array(length),
  });
  createBufferSource = () => {
    const s = makeSource();
    sources.push(s);
    return s;
  };
  createGain = () => {
    const g = { ...node(), gain: param() };
    gains.push(g);
    return g;
  };
  createBiquadFilter = () => ({
    ...node(),
    type: "",
    frequency: param(),
    gain: param(),
  });
}

const flush = () => vi.advanceTimersByTimeAsync(0);
let current: typeof battleMusic;
const load = async () => {
  vi.resetModules();
  current = (await import("./battleMusic")).battleMusic;
  return current;
};

describe("battleMusic", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    sources = [];
    gains = [];
    sound.onVolumeChange.mockReturnValue(unsubscribe);
    fetchMock.mockResolvedValue({
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(8),
    });
    vi.stubGlobal("AudioContext", FakeContext);
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    // Retire les écouteurs posés sur `window`
    current.stop();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("boucle le morceau sans les silences du mp3, puis baisse le thème", async () => {
    const music = await load();
    music.start();
    expect(sound.duckTheme).not.toHaveBeenCalled();
    await flush();
    const [song] = sources;
    expect(song.loop).toBe(true);
    expect(song.loopStart).toBeCloseTo(0.03);
    expect(song.loopEnd).toBeCloseTo(0.99);
    expect(song.start).toHaveBeenCalledTimes(1);
    expect(sound.duckTheme).toHaveBeenCalledTimes(1);
  });

  it("change d'intensité sans redémarrer le morceau", async () => {
    const music = await load();
    music.start();
    await flush();
    const count = sources.length;
    music.setIntensity("danger");
    expect(sources[0].playbackRate.setTargetAtTime).toHaveBeenLastCalledWith(
      1.06,
      0,
      expect.any(Number),
    );
    expect(sources).toHaveLength(count);
  });

  it("démarre directement au niveau courant (reconnexion)", async () => {
    const music = await load();
    music.setIntensity("triumph");
    music.start();
    await flush();
    expect(sources[0].playbackRate.value).toBe(1.06);
  });

  it("suit les réglages de volume", async () => {
    const music = await load();
    music.start();
    await flush();
    sound.bgmVolume01.mockReturnValueOnce(0);
    sound.onVolumeChange.mock.calls[0][0]();
    expect(
      gains.some((g) => g.gain.setTargetAtTime.mock.lastCall?.[0] === 0),
    ).toBe(true);
  });

  it("s'arrête et rend la main au thème", async () => {
    const music = await load();
    music.start();
    await flush();
    music.stop();
    expect(sound.resumeTheme).toHaveBeenCalledTimes(1);
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    await vi.runAllTimersAsync();
    for (const s of sources) {
      expect(s.stop).toHaveBeenCalled();
      expect(s.disconnect).toHaveBeenCalled();
    }
  });

  it("quitter pendant le chargement ne lance rien", async () => {
    const music = await load();
    music.start();
    const { signal } = fetchMock.mock.calls[0][1];
    music.stop();
    expect(signal?.aborted).toBe(true);
    await vi.runAllTimersAsync();
    expect(sources).toHaveLength(0);
    expect(sound.duckTheme).not.toHaveBeenCalled();
  });

  it("arrêt puis relance immédiats (StrictMode) : un seul morceau", async () => {
    const music = await load();
    music.start();
    music.stop();
    music.start();
    await vi.runAllTimersAsync();
    expect(sound.duckTheme).toHaveBeenCalledTimes(1);
  });

  it("laisse le thème si le chargement échoue", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 404 });
    const music = await load();
    music.start();
    await flush();
    expect(sources).toHaveLength(0);
    expect(sound.duckTheme).not.toHaveBeenCalled();
    expect(() => music.stop()).not.toThrow();
  });

  it("ne fait rien sans Web Audio", async () => {
    vi.stubGlobal("AudioContext", undefined);
    const music = await load();
    music.start();
    await flush();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("débloque le son à la première interaction", async () => {
    const music = await load();
    music.start();
    await flush();
    const before = resume.mock.calls.length;
    window.dispatchEvent(new Event("click"));
    expect(resume.mock.calls.length).toBe(before + 1);
    music.stop();
    window.dispatchEvent(new Event("click"));
    expect(resume.mock.calls.length).toBe(before + 1);
  });
});
