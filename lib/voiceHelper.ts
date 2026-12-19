// The announcer. Speaks in the app's language: a recorded or neural-voice clip
// for the line (assets/voice/bn or en; the other language if that one has none).
// Without a clip it stays silent, unless the player turned on "Phone voice" in
// Settings, which uses the phone's own (robotic) speech.
import * as Speech from "expo-speech";
import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import { announcerLanguagePref, phoneVoicePref, voiceMutedPref, usePref } from "@/lib/prefs";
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

  // The announcer has its own language setting, apart from the app's.
  const english = announcerLanguagePref.get() === "en";
  const [first, second] = english ? [CLIPS_EN, CLIPS_BN] : [CLIPS_BN, CLIPS_EN];
  const clips = first[line]?.length ? first[line] : second[line];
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
  const variants = english ? set.en : hasBengali ? set.bn : set.roman;
  const text = fillLine(pick(variants, line).item, vars);
  Speech.stop();
  Speech.speak(text, {
    language: english ? undefined : hasBengali ? "bn-BD" : undefined,
    voice: english ? fallbackVoice : hasBengali ? bengaliVoice : fallbackVoice,
    rate: english || hasBengali ? 0.95 : 0.9,
    pitch: 1.05,
  });
}

/** Speak free text (kept for older call sites). */
export async function speakHumanLike(text: string) {
  // Free text can only be spoken by the phone's voice, so it follows that switch.
  if (voiceMutedPref.get() || !phoneVoicePref.get()) return;
  await initVoice();
  Speech.stop();
  Speech.speak(text, { voice: fallbackVoice, rate: 0.92, pitch: 1.0 });
}
