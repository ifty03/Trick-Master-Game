// Invites: share links, the deep link that opens a table, and joining.
import * as Linking from "expo-linking";
import { apiFetch, ApiError } from "@/lib/api";
import type { Room } from "@/types/game";

export interface InviteNote {
  room_id: string;
  room_name: string;
  short_id: string | null;
  from_id: string;
  from_name: string;
  rematch?: boolean;
}

export interface RecentPlayer {
  clerk_user_id: string;
  username: string;
  avatar_url: string;
  games: number;
  last_played: string;
}

/** trickmaster://join/ABC123: opens the app at the table. */
export const joinLink = (code: string) => Linking.createURL(`/join/${code}`);

export function inviteMessage(room: Pick<Room, "name" | "short_id">) {
  const code = room.short_id ?? "";
  return `Think you can outsmart me? 🧠 Join my Trick Master table "${room.name}"\nCode: ${code}\n${joinLink(code)}`;
}

export type JoinResult = { ok: true; roomId: string } | { ok: false; needsPassword: boolean; message: string };

/** Join a table by id; invited players need no password. */
export async function joinTable(roomId: string, username: string, password?: string): Promise<JoinResult> {
  try {
    await apiFetch(`/rooms/${roomId}/join`, { method: "POST", body: JSON.stringify({ username, password }) });
    return { ok: true, roomId };
  } catch (e) {
    const status = e instanceof ApiError ? e.status : undefined;
    const message = e instanceof ApiError ? e.message : "Could not join the table";
    // A 403 can also mean "friends only": only a password error asks for one.
    return { ok: false, needsPassword: (status === 403 || status === undefined) && /password/i.test(message), message };
  }
}
