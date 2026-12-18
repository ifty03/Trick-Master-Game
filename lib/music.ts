// Background music: a quiet tabla-and-sitar loop (assets/sounds/music.wav,
// made by scripts/generate-sounds.js). Off by default; switched in Settings.
// Plays only while the app is in front.
import { AppState, type AppStateStatus } from "react-native";
import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import { musicPref } from "@/lib/prefs";

const VOLUME = 0.32;
let player: AudioPlayer | null = null;

function getPlayer(): AudioPlayer | null {
  if (!player) {
    try {
      player = createAudioPlayer(require("@/assets/sounds/music.wav"));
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
export function startMusic(): () => void {
  update();
  const offPref = musicPref.subscribe(() => update());
  const sub = AppState.addEventListener("change", update);
  return () => {
    offPref();
    sub.remove();
    player?.pause();
  };
}
