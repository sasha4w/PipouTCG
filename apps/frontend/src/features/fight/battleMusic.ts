import { soundService } from "../../services/sound.service";
import type { BattleIntensity } from "./battleIntensity";

const TRACK_URL = "/sounds/bgm/battle.mp3";

interface Mix {
  /** Fréquence de coupure du passe-bas (Hz) : plus elle est basse, plus le son est étouffé. */
  cutoff: number;
  /** Renfort des basses et des aigus (dB). */
  bass: number;
  treble: number;
  level: number;
  /** Vitesse de lecture ; la hauteur du son suit. */
  rate: number;
  heartbeat: number;
}

const MIXES: Record<BattleIntensity, Mix> = {
  calm: { cutoff: 3500, bass: 0, treble: 0, level: 0.8, rate: 1, heartbeat: 0 },
  tense: {
    cutoff: 18000,
    bass: 0,
    treble: 0,
    level: 0.95,
    rate: 1.02,
    heartbeat: 0,
  },
  triumph: {
    cutoff: 20000,
    bass: 0,
    treble: 4,
    level: 0.95,
    rate: 1.06,
    heartbeat: 0,
  },
  danger: {
    cutoff: 2200,
    bass: 5,
    treble: 0,
    // Les basses renforcées montent déjà le volume perçu
    level: 0.7,
    rate: 1.06,
    heartbeat: 0.4,
  },
};

// `setTargetAtTime` atteint 95 % de la cible en 3 constantes de temps
const MIX_TIME = 0.5;
const FADE_TIME = 0.3;
const VOLUME_TIME = 0.05;
const STOP_DELAY_MS = 1200;

/** Silence maximal retiré à chaque bout du morceau (s) : bourrage de l'encodage mp3. */
const MAX_TRIM = 0.1;
const SILENCE = 0.005;

const UNLOCK_EVENTS = ["click", "keydown", "touchend"] as const;

interface Graph {
  apply(mix: Mix): void;
  setVolume(volume: number, time: number): void;
  dispose(): void;
}

interface Session {
  loading: AbortController;
  graph: Graph | null;
  unsubscribe: () => void;
}

let ctx: AudioContext | null = null;
let session: Session | null = null;
let intensity: BattleIntensity = "calm";

/**
 * Contexte propre à la musique : Howler suspend le sien quand aucun de ses sons
 * ne joue. Créé au premier combat, null si Web Audio est indisponible.
 */
function getContext(): AudioContext | null {
  if (ctx) return ctx;
  if (typeof AudioContext === "undefined") return null;
  try {
    ctx = new AudioContext();
  } catch {
    return null;
  }
  return ctx;
}

/** Le navigateur bloque le son avant une interaction (rechargement en plein combat). */
function unlock() {
  ctx?.resume().catch(() => {});
}

/** Bornes de la boucle, sans les silences des deux bouts. */
function loopBounds(track: AudioBuffer): { start: number; end: number } {
  const channels = Array.from({ length: track.numberOfChannels }, (_, i) =>
    track.getChannelData(i),
  );
  const silent = (i: number) => channels.every((c) => Math.abs(c[i]) < SILENCE);
  const max = Math.floor(MAX_TRIM * track.sampleRate);
  let start = 0;
  while (start < max && silent(start)) start += 1;
  let end = track.length;
  while (end > track.length - max && silent(end - 1)) end -= 1;
  return { start: start / track.sampleRate, end: end / track.sampleRate };
}

/** Une seconde de battement de cœur : deux coups sourds, puis un silence. */
function heartbeatBuffer(c: AudioContext): AudioBuffer {
  const buffer = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const data = buffer.getChannelData(0);
  const thump = (at: number, peak: number) => {
    const from = Math.floor(at * c.sampleRate);
    const length = Math.floor(0.2 * c.sampleRate);
    for (let i = 0; i < length; i++) {
      const t = i / c.sampleRate;
      const attack = Math.min(1, t / 0.005);
      data[from + i] +=
        peak * attack * Math.exp(-t * 25) * Math.sin(2 * Math.PI * 60 * t);
    }
  };
  thump(0, 1);
  thump(0.28, 0.7);
  return buffer;
}

