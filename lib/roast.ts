// Roast moments: the preset actions and nicknames (the server only accepts these
// ids), plus sending them. Everything here is friendly and preset: no free text.
import { tableSocket } from "@/lib/socket";
import type { SoundName } from "@/lib/sound";

export type RoastAction = "slap" | "punch" | "chappal" | "tomato" | "egg";

export const ROAST_ACTIONS: { type: RoastAction; emoji: string; label: string; bn: string; most: string; sound: SoundName }[] = [
  { type: "slap", emoji: "👋", label: "Thappor", bn: "থাপ্পড়", most: "Most slapped", sound: "slapHit" },
  { type: "punch", emoji: "👊", label: "Ghusi", bn: "ঘুষি", most: "Most punched", sound: "punch" },
  { type: "chappal", emoji: "🩴", label: "Chappal", bn: "চপ্পল", most: "Most chappal-ed", sound: "chappal" },
  { type: "tomato", emoji: "🍅", label: "Tomato", bn: "টমেটো", most: "Most tomatoed", sound: "splat" },
  { type: "egg", emoji: "🥚", label: "Dim", bn: "ডিম", most: "Most egged", sound: "egg" },
];

export const actionOf = (t: string) => ROAST_ACTIONS.find((a) => a.type === t);

export const NICKNAMES: { id: string; label: string; bn: string; hint: string }[] = [
  { id: "daak_raja", label: "Daak-er Raja", bn: "ডাকের রাজা", hint: "King of big bids" },
  { id: "bid_master_0", label: "Bid Master 0", bn: "বিড মাস্টার ০", hint: "Zero, every time" },
  { id: "golpo_shomrat", label: "Golpo Shomrat", bn: "গল্প সম্রাট", hint: "Emperor of tall tales" },
  { id: "taash_hero", label: "Card-er Hero", bn: "কার্ডের হিরো", hint: "Hero, in his own movie" },
  { id: "murgi_master", label: "Murgi Master", bn: "মুরগি মাস্টার", hint: "Chicken champion" },
  { id: "bhitu_bhai", label: "Bhitu Bhai", bn: "ভীতু ভাই", hint: "Scaredy bro" },
  { id: "kopal_kharap", label: "Kopal Kharap", bn: "কপাল খারাপ", hint: "Bad-luck forehead" },
  { id: "shunno_shaheb", label: "Shunno Shaheb", bn: "শূন্য সাহেব", hint: "Mister Zero" },
  { id: "pocha_taash", label: "Pocha Card", bn: "পচা কার্ড", hint: "Rotten cards" },
  { id: "chappal_champion", label: "Chappal Champion", bn: "চপ্পল চ্যাম্পিয়ন", hint: "Most chappals taken" },
  { id: "lal_batti", label: "Lal Batti", bn: "লাল বাতি", hint: "Red light, full stop" },
  { id: "fake_ostad", label: "Bhua Ostad", bn: "ভুয়া ওস্তাদ", hint: "Fake master" },
];

/** Given by the server to whoever declines a challenge. Not one you can pick. */
export const CHICKEN_NICKNAME = { id: "chicken", label: "🐔 Murgi", bn: "মুরগি", hint: "Challenged, and missed the bid" };

export const nicknameOf = (id?: string) => (id === CHICKEN_NICKNAME.id ? CHICKEN_NICKNAME : NICKNAMES.find((n) => n.id === id));

/** Players who bid and took fewer points than they bid. */
export function missedBid(bids: Record<string, number | null>, collected: Record<string, number>): string[] {
  return Object.entries(bids ?? {})
    .filter(([uid, bid]) => typeof bid === "number" && (collected?.[uid] ?? 0) < bid)
    .map(([uid]) => uid);
}

/** Everyone tied on the lowest score; nobody when all scores are level. */
export function lastPlace(scores: Record<string, number>): string[] {
  const entries = Object.entries(scores ?? {});
  if (entries.length < 2) return [];
  const low = Math.min(...entries.map(([, s]) => s));
  const high = Math.max(...entries.map(([, s]) => s));
  if (low === high) return [];
  return entries.filter(([, s]) => s === low).map(([uid]) => uid);
}

type Ack = { ok: boolean; reason?: string };
const emit = (event: string, payload: unknown, roomId?: string) =>
  new Promise<Ack>((resolve) => {
    const s = tableSocket(roomId);
    if (!s.connected) return resolve({ ok: false, reason: "Offline" });
    s.timeout(4000).emit(event, payload, (err: unknown, res: Ack) => resolve(err ? { ok: false, reason: "No answer" } : res));
  });

export const sendHit = (targetId: string, type: RoastAction, roomId?: string) => emit("roast:hit", { targetId, type }, roomId);
export const sendNickname = (targetId: string, nickname: string, roomId?: string) => emit("roast:nickname", { targetId, nickname }, roomId);
export const sendRevenge = (roomId?: string) => emit("roast:revenge", {}, roomId);

/** "Most slapped: Karim, 143 times" from the hit counts. */
export function roastHighlights(stats: Record<string, Record<string, number>> | undefined, nameOf: (id: string) => string) {
  if (!stats) return [];
  const out: { action: (typeof ROAST_ACTIONS)[number]; name: string; count: number }[] = [];
  for (const a of ROAST_ACTIONS) {
    let best: { id: string; n: number } | null = null;
    for (const [uid, counts] of Object.entries(stats)) {
      const n = counts?.[a.type] ?? 0;
      if (n > 0 && (!best || n > best.n)) best = { id: uid, n };
    }
    if (best) out.push({ action: a, name: nameOf(best.id), count: best.n });
  }
  return out.sort((x, y) => y.count - x.count);
}
