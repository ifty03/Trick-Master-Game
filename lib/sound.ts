// Sound effects. Every sound is preloaded into a small pool of players so rapid
// repeats (cards slapping down, deal flicks) can overlap instead of cutting off.
// The files are synthesized by scripts/generate-sounds.js.
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import { soundEffectsPref } from "@/lib/prefs";

const SOURCES = {
  shuffle: require("@/assets/sounds/shuffle.wav"),
  deal: require("@/assets/sounds/deal.wav"),
  slap: require("@/assets/sounds/slap.wav"),
  seal: require("@/assets/sounds/seal.wav"),
  turn: require("@/assets/sounds/turn.wav"),
  tick: require("@/assets/sounds/tick.wav"),
  sweep: require("@/assets/sounds/sweep.wav"),
  coins: require("@/assets/sounds/coins.wav"),
  start: require("@/assets/sounds/start.wav"),
  chime: require("@/assets/sounds/chime.wav"),
  win: require("@/assets/sounds/win.wav"),
  miss: require("@/assets/sounds/miss.wav"),
  fanfare: require("@/assets/sounds/fanfare.wav"),
  chicken: require("@/assets/sounds/chicken.wav"),
  // roast moments
  slapHit: require("@/assets/sounds/slapHit.wav"),
  punch: require("@/assets/sounds/punch.wav"),
  chappal: require("@/assets/sounds/chappal.wav"),
  splat: require("@/assets/sounds/splat.wav"),
  egg: require("@/assets/sounds/egg.wav"),
  combo: require("@/assets/sounds/combo.wav"),
} as const;

export type SoundName = keyof typeof SOURCES;
export const SOUND_NAMES = Object.keys(SOURCES) as SoundName[];

/** Sounds that often fire in quick succession get more players. */
const POOL: Partial<Record<SoundName, number>> = {
  slap: 3, deal: 4, tick: 2, seal: 2, coins: 2,
  // roast hits get spam-tapped by the whole table
  slapHit: 4, punch: 3, chappal: 3, splat: 3, egg: 3,
};

const pools = new Map<SoundName, AudioPlayer[]>();
const cursor = new Map<SoundName, number>();
let modeSet = false;

function ensureMode() {
  if (modeSet) return;
  modeSet = true;
  // Game sounds respect the phone's silent switch and mix with the user's music.
  setAudioModeAsync({ playsInSilentMode: false, interruptionMode: "mixWithOthers", shouldPlayInBackground: false }).catch(() => {});
}

function poolFor(name: SoundName): AudioPlayer[] {
  let pool = pools.get(name);
  if (!pool) {
    pool = [];
    for (let i = 0; i < (POOL[name] ?? 1); i++) {
      try {
        pool.push(createAudioPlayer(SOURCES[name]));
      } catch {
        // audio unavailable (e.g. a test environment): stay silent
      }
    }
    pools.set(name, pool);
  }
  return pool;
}

/** Load the sounds ahead of time so the first play has no delay. */
export function preloadSounds(names: SoundName[] = SOUND_NAMES) {
  ensureMode();
  names.forEach(poolFor);
}

/**
 * Play a sound effect. Does nothing when sound effects are off in Settings.
 * `volume` is 0–1; `delayMs` schedules it to line up with an animation.
 */
export function playSound(name: SoundName, opts: { volume?: number; delayMs?: number } = {}) {
  if (!soundEffectsPref.get()) return;
  const go = () => {
    if (!soundEffectsPref.get()) return;
    ensureMode();
    const pool = poolFor(name);
    if (pool.length === 0) return;
    // Prefer an idle player; otherwise take the next one round-robin.
    let p = pool.find((pl) => !pl.playing);
    if (!p) {
      const k = ((cursor.get(name) ?? -1) + 1) % pool.length;
      cursor.set(name, k);
      p = pool[k];
    }
    try {
      p.volume = opts.volume ?? 1;
      p.seekTo(0).catch(() => {});
      p.play();
    } catch {
      // never let a sound break the game
    }
  };
  if (opts.delayMs) setTimeout(go, opts.delayMs);
  else go();
}

/** Play the deal: one flick per card, quickly, as the hand fans in. */
export function playDeal(cards: number, spacingMs = 70) {
  for (let i = 0; i < Math.min(cards, 15); i++) playSound("deal", { delayMs: i * spacingMs, volume: 0.8 });
}
