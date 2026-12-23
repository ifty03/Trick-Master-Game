// Quick emotes during play. Preset only (the server refuses anything else).
import { tableSocket } from "@/lib/socket";
import type { VoiceLine } from "@/lib/voiceLines";

export const EMOTES = [
  { id: "fire", char: "🔥", label: "On fire", voice: "emoteFire" },
  { id: "laugh", char: "😂", label: "Haha", voice: "emoteLaugh" },
  { id: "cry", char: "😭", label: "Crying", voice: "emoteCry" },
  { id: "clown", char: "🤡", label: "Clown", voice: "emoteClown" },
  { id: "clap", char: "👏", label: "Well played", voice: "emoteClap" },
  { id: "angry", char: "😡", label: "Angry", voice: "emoteAngry" },
  { id: "think", char: "🤔", label: "Hmm", voice: "emoteThink" },
  { id: "pray", char: "🙏", label: "Please", voice: "emotePray" },
] as const satisfies readonly { id: string; char: string; label: string; voice: VoiceLine }[];

export type EmoteId = (typeof EMOTES)[number]["id"];
export const emoteOf = (id?: string) => EMOTES.find((e) => e.id === id);

type Ack = { ok: boolean; reason?: string };
export function sendEmote(emote: EmoteId, roomId?: string): Promise<Ack> {
  return new Promise((resolve) => {
    const s = tableSocket(roomId);
    if (!s?.connected) return resolve({ ok: false, reason: "Offline" });
    s.timeout(4000).emit("emote", { emote }, (err: unknown, res: Ack) => resolve(err ? { ok: false, reason: "No answer" } : res));
  });
}
