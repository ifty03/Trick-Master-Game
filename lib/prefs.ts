// Small persisted app preferences (device-local). Each preference is a tiny
// store; usePref subscribes a component so every screen updates together.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

export interface Pref<T> {
  get: () => T;
  set: (v: T) => void;
  subscribe: (l: () => void) => () => void;
  /** Settles once the saved value has been read; before that, get() is the default. */
  ready: Promise<void>;
}

function createPref<T>(key: string, initial: T): Pref<T> {
  let value = initial;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());

  const ready = AsyncStorage.getItem(key)
    .then((raw) => {
      if (raw === null) return;
      value = JSON.parse(raw) as T;
      emit();
    })
    .catch(() => {});

  return {
    ready,
    get: () => value,
    set: (v: T) => {
      value = v;
      emit();
      AsyncStorage.setItem(key, JSON.stringify(v)).catch(() => {});
    },
    subscribe: (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
  };
}

/** Read and change a preference from a component. */
export function usePref<T>(pref: Pref<T>): [T, (v: T) => void] {
  const v = useSyncExternalStore(pref.subscribe, pref.get, pref.get);
  return [v, pref.set];
}

/** Calmer animations: no sheens, sweeps, flips or bursts. */
export const reduceMotionPref = createPref<boolean>("pref.reduceMotion", false);
/** Sound effects (Phase 3). Separate from the voice announcer. */
export const soundEffectsPref = createPref<boolean>("pref.soundEffects", true);
/** Announcer voice muted. */
export const voiceMutedPref = createPref<boolean>("pref.voiceMuted", false);
/** App language: English or Bangla. */
export const languagePref = createPref<"en" | "bn">("pref.language", "en");
/** The announcer's language, apart from the app's: Bangla is the default voice. */
export const announcerLanguagePref = createPref<"en" | "bn">("pref.announcerLanguage", "bn");
/** Your name at offline tables, where there is no account to take it from. */
export const offlineNamePref = createPref<string>("pref.offlineName", "");
/** Tells this phone apart from the others in nearby play. Made up on the phone, never sent online. */
export const deviceKeyPref = createPref<string>("pref.deviceKey", "");
/** How well the bots play in practice games: the last level picked. */
export type BotLevel = "easy" | "normal" | "hard";
export const botLevelPref = createPref<BotLevel>("pref.botLevel", "normal");
/** Show "safe / bold" bid suggestions from your hand while bidding. */
export const bidHintsPref = createPref<boolean>("pref.bidHints", true);
/** Soft tabla and sitar loop in the background. Off by default. */
/**
 * Speak a line with the phone's own voice when there is no recording for it.
 * Off by default: phone voices sound robotic and made the game feel cheap. The key
 * changed so earlier installs also start with it off.
 */
export const phoneVoicePref = createPref<boolean>("pref.phoneVoice.v2", false);
/** Finished (or skipped) the guided first game. */
export const tutorialDonePref = createPref<boolean>("pref.tutorialDone", false);
export const musicPref = createPref<boolean>("pref.music", false);
