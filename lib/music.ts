// Background music: a quiet loop from assets/sounds/real/music.* (see scripts/build-sounds.js;
// none is in the app yet, the Settings switch is hidden). Off by default.
// Plays only while the app is in front.
import { AppState, type AppStateStatus } from "react-native";
import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import { musicPref } from "@/lib/prefs";
import { MUSIC_FILE } from "@/lib/soundSources";

const VOLUME = 0.32;
let player: AudioPlayer | null = null;

function getPlayer(): AudioPlayer | null {
  if (MUSIC_FILE == null) return null; // no real music in the app: stay silent
  if (!player) {
    try {
      player = createAudioPlayer(MUSIC_FILE);
      player.loop = true;
      player.volume = VOLUME;
    } catch {
      return null; // audio unavailable: stay silent
    }
  }
  return player;
}

function update(appState: AppStateStatus = AppState.currentState) {
  const want = musicPref.get() && appState === "active";
  if (want) getPlayer()?.play();
  else player?.pause();
}

/** Lower the music for a moment, e.g. under a voice line. */
export function duckMusic(ms = 1800) {
  if (!player || !musicPref.get()) return;
  player.volume = VOLUME * 0.35;
  setTimeout(() => {
    if (player) player.volume = VOLUME;
  }, ms);
}

/** Start following the Settings switch and the app's foreground state. Returns a stop function. */
/** True when the app has a real music track (otherwise the Music switch is hidden). */
export const HAS_MUSIC = MUSIC_FILE != null;

/** Screens that want music right now: it stops when the last one closes. */
let wanted = 0;

export function startMusic(): () => void {
  wanted += 1;
  update();
  const offPref = musicPref.subscribe(() => update());
  const sub = AppState.addEventListener("change", update);
  return () => {
    offPref();
    sub.remove();
    wanted -= 1;
    if (wanted === 0) player?.pause();
  };
}
