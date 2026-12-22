// Sound effects. Every sound is preloaded into a small pool of players so rapid
// repeats (cards slapping down, deal flicks) can overlap instead of cutting off.
// Only real recordings play (assets/sounds/real/, see scripts/build-sounds.js);
// a sound without a file is silent, rather than a cheap synthesized tone.
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import { soundEffectsPref } from "@/lib/prefs";

import { SOUND_FILES } from "@/lib/soundSources";
import { SOUND_NAMES, type SoundName } from "@/lib/soundNames";

export { SOUND_NAMES, type SoundName };

/** True when at least one real sound file is in the app. */
export const HAS_SOUNDS = Object.keys(SOUND_FILES).length > 0;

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
    const file = SOUND_FILES[name];
    for (let i = 0; file != null && i < (POOL[name] ?? 1); i++) {
      try {
        pool.push(createAudioPlayer(file));
      } catch {
        // audio unavailable (e.g. a test environment): stay silent
      }
    }
    pools.set(name, pool);
  }
  return pool;
}

/** Load the sounds ahead of time so the first play has no delay. */
export function preloadSounds(names: readonly SoundName[] = SOUND_NAMES) {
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

/** Settles when the sound can start without a delay, or after `maxMs` at the latest. */
export async function soundReady(name: SoundName, maxMs: number) {
  const pool = poolFor(name);
  const until = Date.now() + maxMs;
  while (pool.some((p) => !p.isLoaded) && Date.now() < until) await new Promise((r) => setTimeout(r, 20));
}

/** Fade a sound out quickly, e.g. when its animation is skipped. */
export function fadeOutSound(name: SoundName) {
  const playing = (pools.get(name) ?? []).filter((p) => p.playing);
  [0.6, 0.35, 0.15, 0].forEach((share, i) =>
    setTimeout(() => {
      for (const p of playing) {
        try {
          p.volume = share;
          if (share === 0) p.pause();
        } catch {
          // already gone
        }
      }
    }, i * 45),
  );
}

/** Play the deal: one flick per card, quickly, as the hand fans in. */
export function playDeal(cards: number, spacingMs = 70) {
  for (let i = 0; i < Math.min(cards, 15); i++) playSound("deal", { delayMs: i * spacingMs, volume: 0.8 });
}
