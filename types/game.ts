export type RoomStatus = "waiting" | "playing" | "finished";
export type GamePhase = "dealing" | "bidding" | "challenge" | "playing" | "scoring" | "finished";

export interface Profile {
  id: string;
  clerk_user_id: string;
  username: string;
  email?: string;
  avatar_url?: string;
  created_at: string;
}

export interface Room {
  id: string;
  name: string;
  creator_id: string;
  status: RoomStatus;
  cards_per_player: number;
  total_rounds: number;
  /** Roast moments for whoever misses their bid (opt-in per table). */
  roast_mode?: boolean;
  /** Duels after the bids are revealed (opt-in per table). */
  challenge_mode?: boolean;
  /** Practice game against bots. */
  practice?: boolean;
  /** Practice games: how well the bots play. */
  bot_level?: "easy" | "normal" | "hard";
  /** Only the host's friends (and invited players) can see and join it. */
  friends_only?: boolean;
  /** Others may watch the game (the host can turn it off). */
  allow_spectators?: boolean;
  current_round: number;
  created_at: string;
  /** True when the table needs a password to join. */
  is_private?: boolean;
  /** Deprecated: only a placeholder now (never the real password or its hash). Use is_private. */
  password?: string | null;
  short_id?: string | null;
  room_players?: RoomPlayer[];
}

export interface RoomPlayer {
  id: string;
  room_id: string;
  clerk_user_id: string;
  username: string;
  avatar_url?: string;
  seat_order: number;
  /** online · away (lost connection) · autopilot (bot is playing) · left (quit; bot plays the seat) */
  status?: PlayerStatus;
  joined_at: string;
}

export type PlayerStatus = "online" | "away" | "autopilot" | "left";

export interface GameState {
  id: string;
  room_id: string;
  current_round: number;
  dealer_seat: number;
  current_turn_seat: number;
  phase: GamePhase;
  /** Only your own hand: the server never sends other players' cards. */
  hands: Record<string, number[]>;
  /** How many cards each player holds. */
  hand_counts?: Record<string, number>;
  /** The trick just completed (all its cards), for the trick-won animation. */
  last_trick?: TrickCard[];
  /** Goes up with every server save: an update with a lower number is older. */
  rev?: number;
  bids: Record<string, number | null>;
  bids_revealed: boolean;
  tricks_collected: Record<string, number>;
  current_trick: TrickCard[];
  scores: Record<string, number>;
  updated_at: string;
  /** When the server will act for whoever is due (ISO time), or null. */
  turn_deadline?: string | null;
  /** Players who pressed Ready on the round results. */
  ready_players?: string[];
  /** Preset nicknames given this round: { [userId]: { id, by } }. */
  nicknames?: Record<string, { id: string; by: string }>;
  /** Roast hit counts: { [userId]: { slap: 3, … } }. */
  roast_stats?: Record<string, Record<string, number>>;
  /** This round's challenges. */
  challenges?: Challenge[];
  /** Points a challenge wins or loses. Null in games started under the old duel rule. */
  challenge_stake?: number | null;
  /** Who each player challenged last round: they must pick someone else now. */
  last_challenged?: Record<string, string>;
  /** Results of the round just finished, with duel outcomes. */
  round_results?: PlayerRoundResult[];
}

export interface Challenge {
  challenger_id: string;
  target_id: string;
  status: "pending" | "accepted" | "declined" | "expired";
  created_at: string;
  /** The target must answer before this. */
  expires_at: string;
}

export interface DuelResult {
  role: "challenger" | "target";
  opponentId: string;
  opponentName: string;
  won: boolean;
  /** Points this duel added (or took away). */
  delta: number;
}

export interface TrickCard {
  clerk_user_id: string;
  username: string;
  seat_order: number;
  card: number;
}

export interface RoundHistory {
  id: string;
  room_id: string;
  round: number;
  player_results: PlayerRoundResult[];
  created_at: string;
}

export interface PlayerRoundResult {
  clerk_user_id: string;
  username: string;
  bid: number;
  collected: number;
  points_earned: number;
  duels?: DuelResult[];
}

export interface LeaderboardEntry {
  clerk_user_id: string;
  username: string;
  total_score: number;
  rank: number;
}