function createGraph(c: AudioContext, track: AudioBuffer, mix: Mix): Graph {
  const song = c.createBufferSource();
  song.buffer = track;
  song.loop = true;
  const { start, end } = loopBounds(track);
  song.loopStart = start;
  song.loopEnd = end;
  song.playbackRate.value = mix.rate;

  const cutoff = c.createBiquadFilter();
  cutoff.type = "lowpass";
  cutoff.frequency.value = mix.cutoff;
  const bass = c.createBiquadFilter();
  bass.type = "lowshelf";
  bass.frequency.value = 150;
  bass.gain.value = mix.bass;
  const treble = c.createBiquadFilter();
  treble.type = "highshelf";
  treble.frequency.value = 4000;
  treble.gain.value = mix.treble;
  const level = c.createGain();
  level.gain.value = mix.level;

  const heart = c.createBufferSource();
  heart.buffer = heartbeatBuffer(c);
  heart.loop = true;
  const heartLevel = c.createGain();
  heartLevel.gain.value = mix.heartbeat;

  const volume = c.createGain();
  volume.gain.value = 0;

  song.connect(cutoff);
  cutoff.connect(bass);
  bass.connect(treble);
  treble.connect(level);
  level.connect(volume);
  heart.connect(heartLevel);
  heartLevel.connect(volume);
  volume.connect(c.destination);
  song.start(0, start);
  heart.start();

  const glide = (param: AudioParam, target: number, time = MIX_TIME) =>
    param.setTargetAtTime(target, c.currentTime, time);

  return {
    apply(next) {
      glide(cutoff.frequency, next.cutoff);
      glide(bass.gain, next.bass);
      glide(treble.gain, next.treble);
      glide(level.gain, next.level);
      glide(song.playbackRate, next.rate);
      glide(heartLevel.gain, next.heartbeat);
    },
    setVolume: (value, time) => glide(volume.gain, value, time),
    dispose() {
      for (const source of [song, heart]) {
        source.stop();
        source.disconnect();
      }
      volume.disconnect();
    },
  };
}

async function load(c: AudioContext, current: Session) {
  try {
    const response = await fetch(TRACK_URL, { signal: current.loading.signal });
    if (!response.ok) return;
    const track = await c.decodeAudioData(await response.arrayBuffer());
    // Combat quitté pendant le chargement
    if (session !== current) return;
    const graph = createGraph(c, track, MIXES[intensity]);
    current.graph = graph;
    graph.setVolume(soundService.bgmVolume01(), FADE_TIME);
    current.unsubscribe = soundService.onVolumeChange(() =>
      graph.setVolume(soundService.bgmVolume01(), VOLUME_TIME),
    );
    soundService.duckTheme();
  } catch {
    // Réseau, décodage ou annulation : le thème principal continue
  }
}

/** Musique de combat : un seul morceau, dont l'ambiance suit la partie. */
export const battleMusic = {
  start() {
    if (session) return;
    const c = getContext();
    if (!c) return;
    session = {
      loading: new AbortController(),
      graph: null,
      unsubscribe: () => {},
    };
    unlock();
    UNLOCK_EVENTS.forEach((e) => window.addEventListener(e, unlock));
    void load(c, session);
  },

  setIntensity(next: BattleIntensity) {
    intensity = next;
    session?.graph?.apply(MIXES[next]);
  },

  stop() {
    if (!session) return;
    const { loading, graph, unsubscribe } = session;
    session = null;
    loading.abort();
    unsubscribe();
    UNLOCK_EVENTS.forEach((e) => window.removeEventListener(e, unlock));
    graph?.setVolume(0, FADE_TIME);
    if (graph) soundService.resumeTheme();
    setTimeout(() => {
      graph?.dispose();
      // Un autre combat a pu commencer entre-temps
      if (!session) ctx?.suspend().catch(() => {});
    }, STOP_DELAY_MS);
  },
};
