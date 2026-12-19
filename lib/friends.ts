// Friends: types and calls for the /friends API, the share link, and a live count
// of requests waiting for you (for badges). The server sends a "friends" event on
// the personal socket channel whenever anything changes for this player.
import { useCallback, useEffect, useState } from "react";
import * as Linking from "expo-linking";
import { useFocusEffect } from "expo-router";
import { apiFetch } from "@/lib/api";
import { getSocket } from "@/lib/socket";
import type { T } from "@/lib/i18n";

export interface PlayerCard {
  clerk_user_id: string;
  username: string;
  avatar_url: string;
}

export type FriendStatus = "playing" | "table" | "online" | "away" | "offline";
export type Activity =
  | { kind: "playing"; room_id: string; room_name: string; round: number; total_rounds: number; watchable?: boolean }
  | { kind: "table"; room_id: string; room_name: string };

export interface Friend extends PlayerCard {
  status: FriendStatus;
  activity: Activity | null;
  last_seen: string | null;
  since: string;
}

export interface FriendRequest {
  id: string;
  player: PlayerCard;
  created_at: string;
}

export interface FriendsData {
  code: string;
  friends: Friend[];
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
}

export type Relation = "friends" | "incoming" | "outgoing" | "none" | "self";
export interface FoundPlayer extends PlayerCard {
  relation: Relation;
}

export const loadFriends = () => apiFetch<FriendsData>("/friends");
export const searchPlayers = (q: string) => apiFetch<FoundPlayer[]>(`/friends/search?q=${encodeURIComponent(q)}`);
export const playerByCode = (code: string) => apiFetch<FoundPlayer>(`/friends/code/${encodeURIComponent(code)}`);
export const relationsOf = (ids: string[]) =>
  apiFetch<Record<string, Relation>>("/friends/relations", { method: "POST", body: JSON.stringify({ user_ids: ids }) });

export const sendFriendRequest = (target: { user_id?: string; code?: string; username?: string }) =>
  apiFetch<{ result: "sent" | "friends" }>("/friends/requests", { method: "POST", body: JSON.stringify(target) });
export const acceptRequest = (id: string) => apiFetch(`/friends/requests/${id}/accept`, { method: "POST" });
export const declineRequest = (id: string) => apiFetch(`/friends/requests/${id}/decline`, { method: "POST" });
export const cancelRequest = (id: string) => apiFetch(`/friends/requests/${id}`, { method: "DELETE" });
export const removeFriend = (userId: string) => apiFetch(`/friends/${encodeURIComponent(userId)}`, { method: "DELETE" });

/** trickmaster://friend/K7M2QX: opens the app on that player's card. */
export const friendLink = (code: string) => Linking.createURL(`/friend/${code}`);

export function friendShareMessage(code: string) {
  return `Add me on Trick Master 🧠🃏\nMy friend code: ${code}\n${friendLink(code)}`;
}

/** Show a code in two halves for easy reading: K7M 2QX. */
export const prettyCode = (code: string) => (code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code);

/** Calls `fn` whenever the server says this player's friends changed. */
export function useFriendsEvents(fn: () => void) {
  useEffect(() => {
    const s = getSocket();
    s.on("friends", fn);
    return () => {
      s.off("friends", fn);
    };
  }, [fn]);
}

/** Number of friend requests waiting, kept live. */
export function useFriendRequestCount() {
  const [count, setCount] = useState(0);
  const refresh = useCallback(() => {
    apiFetch<{ count: number }>("/friends/requests/count")
      .then((r) => setCount(r.count))
      .catch(() => {});
  }, []);
  useFocusEffect(refresh);
  useFriendsEvents(refresh);
  return count;
}

/** "Playing · round 3 of 5", "At a table: Lunch", "Online", "Seen 2 h ago". */
export function statusLine(f: Friend, t: T): string {
  if (f.activity?.kind === "playing") {
    return t(`Playing · round ${f.activity.round} of ${f.activity.total_rounds}`, `খেলছে · রাউন্ড ${f.activity.round}/${f.activity.total_rounds}`);
  }
  if (f.activity?.kind === "table") return t(`At a table: ${f.activity.room_name}`, `টেবিলে: ${f.activity.room_name}`);
  if (f.status === "online") return t("Online", "অনলাইনে");
  if (f.status === "away") return t("Online · app in background", "অনলাইনে · অ্যাপ পেছনে");
  return f.last_seen ? seenAgo(f.last_seen, t) : t("Offline", "অফলাইনে");
}

function seenAgo(iso: string, t: T): string {
  const mins = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (mins < 2) return t("Seen just now", "এইমাত্র দেখা গেছে");
  if (mins < 60) return t(`Seen ${mins} min ago`, `${mins} মিনিট আগে দেখা গেছে`);
  const hours = Math.round(mins / 60);
  if (hours < 24) return t(`Seen ${hours} h ago`, `${hours} ঘণ্টা আগে দেখা গেছে`);
  const days = Math.round(hours / 24);
  return t(`Seen ${days} d ago`, `${days} দিন আগে দেখা গেছে`);
}
