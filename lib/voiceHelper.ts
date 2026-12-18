// The Bengali announcer. Plays a recorded clip when one exists for the line
// (Bangla first, then English), otherwise speaks it with the phone's voice:
// in Bengali when the phone has a Bengali voice, else in Banglish. The phone
// voice can be switched off in Settings, leaving only the recordings.
import * as Speech from "expo-speech";
import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import { phoneVoicePref, voiceMutedPref, usePref } from "@/lib/prefs";
import { fillLine, LINES, RECORDED_ONLY, type VoiceLine } from "@/lib/voiceLines";
import { CLIPS_BN, CLIPS_EN } from "@/lib/voiceClips";
import { duckMusic } from "@/lib/music";

// The mute setting used to live in SecureStore; carry it over once.
const OLD_KEY = "voice_feedback_muted";
AsyncStorage.getItem("pref.voiceMuted")
  .then(async (v) => {
    if (v !== null) return;
    const old = await SecureStore.getItemAsync(OLD_KEY).catch(() => null);
    if (old === "true") voiceMutedPref.set(true);
  })
  .catch(() => {});

let bengaliVoice: string | undefined;
let fallbackVoice: string | undefined;
let hasBengali = false;
let initPromise: Promise<void> | null = null;

export function initVoice() {
  if (!initPromise) {
    initPromise = (async () => {
      try {
        const voices = await Speech.getAvailableVoicesAsync();
        const bn = voices.filter((v) => v.language?.toLowerCase().startsWith("bn"));
        // Prefer Bangladesh Bengali, then any Bengali voice; enhanced quality first.
        const rank = (v: Speech.Voice) =>
          (v.language.toLowerCase().includes("bd") ? 2 : 0) + ((v.quality as string) === "Enhanced" || (v.quality as string) === "enhanced" ? 1 : 0);
        bn.sort((a, b) => rank(b) - rank(a));
        if (bn[0]) {
          hasBengali = true;
          bengaliVoice = bn[0].identifier;
        }
        // For Banglish, an Indian English voice pronounces it best.
        const en = voices.filter((v) => v.language?.startsWith("en"));
        fallbackVoice = (en.find((v) => v.language === "en-IN") ?? en.find((v) => /google|siri|enhanced/i.test(v.name)) ?? en[0])?.identifier;
      } catch {
        // use the system default voice
      }
    })();
  }
  return initPromise;
}
initVoice();

export function useVoiceSettings() {
  const [isMuted, setMuted] = usePref(voiceMutedPref);
  return { isMuted, setMuted };
}

export function isVoiceMuted() {
  return voiceMutedPref.get();
}

let clipPlayer: AudioPlayer | null = null;
let lastSaid: Partial<Record<VoiceLine, number>> = {};
const pick = <T,>(arr: T[], line: VoiceLine) => {
  // random, but never the same variant twice in a row
  let i = Math.floor(Math.random() * arr.length);
  if (arr.length > 1 && i === lastSaid[line]) i = (i + 1) % arr.length;
  lastSaid[line] = i;
  return { item: arr[i], index: i };
};

/** Say one of the announcer's lines. */
export async function say(line: VoiceLine, vars: Record<string, string | number> = {}) {
  if (voiceMutedPref.get()) return;

  const clips = CLIPS_BN[line]?.length ? CLIPS_BN[line] : CLIPS_EN[line];
  if (!clips?.length && (RECORDED_ONLY.has(line) || !phoneVoicePref.get())) return;
  duckMusic(); // keep the line clear over the background music

  if (clips?.length) {
    try {
      Speech.stop();
      clipPlayer?.remove();
      clipPlayer = createAudioPlayer(pick(clips, line).item);
      clipPlayer.play();
      return;
    } catch {
      // fall through to speech
    }
  }

  await initVoice();
  const set = LINES[line];
  const { index } = pick(hasBengali ? set.bn : set.roman, line);
  const text = fillLine((hasBengali ? set.bn : set.roman)[index], vars);
  Speech.stop();
  Speech.speak(text, {
    language: hasBengali ? "bn-BD" : undefined,
    voice: hasBengali ? bengaliVoice : fallbackVoice,
    rate: hasBengali ? 0.95 : 0.9,
    pitch: 1.05,
  });
}

/** Speak free text (kept for older call sites). */
export async function speakHumanLike(text: string) {
  if (voiceMutedPref.get()) return;
  await initVoice();
  Speech.stop();
  Speech.speak(text, { voice: fallbackVoice, rate: 0.92, pitch: 1.0 });
}
