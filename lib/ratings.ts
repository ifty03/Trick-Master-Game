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
  /** Chose to stay off the public leaderboards. */
  hidden: boolean;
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

// ── Leaderboards ──────────────────────────────────────────────────────────────

export type Scope = "friends" | "week" | "all";
export type Category = "crown" | "bids" | "streak" | "duels" | "chicken";

export interface BoardEntry {
  clerk_user_id: string;
  username: string;
  avatar_url: string;
  place: number;
  value: number;
  detail?: number;
  tier?: Tier;
  provisional?: boolean;
  me: boolean;
}

export interface Board {
  scope: Scope;
  category: Category;
  since: string | null;
  rows: BoardEntry[];
  me: BoardEntry | null;
  hidden: boolean;
  min_rounds?: number;
}

export const loadBoard = (scope: Scope, category: Category) => apiFetch<Board>(`/ratings/board?scope=${scope}&category=${category}`);
export const setRankingsHidden = (hidden: boolean) =>
  apiFetch<{ hidden: boolean }>("/ratings/visibility", { method: "POST", body: JSON.stringify({ hidden }) });

/** The hall of shame is only for friends. */
export const categoriesFor = (scope: Scope): Category[] =>
  scope === "friends" ? ["crown", "bids", "streak", "duels", "chicken"] : ["crown", "bids", "streak", "duels"];

export function categoryLabel(c: Category, t: T) {
  switch (c) {
    case "crown":
      return t("👑 Crown", "👑 ক্রাউন");
    case "bids":
      return t("🎯 Bid accuracy", "🎯 ডাক মেলানো");
    case "streak":
      return t("🔥 Best streak", "🔥 সেরা ধারা");
    case "duels":
      return t("⚔️ Challenges", "⚔️ চ্যালেঞ্জ");
    case "chicken":
      return t("🐔 Hall of shame", "🐔 লজ্জার তালিকা");
  }
}

/** What a board's numbers mean, under the tabs. */
export function categoryHint(c: Category, scope: Scope, minRounds: number | undefined, t: T) {
  switch (c) {
    case "crown":
      return scope === "week"
        ? t("Rating gained since Monday.", "সোমবার থেকে কত রেটিং বেড়েছে।")
        : scope === "all"
          ? t("Settled ratings (5+ games).", "স্থির রেটিং (৫+ খেলা)।")
          : t("Everyone's Crown Rating.", "সবার ক্রাউন রেটিং।");
    case "bids":
      return t(`Rounds where you made your bid. At least ${minRounds ?? 30} rounds to qualify.`, `যত রাউন্ডে ডাক মিলেছে। কমপক্ষে ${minRounds ?? 30} রাউন্ড লাগবে।`);
    case "streak":
      return t("Most rounds in a row making your bid.", "টানা সবচেয়ে বেশি রাউন্ডে ডাক মেলানো।");
    case "duels":
      return t("Challenges won (and lost).", "জেতা (আর হারা) চ্যালেঞ্জ।");
    case "chicken":
      return t("Challenges turned down. Bok bok. 🐔", "ফিরিয়ে দেওয়া চ্যালেঞ্জ। কক কক। 🐔");
  }
}
