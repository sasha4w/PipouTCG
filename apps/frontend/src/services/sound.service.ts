import { Howl, Howler } from "howler";

export type SfxName =
  | "select"
  | "confirm"
  | "cancel"
  | "openBooster"
  | "rarityCommon"
  | "rarityRare"
  | "rarityEpic"
  | "rarityLegendary"
  | "fightSummon1"
  | "fightSummon2"
  | "fightSummon3"
  | "fightSummon4"
  | "fightFreeze"
  | "fightLock"
  | "fightStun"
  | "fightTaunt"
  | "fightPiercing"
  | "fightImmune"
  | "fightShield"
  | "fightReflect"
  | "fightCharge"
  | "fightHatch"
  | "fightCountdown"
  | "fightEvolve"
  | "fightHeal";

const SFX_PATHS: Record<SfxName, string> = {
  select: "/sounds/sfx/select.mp3",
  confirm: "/sounds/sfx/confirm.mp3",
  cancel: "/sounds/sfx/cancel.mp3",
  openBooster: "/sounds/sfx/open-booster.mp3",
  rarityCommon: "/sounds/sfx/rarity-common.mp3",
  rarityRare: "/sounds/sfx/rarity-rare.mp3",
  rarityEpic: "/sounds/sfx/rarity-epic.mp3",
  rarityLegendary: "/sounds/sfx/rarity-legendary.mp3",
  fightSummon1: "/sounds/sfx/fight-summon-1.mp3",
  fightSummon2: "/sounds/sfx/fight-summon-2.mp3",
  fightSummon3: "/sounds/sfx/fight-summon-3.mp3",
  fightSummon4: "/sounds/sfx/fight-summon-4.mp3",
  fightFreeze: "/sounds/sfx/fight-freeze.mp3",
  fightLock: "/sounds/sfx/fight-lock.mp3",
  fightStun: "/sounds/sfx/fight-stun.mp3",
  fightTaunt: "/sounds/sfx/fight-taunt.mp3",
  fightPiercing: "/sounds/sfx/fight-piercing.mp3",
  fightImmune: "/sounds/sfx/fight-immune.mp3",
  fightShield: "/sounds/sfx/fight-shield.mp3",
  fightReflect: "/sounds/sfx/fight-reflect.mp3",
  fightCharge: "/sounds/sfx/fight-charge.mp3",
  fightHatch: "/sounds/sfx/fight-hatch.mp3",
  fightCountdown: "/sounds/sfx/fight-countdown.mp3",
  fightEvolve: "/sounds/sfx/fight-evolve.mp3",
  fightHeal: "/sounds/sfx/fight-heal.mp3",
};

const BGM_PATH = "/sounds/bgm/main-theme.mp3";

/** Durée des fondus du thème principal autour d'un combat (ms). */
const THEME_FADE_MS = 1000;

const LS_VOLUME_MASTER = "pipou_volume_master";
const LS_VOLUME_BGM = "pipou_volume_bgm";
const LS_VOLUME_SFX = "pipou_volume_sfx";
const LS_MUTED = "pipou_muted";
const LS_BGM_MUTED = "pipou_bgm_muted";
const LS_SFX_MUTED = "pipou_sfx_muted";

class SoundService {
  private bgm: Howl | null = null;
  private sfxCache: Partial<Record<SfxName, Howl>> = {};

  private _masterVolume: number;
  private _bgmVolume: number;
  private _sfxVolume: number;
  private _muted: boolean;
  private _bgmMuted: boolean;
  private _sfxMuted: boolean;
  private _bgmStarted = false;
  /** Une autre musique remplace le thème principal (combat). */
  private _themeDucked = false;
  private _themePauseTimer: ReturnType<typeof setTimeout> | undefined;
  private _volumeListeners = new Set<() => void>();

  constructor() {
    this._masterVolume = parseFloat(
      localStorage.getItem(LS_VOLUME_MASTER) ?? "0.8",
    );
    this._bgmVolume = parseFloat(localStorage.getItem(LS_VOLUME_BGM) ?? "0.5");
    this._sfxVolume = parseFloat(localStorage.getItem(LS_VOLUME_SFX) ?? "0.8");
    this._muted = localStorage.getItem(LS_MUTED) === "true";
    this._bgmMuted = localStorage.getItem(LS_BGM_MUTED) === "true";
    this._sfxMuted = localStorage.getItem(LS_SFX_MUTED) === "true";

    this._initBgm();
    this._listenForFirstInteraction();
  }

  private _initBgm() {
    this.bgm = new Howl({
      src: [BGM_PATH],
      loop: true,
      volume: this._bgmEffectiveVolume(),
      html5: true,
    });
  }

