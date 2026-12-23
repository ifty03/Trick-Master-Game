// One game table that runs on this phone, with no server.
//
// This is the phone's version of the server's gameService: the same steps, the
// same timers and the same rules (lib/offline/rules is copied from the server).
// It knows nothing about storage, screens or React; lib/offline/index.ts
// connects it to those.

import type { GameState, PlayerRoundResult, PlayerStatus, Room, RoomPlayer } from "@/types/game";
import { chooseBid, choosePlay } from "./rules/autopilot";
import { botBrain, botView, cautionOf } from "./rules/botBrain";
import { BOT_CHALLENGE_CHANCE, BOT_NAMES, BOT_PREFIX, MAX_BOTS, isBotId, type BotLevel } from "./rules/bots";
import { TURN_MS, deadlineFor, isBot } from "./rules/deadlines";
import {
  applyBid,
  applyPlay,
  caughtOut,
  currentActor,
  deal,
  initialState,
  issueChallenge,
  nextRound,
  pendingChallenges,
  respondChallenge,
  startPlay,
  type EngineState,
} from "./rules/engine";
import { shuffledSeatOrders, type PlayerInput } from "./rules/gameLogic";
import { ROAST_SCORING_MS, isNicknameId, isRoastAction, lastPlace, missedBid } from "./rules/roast";

/** You, at an offline table. */
export const OFFLINE_ME = "offline:me";

export interface TableOptions {
  username: string;
  bots: number;
  cardsPerPlayer: number;
  totalRounds: number;
  botLevel: BotLevel;
  roastMode: boolean;
  challengeMode: boolean;
}

/** Everything about a table: this is what gets saved on the phone. */
export interface TableData {
  id: string;
  options: TableOptions;
  room: Room;
  players: RoomPlayer[];
  engine: EngineState;
  deadline: number | null;
  ready: string[];
  nicknames: Record<string, { id: string; by: string }>;
  roastStats: Record<string, Record<string, number>>;
  roundResults: PlayerRoundResult[];
  updatedAt: number;
  rev: number;
  /** When the clock was last known to be running. Time after this doesn't count. */
  seenAt: number;
}

/** Someone with a phone at the table (nearby play). The first one is the host. */
export interface Person {
  id: string;
  name: string;
}

export const MAX_PLAYERS = 10;
/** How long the last challenge stays on screen before the first card, as on the server. */
const CHALLENGE_SHOW_MS = 2500;

export interface TableHooks {
  /** The game changed: show it and save it. */
  onChange: (table: OfflineTable) => void;
  /** Someone went away, came back, or left. */
  onPlayers?: (table: OfflineTable) => void;
  onFinish: (table: OfflineTable) => void;
}

export class OfflineTable {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running = false;

  constructor(
    readonly data: TableData,
    private hooks: TableHooks,
  ) {}

  static create(id: string, options: TableOptions, hooks: TableHooks, seated?: Person[]): OfflineTable {
    const now = Date.now();
    const at = new Date(now).toISOString();
    const humans = seated ?? [{ id: OFFLINE_ME, name: options.username }];
    const bots = Math.min(MAX_BOTS, MAX_PLAYERS - humans.length, Math.max(seated ? 0 : 1, Math.floor(options.bots)));
    if (humans.length + bots < 2) throw new Error("A table needs at least 2 players");
    const people = [
      ...humans,
      ...Array.from({ length: bots }, (_, i) => ({ id: `${BOT_PREFIX}${id}:${i + 1}`, name: BOT_NAMES[i] as string })),
    ];
    const seats = shuffledSeatOrders(people.length);
    const players: RoomPlayer[] = people
      .map((p, i) => ({
        id: p.id,
        room_id: id,
        clerk_user_id: p.id,
        username: p.name,
        avatar_url: "",
        seat_order: seats[i],
        status: isBotId(p.id) ? ("autopilot" as const) : ("online" as const),
        joined_at: at,
      }))
      .sort((a, b) => a.seat_order - b.seat_order);
    const room = {
      id,
      name: seated ? `${humans[0].name}'s table` : "Offline",
      creator_id: humans[0].id,
      status: "playing",
      cards_per_player: options.cardsPerPlayer,
      total_rounds: options.totalRounds,
      current_round: 1,
      is_private: false,
      password: null,
      short_id: null,
      allow_spectators: false,
      roast_mode: options.roastMode,
      challenge_mode: options.challengeMode,
      practice: !seated,
      bot_level: options.botLevel,
      friends_only: false,
      created_at: at,
    } as unknown as Room;
    const table = new OfflineTable(
      {
        id,
        options,
        room,
        players,
        engine: initialState(players.map(toInput), options.cardsPerPlayer),
        deadline: null,
        ready: [],
        nicknames: {},
        roastStats: {},
        roundResults: [],
        updatedAt: now,
        rev: 1,
        seenAt: now,
      },
      hooks,
    );
    table.schedule();
    return table;
  }

