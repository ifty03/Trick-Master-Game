// Watching a game in progress: the live games list, the spectator's view of a
// table (no hands, ever), cheering and the host's switch.
import { apiFetch, ApiError } from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { tNow, type T } from "@/lib/i18n";
import type { EmoteId } from "@/lib/emotes";
import type { GameState, Room, RoomPlayer } from "@/types/game";

export interface LiveTable {
  room_id: string;
  name: string;
  round: number;
  total_rounds: number;
  is_private: boolean;
  spectators: number;
  full: boolean;
  /** How many of the players are your friends (their games come first). */
  friends: number;
  players: { clerk_user_id: string; username: string; avatar_url: string | null; friend: boolean }[];
}

export interface WatchView {
  room: Room;
  players: RoomPlayer[];
  game_state: GameState | null;
  spectators: number;
}

export type WatchRefusal = "not_found" | "not_started" | "ended" | "seated" | "off" | "private" | "full";

/** Why you can't watch, in the reader's language. */
export function refusalText(code: string | undefined, t: T, fallback?: string) {
  switch (code as WatchRefusal) {
    case "not_found":
      return t("That game isn't on any more.", "এই খেলাটা আর চলছে না।");
    case "not_started":
      return t("The game hasn't started yet. Join the table instead!", "খেলা এখনো শুরু হয়নি। বরং টেবিলে বসে পড়ো!");
    case "ended":
      return t("That game has finished.", "খেলাটা শেষ হয়ে গেছে।");
    case "seated":
      return t("You're playing at this table.", "তুমি তো এই টেবিলেই খেলছ।");
    case "off":
      return t("The host turned off spectators for this game.", "হোস্ট এই খেলায় দর্শক বন্ধ রেখেছে।");
    case "private":
      return t(
        "This game is private. You can watch if you're friends with a player or have the table code.",
        "এটা প্রাইভেট খেলা। কোনো খেলোয়াড়ের বন্ধু হলে বা টেবিল কোড থাকলে দেখতে পারবে।"
      );
    case "full":
      return t("Too many people are watching this game right now.", "এই খেলা এখন অনেকে দেখছে, জায়গা নেই।");
    default:
      return fallback ?? t("Couldn't open the game.", "খেলাটা খোলা গেল না।");
  }
}

export class WatchError extends Error {
  constructor(public code: string | undefined, message: string) {
    super(message);
  }
}

export async function loadLiveTables(): Promise<LiveTable[]> {
  return (await apiFetch<{ tables: LiveTable[] }>("/rooms/live")).tables;
}

/** The table as a spectator sees it. `code` is the table code from an invite link. */
export async function loadWatch(roomId: string, code?: string): Promise<WatchView> {
  try {
    return await apiFetch<WatchView>(`/rooms/${roomId}/watch${code ? `?code=${encodeURIComponent(code)}` : ""}`);
  } catch (e) {
    if (e instanceof ApiError) throw new WatchError(e.code, refusalText(e.code, tNow, e.message));
    throw e;
  }
}

type Ack = { ok: boolean; reason?: string; code?: string; spectators?: number };

const ask = (event: string, payload: unknown) =>
  new Promise<Ack>((resolve) => {
    const s = getSocket();
    if (!s.connected) return resolve({ ok: false, reason: "Offline" });
    s.timeout(5000).emit(event, payload, (err: unknown, res: Ack) => resolve(err ? { ok: false, reason: "No answer" } : res));
  });

/** Start (or resume, after a reconnect) watching: game updates follow on "game:state". */
export const watchRoom = (roomId: string, userId: string, code?: string) => ask("watch:room", { roomId, userId, code });

export function stopWatching() {
  getSocket().emit("watch:leave");
}

export const cheer = (emote: EmoteId) => ask("watch:react", { emote });

/** Host: let people watch this game, or send the spectators away. */
export async function setSpectatorsAllowed(roomId: string, allowed: boolean) {
  return apiFetch<{ room: Room }>(`/rooms/${roomId}/spectators`, { method: "POST", body: JSON.stringify({ allowed }) });
}