  private _listenForFirstInteraction() {
    const start = () => {
      if (!this._bgmStarted) {
        this._bgmStarted = true;
        if (!this._themeDucked) this.bgm?.play();
      }
      window.removeEventListener("click", start);
      window.removeEventListener("keydown", start);
      window.removeEventListener("touchstart", start);
    };
    window.addEventListener("click", start);
    window.addEventListener("keydown", start);
    window.addEventListener("touchstart", start);
  }

  private _bgmEffectiveVolume(): number {
    if (this._muted || this._bgmMuted) return 0;
    return this._masterVolume * this._bgmVolume;
  }

  private _sfxEffectiveVolume(): number {
    if (this._muted || this._sfxMuted) return 0;
    return this._masterVolume * this._sfxVolume;
  }

  /** Volume SFX effectif (0 si coupé), pour les sons synthétiques. */
  sfxVolume01(): number {
    return this._sfxEffectiveVolume();
  }

  /** Volume musique effectif (0 si coupée), pour les musiques jouées hors de ce service. */
  bgmVolume01(): number {
    return this._bgmEffectiveVolume();
  }

  /** Prévient à chaque changement de volume ou de mute ; renvoie le désabonnement. */
  onVolumeChange(listener: () => void): () => void {
    this._volumeListeners.add(listener);
    return () => {
      this._volumeListeners.delete(listener);
    };
  }

  /** Fond le thème principal puis le met en pause : une autre musique prend le relais. */
  duckTheme() {
    if (this._themeDucked) return;
    this._themeDucked = true;
    this.bgm?.fade(this.bgm.volume(), 0, THEME_FADE_MS);
    this._themePauseTimer = setTimeout(
      () => this.bgm?.pause(),
      THEME_FADE_MS + 100,
    );
  }

  /** Reprend le thème principal là où il s'était arrêté. */
  resumeTheme() {
    if (!this._themeDucked) return;
    this._themeDucked = false;
    clearTimeout(this._themePauseTimer);
    if (!this._bgmStarted || !this.bgm) return;
    if (this.bgm.playing()) {
      this._fadeThemeIn();
      return;
    }
    // Howler n'exécute jamais un `fade` demandé avant que la lecture ait démarré
    this.bgm.once("play", () => this._fadeThemeIn());
    this.bgm.play();
  }

  private _fadeThemeIn() {
    if (this._themeDucked || !this.bgm) return;
    this.bgm.fade(this.bgm.volume(), this._bgmEffectiveVolume(), THEME_FADE_MS);
  }

  private _getSfx(name: SfxName): Howl {
    if (!this.sfxCache[name]) {
      this.sfxCache[name] = new Howl({
        src: [SFX_PATHS[name]],
        volume: this._sfxEffectiveVolume(),
      });
    }
    return this.sfxCache[name]!;
  }

  play(name: SfxName) {
    if (this._muted || this._sfxMuted) return;
    this._getSfx(name).play();
  }

  // ── Getters ───────────────────────────────────────────────────────────────
  get masterVolume() {
    return this._masterVolume;
  }
  get bgmVolume() {
    return this._bgmVolume;
  }
  get sfxVolume() {
    return this._sfxVolume;
  }
  get muted() {
    return this._muted;
  }
  get bgmMuted() {
    return this._bgmMuted;
  }
  get sfxMuted() {
    return this._sfxMuted;
  }

  // ── Setters volume ────────────────────────────────────────────────────────
  setMasterVolume(v: number) {
    this._masterVolume = v;
    localStorage.setItem(LS_VOLUME_MASTER, String(v));
    this._applyVolumes();
  }

  setBgmVolume(v: number) {
    this._bgmVolume = v;
    localStorage.setItem(LS_VOLUME_BGM, String(v));
    this._applyVolumes();
  }

  setSfxVolume(v: number) {
    this._sfxVolume = v;
    localStorage.setItem(LS_VOLUME_SFX, String(v));
    this._applyVolumes();
  }

  // ── Toggles mute ──────────────────────────────────────────────────────────
  toggleMute() {
    this._muted = !this._muted;
    localStorage.setItem(LS_MUTED, String(this._muted));
    this._applyVolumes();
  }

  toggleBgmMute() {
    this._bgmMuted = !this._bgmMuted;
    localStorage.setItem(LS_BGM_MUTED, String(this._bgmMuted));
    this._applyVolumes();
  }

  toggleSfxMute() {
    this._sfxMuted = !this._sfxMuted;
    localStorage.setItem(LS_SFX_MUTED, String(this._sfxMuted));
    this._applyVolumes();
  }

  private _applyVolumes() {
    this.bgm?.volume(this._themeDucked ? 0 : this._bgmEffectiveVolume());
    Howler.volume(this._muted ? 0 : this._masterVolume);
    Object.values(this.sfxCache).forEach((sfx) =>
      sfx?.volume(this._sfxEffectiveVolume()),
    );
    this._volumeListeners.forEach((listener) => listener());
  }
}

export const soundService = new SoundService();