  get finished() {
    return this.data.engine.phase === "finished";
  }

  // ── The clock ──

  /** Someone is looking at the table: run the timers. Time spent away doesn't count. */
  resume() {
    if (this.running || this.finished) return;
    this.settle();
    this.running = true;
    this.changed(false);
  }

  /** While the clock is stopped, move every time forward so none of it was used up. */
  private settle() {
    if (this.running || this.finished) return;
    const d = this.data;
    const now = Date.now();
    const away = Math.max(0, now - d.seenAt);
    d.updatedAt += away;
    if (d.deadline !== null) d.deadline += away;
    d.engine = {
      ...d.engine,
      challenges: (d.engine.challenges ?? []).map((c) => ({ ...c, createdAt: c.createdAt + away, expiresAt: c.expiresAt + away })),
    };
    d.seenAt = now;
  }

  /** Nobody is looking (another screen or another app): everything waits. */
  pause() {
    if (!this.running) return;
    this.running = false;
    this.data.seenAt = Date.now();
    this.arm();
  }

  private arm() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (!this.running || this.finished || this.data.deadline === null) return;
    this.timer = setTimeout(() => this.tick(), Math.max(0, this.data.deadline - Date.now()));
  }

  private tick() {
    this.timer = null;
    if (!this.running || this.finished || this.data.deadline === null) return;
    if (this.data.deadline > Date.now()) return this.arm();
    try {
      this.autoAct();
    } catch (err) {
      // Never leave a table stuck: try again shortly.
      console.error("[Offline] move failed, retrying:", err);
      this.data.deadline = Date.now() + 2000;
      this.arm();
    }
  }

  /** Set the deadline for whoever must act next. */
  private schedule() {
    const { engine: s, room } = this.data;
    const now = Date.now();
    const actor = currentActor(s, this.inputs());
    const status = this.data.players.find((p) => p.clerk_user_id === actor?.clerkUserId)?.status;
    let at = deadlineFor(s.phase, status, now)?.getTime() ?? null;
    // A bot leading a fresh trick waits for the trick-won animation to finish.
    if (at !== null && isBot(status) && s.phase === "playing" && s.currentTrick.length === 0) at += 2000;
    // Roast mode: time to roast whoever missed their bid.
    if (at !== null && s.phase === "scoring" && room.roast_mode && missedBid(s.bids, s.tricksCollected).length > 0) at = now + ROAST_SCORING_MS;
    this.data.deadline = at;
  }

  private changed(acted = true) {
    const now = Date.now();
    this.data.rev += 1;
    this.data.seenAt = now;
    if (acted) this.data.updatedAt = now;
    this.arm();
    this.hooks.onChange(this);
  }

  // ── What the screen sees ──

  view(userId: string = OFFLINE_ME): GameState {
    const d = this.data;
    const s = d.engine;
    const iso = (ms: number) => new Date(ms).toISOString();
    return {
      id: d.id,
      room_id: d.id,
      current_round: s.currentRound,
      dealer_seat: s.dealerSeat,
      current_turn_seat: s.currentTurnSeat,
      phase: s.phase,
      hands: s.hands[userId] ? { [userId]: s.hands[userId] } : {},
      hand_counts: Object.fromEntries(Object.entries(s.hands).map(([k, v]) => [k, v.length])),
      // Bids are sealed until everyone has bid: the others only show as made (0), not how big.
      bids:
        s.phase === "bidding" && !s.bidsRevealed
          ? Object.fromEntries(Object.entries(s.bids).map(([k, v]) => [k, k === userId || v === null || v === undefined ? v : 0]))
          : s.bids,
      bids_revealed: s.bidsRevealed,
      tricks_collected: s.tricksCollected,
      current_trick: s.currentTrick,
      last_trick: s.lastTrick ?? [],
      rev: d.rev,
      scores: s.scores,
      updated_at: iso(d.updatedAt),
      turn_deadline: d.deadline === null ? null : iso(d.deadline),
      ready_players: d.ready,
      nicknames: d.nicknames,
      roast_stats: d.roastStats,
      challenges: (s.challenges ?? []).map((c) => ({
        challenger_id: c.challengerId,
        target_id: c.targetId,
        status: c.status,
        created_at: iso(c.createdAt),
        expires_at: iso(c.expiresAt),
      })),
      challenge_stake: s.challengeStake ?? null,
      last_challenged: s.lastChallenged ?? {},
      round_results: d.roundResults,
    };
  }

  // ── Moves. A move that comes too late changes nothing, as on the server. ──

  dealCards(userId: string) {
    this.settle();
    const s = this.data.engine;
    if (s.phase === "dealing" && s.dealerSeat === this.seatOf(userId)) this.stepDeal();
  }

  bid(userId: string, bid: number) {
    this.settle();
    const s = this.data.engine;
    const already = s.bids[userId];
    if (s.phase !== "bidding" || s.currentTurnSeat !== this.seatOf(userId) || (already !== null && already !== undefined)) return;
    this.stepBid(userId, bid);
  }

  play(userId: string, card: number) {
    this.settle();
    const s = this.data.engine;
    if (s.phase === "playing" && s.currentTurnSeat === this.seatOf(userId)) this.stepPlay(userId, card);
  }

  markReady(userId: string) {
    this.settle();
    if (this.data.engine.phase !== "scoring") return;
    this.data.ready = [...new Set([...this.data.ready, userId])];
    if (this.online().every((p) => this.data.ready.includes(p.clerk_user_id))) return this.stepNextRound();
    this.changed();
  }

  challenge(userId: string, targetId: string) {
    this.settle();
    const d = this.data;
    if (d.engine.phase !== "challenge") return;
    const now = Date.now();
    const canAnswer = (uid: string) => isBotId(uid) || d.players.find((p) => p.clerk_user_id === uid)?.status === "online";
    d.engine = issueChallenge(d.engine, this.inputs(), userId, targetId, now, canAnswer);
    if (d.engine.challengeStake) {
      // One challenge a round, so the thrower is done. If that was everyone, leave
      // a moment to see it before the first card.
      d.ready = [...new Set([...d.ready, userId])];
      if (this.everyoneDone()) d.deadline = Math.min(d.deadline ?? Infinity, now + CHALLENGE_SHOW_MS);
      return this.changed();
    }
    // Old rule: the target answers first.
    if (isBotId(targetId)) {
      const accept = botBrain.thinkAnswer(this.seeAs(targetId), cautionOf(targetId));
      d.engine = respondChallenge(d.engine, targetId, accept, now);
      if (!accept) this.markChicken(targetId, userId);
    }
    d.ready = d.ready.filter((u) => u !== userId && u !== targetId);
    this.stretchWindow();
    this.changed();
  }

  answer(userId: string, accept: boolean) {
    this.settle();
    const d = this.data;
    const now = Date.now();
    const mine = d.engine.challenges?.find((c) => c.targetId === userId && c.status === "pending");
    if (d.engine.phase !== "challenge" || !mine || now > mine.expiresAt) return;
    d.engine = respondChallenge(d.engine, userId, accept, now);
    if (!accept) this.markChicken(userId, mine.challengerId);
    if (this.everyoneDone()) return this.stepStartPlay();
    this.changed();
  }

  challengeDone(userId: string) {
    this.settle();
    if (this.data.engine.phase !== "challenge") return;
    this.data.ready = [...new Set([...this.data.ready, userId])];
    if (this.everyoneDone()) return this.stepStartPlay();
    this.changed();
  }

  /** Stop now and keep everyone's scores. */
  end() {
    if (!this.finished) this.finish();
  }

  setRoast(enabled: boolean) {
    this.settle();
    this.data.room = { ...this.data.room, roast_mode: enabled };
    this.changed(false);
  }

  // ── People coming and going (nearby play), as on the server ──

  has(userId: string) {
    const p = this.data.players.find((x) => x.clerk_user_id === userId);
    return !!p && p.status !== "left";
  }

  private setStatus(userId: string, status: PlayerStatus) {
    this.data.players = this.data.players.map((p) => (p.clerk_user_id === userId ? { ...p, status } : p));
    this.hooks.onPlayers?.(this);
  }
  private statusOf(userId: string) {
    return this.data.players.find((p) => p.clerk_user_id === userId)?.status;
  }
  private isDue(userId: string) {
    return currentActor(this.data.engine, this.inputs())?.clerkUserId === userId;
  }

  /** Lost the connection: a short wait, then the autopilot covers for them. */
  setAway(userId: string) {
    if (this.finished || this.statusOf(userId) !== "online") return;
    this.settle();
    this.setStatus(userId, "away");
    if (this.isDue(userId)) this.data.deadline = Math.min(this.data.deadline ?? Infinity, Date.now() + TURN_MS.away);
    this.changed();
  }

  /** Back again: they get their seat, and a fair time to think. */
  setOnline(userId: string) {
    const was = this.statusOf(userId);
    if (this.finished || (was !== "away" && was !== "autopilot")) return;
    this.settle();
    this.setStatus(userId, "online");
    if (this.isDue(userId)) this.data.deadline = Math.max(this.data.deadline ?? 0, Date.now() + 30_000);
    this.changed();
  }

  /** Left for good, or removed by the host: a bot finishes their seat. */
  leave(userId: string) {
    if (this.finished || !this.has(userId)) return;
    this.settle();
    this.setStatus(userId, "left");
    if (this.data.players.filter((p) => p.status !== "left").length < 2) return this.finish();
    if (this.isDue(userId)) this.schedule();
    this.changed();
  }

  /** The host lets the bot play for someone now instead of waiting. */
  autopilot(userId: string) {
    if (this.finished || !this.has(userId)) return;
    this.settle();
    this.setStatus(userId, "autopilot");
    if (this.isDue(userId)) this.schedule();
    this.changed();
  }

  // ── Roasts ──

  private mayRoast(fromId: string, targetId: string) {
    const s = this.data.engine;
    if (!this.data.room.roast_mode || fromId === targetId) return false;
    const targets = s.phase === "scoring" ? missedBid(s.bids, s.tricksCollected) : s.phase === "finished" ? lastPlace(s.scores) : [];
    return targets.includes(targetId);
  }

  roastHit(fromId: string, targetId: string, type: unknown) {
    if (!isRoastAction(type) || !this.mayRoast(fromId, targetId)) return false;
    this.count(targetId, type);
    // Quiet, as on the server: the count goes out with the next move. After the
    // game there is no next move, so the saved result is updated now.
    if (this.finished) this.changed(false);
    return true;
  }

  roastNickname(fromId: string, targetId: string, id: unknown) {
    if (!isNicknameId(id) || !this.mayRoast(fromId, targetId)) return false;
    this.data.nicknames = { ...this.data.nicknames, [targetId]: { id, by: fromId } };
    this.changed(false);
    return true;
  }

  // ── Steps ──

  private inputs(): PlayerInput[] {
    return this.data.players.map(toInput);
  }
  private online() {
    return this.data.players.filter((p) => p.status === "online");
  }
  private seatOf(userId: string) {
    const seat = this.data.players.find((p) => p.clerk_user_id === userId)?.seat_order;
    if (seat === undefined) throw new Error("You are not in this game");
    return seat;
  }
  private seeAs(botId: string) {
    return botView(this.data.engine, this.inputs(), botId, this.data.room.total_rounds, this.data.options.botLevel);
  }

  private stepDeal() {
    this.data.engine = deal(this.data.engine, this.inputs(), this.data.room.cards_per_player);
    this.schedule();
    this.changed();
  }

  private stepBid(userId: string, bid: number) {
    const d = this.data;
    d.engine = applyBid(d.engine, this.inputs(), userId, bid, { challengeMode: !!d.room.challenge_mode });
    if (d.engine.phase === "challenge") {
      d.ready = [];
      // Nobody here to throw a challenge: go straight to play.
      if (!this.online().length) return this.stepStartPlay();
      this.schedule();
      this.botsMayChallenge();
    } else this.schedule();
    this.changed();
  }

  /** A bot challenges a person whose bid it thinks will probably fail. */
  private botsMayChallenge() {
    const d = this.data;
    const inputs = this.inputs();
    const bots = inputs.filter((p) => isBotId(p.clerkUserId));
    if (!bots.length) return;
    for (const t of this.online()) {
      if ((d.engine.bids[t.clerk_user_id] ?? 0) <= 0 || Math.random() >= BOT_CHALLENGE_CHANCE) continue;
      const seat = [...inputs].sort((a, b) => a.seatOrder - b.seatOrder).findIndex((p) => p.clerkUserId === t.clerk_user_id);
      const [{ bot, worth }] = bots
        .map((b) => ({ bot: b, worth: botBrain.thinkChallenge(this.seeAs(b.clerkUserId), seat) }))
        .sort((a, b) => b.worth - a.worth);
      if (worth <= 0) continue; // nobody likes the odds
      try {
        d.engine = issueChallenge(d.engine, inputs, bot.clerkUserId, t.clerk_user_id, Date.now());
      } catch {
        // that bot already threw one, or the target is taken
      }
    }
    this.stretchWindow();
  }

  /** Keep the window open long enough for a pending challenge to be answered. */
  private stretchWindow() {
    const latest = Math.max(0, ...pendingChallenges(this.data.engine).map((c) => c.expiresAt + 300));
    if (latest > (this.data.deadline ?? 0)) this.data.deadline = latest;
  }

  private everyoneDone() {
    return pendingChallenges(this.data.engine).length === 0 && this.online().every((p) => this.data.ready.includes(p.clerk_user_id));
  }

  private stepStartPlay() {
    this.data.engine = startPlay(this.data.engine, this.inputs());
    this.data.ready = [];
    this.schedule();
    this.changed();
  }

  private stepPlay(userId: string, card: number) {
    const d = this.data;
    const out = applyPlay(d.engine, this.inputs(), userId, card, d.room.total_rounds);
    d.engine = out.state;
    if (out.roundResults) d.roundResults = out.roundResults as PlayerRoundResult[];
    if (out.state.phase === "scoring") {
      d.ready = [];
      d.nicknames = {};
    } else if (out.gameFinished && d.engine.challengeStake) {
      // The last results show who missed now, not who did a round ago.
      d.nicknames = Object.fromEntries(Object.entries(d.nicknames).filter(([, n]) => n.id !== "chicken"));
    }
    caughtOut(out.state, out.roundResults ?? []).forEach((c) => this.markChicken(c.id, c.by));
    if (out.gameFinished) return this.finish();
    this.schedule();
    this.changed();
  }

  private stepNextRound() {
    const d = this.data;
    d.engine = nextRound(d.engine, this.inputs());
    d.ready = [];
    d.roundResults = [];
    d.room = { ...d.room, current_round: d.engine.currentRound };
    this.schedule();
    this.changed();
  }

  /** Time is up, or it's a bot's turn: act for whoever is due. */
  private autoAct() {
    const s = this.data.engine;
    if (s.phase === "scoring") return this.stepNextRound();
    if (s.phase === "challenge") return this.stepStartPlay();
    const actor = currentActor(s, this.inputs());
    if (!actor) return;
    const uid = actor.clerkUserId;
    // Someone away who runs out of time is on autopilot until they return.
    if (this.statusOf(uid) === "away") this.setStatus(uid, "autopilot");
    if (s.phase === "dealing") return this.stepDeal();
    const hand = s.hands[uid] ?? [];
    if (s.phase === "bidding") {
      return this.stepBid(uid, isBotId(uid) ? botBrain.thinkBid(this.seeAs(uid), cautionOf(uid)) : chooseBid(hand, this.data.players.length, this.data.room.cards_per_player));
    }
    if (s.phase === "playing") {
      const needed = (s.bids[uid] ?? 0) - (s.tricksCollected[uid] ?? 0);
      return this.stepPlay(uid, isBotId(uid) ? botBrain.thinkPlay(this.seeAs(uid)) : choosePlay(hand, s.currentTrick, needed));
    }
  }

  private finish() {
    this.data.engine = { ...this.data.engine, phase: "finished" };
    this.data.room = { ...this.data.room, status: "finished" };
    this.data.deadline = null;
    this.running = false;
    this.changed();
    this.hooks.onFinish(this);
  }

  private count(uid: string, what: string) {
    const mine = this.data.roastStats[uid] ?? {};
    this.data.roastStats = { ...this.data.roastStats, [uid]: { ...mine, [what]: (mine[what] ?? 0) + 1 } };
  }

  /** Missing your bid when challenged (or, in old games, declining) earns the 🐔 nickname. */
  private markChicken(uid: string, by: string) {
    this.data.nicknames = { ...this.data.nicknames, [uid]: { id: "chicken", by } };
    this.count(uid, "chicken");
  }
}

const toInput = (p: RoomPlayer): PlayerInput => ({ clerkUserId: p.clerk_user_id, username: p.username, seatOrder: p.seat_order });
