// Crown Rating: types and calls for /ratings, and the tier names and colours.
import { apiFetch } from "@/lib/api";
import type { T } from "@/lib/i18n";
import { palette } from "@/theme/tokens";
import type { Ionicons } from "@expo/vector-icons";

export type Tier = "sipahi" | "sardar" | "subahdar" | "nawab" | "badshah";

export interface RatingCard {
  rating: number;
  games: number;
  peak: number;
  tier: Tier;
  provisional: boolean;
  games_to_settle: number;
}

export interface MyRating extends RatingCard {
  /** Place among settled players; null while provisional. */
  place: number | null;
  players: number;
  recent: { game_id: string; delta: number; rating: number; rank: number; at: string }[];
}

export interface BoardRow extends RatingCard {
  clerk_user_id: string;
  username: string;
  avatar_url: string;
  me: boolean;
}

export interface GameChange {
  before: number;
  after: number;
  delta: number;
  tier: Tier;
  provisional: boolean;
}

export const loadMyRating = () => apiFetch<MyRating>("/ratings/me");
export const loadFriendsBoard = () => apiFetch<BoardRow[]>("/ratings/friends");
export const loadGameChanges = (roomId: string) => apiFetch<Record<string, GameChange>>(`/ratings/game/${roomId}`);

export const TIERS: { id: Tier; from: number; icon: keyof typeof Ionicons.glyphMap; color: string }[] = [
  { id: "sipahi", from: 0, icon: "shield-outline", color: palette.bronze },
  { id: "sardar", from: 1000, icon: "shield-half-outline", color: palette.silver },
  { id: "subahdar", from: 1200, icon: "medal-outline", color: palette.gold400 },
  { id: "nawab", from: 1400, icon: "diamond-outline", color: palette.gold200 },
  { id: "badshah", from: 1600, icon: "trophy", color: palette.goldShine },
];

export const tierInfo = (tier: Tier) => TIERS.find((x) => x.id === tier) ?? TIERS[1];

export function tierName(tier: Tier, t: T) {
  switch (tier) {
    case "sipahi":
      return t("Sipahi", "সিপাহি");
    case "sardar":
      return t("Sardar", "সর্দার");
    case "subahdar":
      return t("Subahdar", "সুবাদার");
    case "nawab":
      return t("Nawab", "নবাব");
    case "badshah":
      return t("Badshah", "বাদশাহ");
  }
}

/** Points to the next tier, or null at the top. */
export function toNextTier(rating: number): { tier: Tier; points: number; progress: number } | null {
  const i = TIERS.findIndex((x, j) => rating >= x.from && (j === TIERS.length - 1 || rating < TIERS[j + 1].from));
  const next = TIERS[i + 1];
  if (!next) return null;
  const from = i === 0 ? 800 : TIERS[i].from; // Sipahi has no floor: measure from 800
  return { tier: next.id, points: next.from - rating, progress: Math.max(0, Math.min(1, (rating - from) / (next.from - from))) };
}

export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "±0");
