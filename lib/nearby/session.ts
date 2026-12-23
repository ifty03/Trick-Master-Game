// A nearby table: who is at it, and the game they play.
//
// The host's phone runs the game (lib/offline/table.ts), exactly as the server
// would. A guest's phone runs nothing: its screens ask the host for every move
// and are told what changed. Each guest is only ever sent their own cards.

import { useSyncExternalStore } from "react";
import type { GameState, Room, RoomPlayer } from "@/types/game";
import {
  askTable,
  isNearbyRoom,
  keepResult,
  LocalError,
  localSocket,
  nearbyId,
  newNearbyId,
  saveTableResult,
  setDriver,
  tableAct,
  type TableOptions,
} from "@/lib/offline";
import { MAX_PLAYERS, OfflineTable } from "@/lib/offline/table";
import { deviceKeyPref } from "@/lib/prefs";
import { NEARBY_PORT, NEARBY_VERSION, NearbyGuest, NearbyHost, lookAround, type GuestStatus, type Peer, type TableAd } from "./link";
import type { NearbyNative } from "./native";

export type Settings = Omit<TableOptions, "username">;
export const DEFAULT_SETTINGS: Settings = {
  bots: 0,
  cardsPerPlayer: 10,
  totalRounds: 3,
  botLevel: "normal",
  roastMode: true,
  challengeMode: true,
};

export interface Member {
  id: string;
  name: string;
  online: boolean;
}

export interface SessionState {
  role: "host" | "guest";
  /** A guest's connection to the host. Always "online" for the host. */
  status: "connecting" | "online" | "reconnecting";
  me: string;
  hostId: string;
  hostName: string;
  /** Everyone here, the host first. */
  members: Member[];
  settings: Settings;
  /** The game being played, or the last one. */
  gameId: string | null;
  playing: boolean;
  /** The host's phone is showing another app, so the game waits. */
  paused: boolean;
}

/** Why a guest is no longer at the table. */
export type EndReason = "closed" | "lost" | "version" | "playing" | "full" | "removed";

export interface TableInfo {
  name: string;
  players: number;
  playing: boolean;
}

type Lobby = Pick<SessionState, "hostId" | "hostName" | "members" | "settings" | "gameId" | "playing" | "paused">;

// Everything from the host carries its clock ("now"): without internet two
// phones can be minutes apart, and the timers must still agree.
type FromHost =
  | { k: "lobby"; now: number; lobby: Lobby }
  | { k: "ev"; now: number; id: string; event: string; payload: any }
  | { k: "res"; now: number; n: number; data?: any; error?: string; status?: number }
  | { k: "no"; now: number; reason: EndReason };
type FromGuest = { k: "req"; n: number; id: string; kind: string; action: string; body: any } | { k: "act"; n: number; id: string; event: string; payload: any };

const ANSWER_MS = 6000;

// ── What the screens see ──

let state: SessionState | null = null;
let ended: EndReason | null = null;
const listeners = new Set<() => void>();
let current: HostSession | GuestSession | null = null;

function publish(next: SessionState | null) {
  state = next;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export const getSession = () => state;
export const useSession = () => useSyncExternalStore(subscribe, getSession, getSession);
/** Why the table closed, once: reading it forgets it. */
export function takeEnded() {
  const r = ended;
  ended = null;
  return r;
}
export const hasEnded = () => ended !== null;

/** This phone's own key, made the first time it is needed. */
async function deviceKey() {
  await deviceKeyPref.ready;
  if (!deviceKeyPref.get()) deviceKeyPref.set(`${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`);
  return deviceKeyPref.get();
}

const cleanName = (name: string) => name.trim().slice(0, 20) || "Player";

/** Tables open on this Wi-Fi or hotspot that this app version can join. */
export async function findTables(native: NearbyNative, port = NEARBY_PORT): Promise<TableAd<TableInfo>[]> {
  return (await lookAround<TableInfo>(native, port)).filter((a) => a.info && typeof a.info.name === "string");
}

export async function openTable(native: NearbyNative, name: string, settings: Settings, port = NEARBY_PORT) {
  await leaveSession();
  const s = new HostSession(native, await deviceKey(), cleanName(name), settings);
  await s.open(port);
  current = s;
}

export async function joinTable(native: NearbyNative, address: string, name: string, port = NEARBY_PORT) {
  await leaveSession();
  const s = new GuestSession(native, await deviceKey(), cleanName(name), address, port);
  current = s;
  s.open();
}

/** Host: close the table for everyone. Guest: leave it. */
export async function leaveSession() {
  const s = current;
  current = null;
  if (s) await s.leave();
}

/** Host only. */
export const changeSettings = (s: Partial<Settings>) => current instanceof HostSession && current.change(s);
export const removeMember = (id: string) => current instanceof HostSession && current.kick(id);
export function startNearby(): string {
  if (!(current instanceof HostSession)) throw new Error("Only the host can start the game");
  return current.start();
}
/** The app went to the background or came back. */
export const sessionAwake = () => current instanceof HostSession && current.wake();

/** Guests are taken to a game the moment the host starts it. */
export const guestGame = (s: SessionState | null) => (s?.role === "guest" && s.playing ? s.gameId : null);

// ── Host ──

export class HostSession {
  private link: NearbyHost;
  private table: OfflineTable | null = null;
  private banned = new Set<string>();
  /** Who was online at the last look, to notice comings and goings. */
  private online = new Set<string>();
  private me: string;
  private view: SessionState;

  constructor(
    native: NearbyNative,
    key: string,
    private name: string,
    settings: Settings,
    /** Tests run several phones in one process, and watch them apart. */
    private tell: (s: SessionState | null) => void = publish,
  ) {
    this.me = nearbyId(key);
    this.view = {
      role: "host",
      status: "online",
      me: this.me,
      hostId: this.me,
      hostName: name,
      members: [{ id: this.me, name, online: true }],
      settings,
      gameId: null,
      playing: false,
      paused: false,
    };
    this.link = new NearbyHost(native, name, {
      onPeers: (p) => this.peers(p),
      onMessage: (k, d) => this.message(k, d),
      info: (): TableInfo => ({ name: this.name, players: this.view.members.length, playing: this.view.playing }),
    });
  }

  async open(port: number) {
    await this.link.start(port);
    this.tell(this.view);
  }

  /** Closed: whatever still arrives must not bring the table back. */
  private over = false;

  async leave() {
    this.table?.pause();
    this.drop();
    this.over = true;
    this.tell(null);
    await this.link.stop();
  }

  private drop() {
    if (this.view.gameId) setDriver(this.view.gameId, null);
  }

  private update(change: Partial<SessionState>) {
    if (this.over) return;
    this.view = { ...this.view, ...change };
    this.tell(this.view);
    this.broadcast({ k: "lobby", now: Date.now(), lobby: this.lobby() });
  }
  private lobby(): Lobby {
    const { hostId, hostName, members, settings, gameId, playing, paused } = this.view;
    return { hostId, hostName, members, settings, gameId, playing, paused };
  }
  private guests() {
    return this.link.peers.filter((p) => p.online).map((p) => p.key);
  }
  private broadcast(m: FromHost) {
    this.guests().forEach((k) => this.link.send(k, m));
  }

  change(s: Partial<Settings>) {
    this.update({ settings: { ...this.view.settings, ...s } });
  }

  kick(id: string) {
    const key = id.replace(/^near:/, "");
    this.banned.add(key);
    this.online.delete(key);
    this.link.remove(key, { k: "no", now: Date.now(), reason: "removed" } satisfies FromHost);
    if (this.view.playing) this.table?.leave(id);
    this.peers(this.link.peers);
  }

  wake() {
    this.link.wake();
  }

  /** Someone joined, dropped, came back or left. */
  private peers(list: Peer[]) {
    if (this.over) return;
    const now = Date.now();
    const gone = new Set(this.online);
    const ok: Peer[] = [];
    for (const p of list) {
      gone.delete(p.key);
      const id = nearbyId(p.key);
      const seated = this.view.playing && !!this.table?.has(id);
      const no: EndReason | null = this.banned.has(p.key)
        ? "removed"
        : this.view.playing && !seated
          ? "playing"
          : !this.view.playing && ok.length + 1 >= MAX_PLAYERS
            ? "full"
            : null;
      if (no) {
        this.link.remove(p.key, { k: "no", now, reason: no } satisfies FromHost);
        this.online.delete(p.key);
        continue;
      }
      ok.push(p);
    }
    // Only those who said goodbye are missing from the list: they left the game.
    for (const key of gone) {
      this.online.delete(key);
      if (this.view.playing) this.table?.leave(nearbyId(key));
    }
    const back: string[] = [];
    for (const p of ok) {
      const was = this.online.has(p.key);
      if (p.online && !was) {
        this.online.add(p.key);
        back.push(p.key);
      }
      if (this.view.playing && this.table) {
        if (!p.online) this.table.setAway(nearbyId(p.key));
      }
    }
    // Keep the drop on record, so coming back is noticed.
    ok.filter((p) => !p.online).forEach((p) => this.away.add(p.key));
    for (const p of ok) {
      if (p.online && this.away.delete(p.key) && !back.includes(p.key)) back.push(p.key);
    }
    this.update({
      members: [{ id: this.me, name: this.name, online: true }, ...ok.map((p) => ({ id: nearbyId(p.key), name: this.nameFor(p), online: p.online }))],
    });
    // A phone that was away missed everything: show it the game as it is now.
    const t = this.table;
    if (this.view.playing && t) {
      back.forEach((k) => {
        t.setOnline(nearbyId(k));
        this.link.send(k, { k: "ev", now: Date.now(), id: t.data.id, event: "room:players", payload: t.data.players } satisfies FromHost);
        this.showGame(k);
      });
    }
  }
  private away = new Set<string>();

  /** Two friends with the same name become "Rafi" and "Rafi 2", and stay that way. */
  private names = new Map<string, { asked: string; name: string }>();
  private nameFor(p: Peer) {
    const had = this.names.get(p.key);
    if (had?.asked === p.name) return had.name;
    this.names.delete(p.key);
    const used = new Set([this.name, ...[...this.names.values()].map((x) => x.name)]);
    const asked = cleanName(p.name);
    let name = asked;
    for (let i = 2; used.has(name); i++) name = `${asked} ${i}`;
    this.names.set(p.key, { asked: p.name, name });
    return name;
  }

  // ── The game ──

  start(): string {
    if (this.view.playing) throw new Error("A game is already running");
    const seated = this.view.members.filter((m) => m.online).map(({ id, name }) => ({ id, name }));
    if (seated.length + this.view.settings.bots < 2) throw new LocalError("You need at least one more player or a bot", 400);
    const id = newNearbyId();
    const table = OfflineTable.create(
      id,
      { ...this.view.settings, username: this.name },
      { onChange: (t) => this.changed(t), onPlayers: (t) => this.toAll(t.data.id, "room:players", t.data.players), onFinish: () => this.finished() },
      seated,
    );
    this.drop();
    this.table = table;
    setDriver(id, {
      request: (kind, action, body) => this.request(this.me, kind, action, body),
      act: async (event, payload) => this.act(this.me, event, payload),
      resume: () => {
        table.resume();
        if (this.view.paused) this.update({ paused: false });
      },
      pause: () => {
        if (table.finished) return;
        table.pause();
        this.update({ paused: true });
      },
    });
    this.update({ gameId: id, playing: true, paused: false });
    return id;
  }

  private changed(t: OfflineTable) {
    if (t !== this.table) return;
    if (t.finished) saveTableResult(t);
    localSocket(t.data.id).push("game:state", t.view(this.me));
    this.guests().forEach((k) => this.showGame(k));
  }

  /** Each guest sees the table from their own seat: only their own cards. */
  private showGame(key: string) {
    const t = this.table;
    const id = nearbyId(key);
    if (!t || !t.data.players.some((p) => p.clerk_user_id === id)) return;
    this.link.send(key, { k: "ev", now: Date.now(), id: t.data.id, event: "game:state", payload: t.view(id) } satisfies FromHost);
  }

  private toAll(id: string, event: string, payload: unknown, except?: string) {
    if (except !== this.me) localSocket(id).push(event, payload);
    this.guests()
      .filter((k) => nearbyId(k) !== except)
      .forEach((k) => this.link.send(k, { k: "ev", now: Date.now(), id, event, payload } satisfies FromHost));
  }

  private finished() {
    this.update({ playing: false, paused: false });
  }

  private async request(from: string, kind: string, action: string, body: any): Promise<unknown> {
    const t = this.table;
    if (!t) throw new LocalError("Game not found", 404);
    if (action === "/rematch") {
      if (from !== this.me) throw new LocalError("Only the host can start the game", 400);
      this.start();
      return { room: this.table!.data.room, created: true };
    }
    // The host's phone runs the game, so if the host quits it is over for everyone.
    if (action === "/quit") {
      if (from === this.me) t.end();
      else t.leave(from);
      return {};
    }
    const kicked = from === this.me ? /^\/players\/(near:[^/]+)\/kick$/.exec(action) : null;
    if (kicked) {
      this.kick(kicked[1]);
      return askTable(t, from, kind, "", {});
    }
    // Asking or playing means they are back at the table, as on the server.
    if (kind === "game" && from !== this.me) t.setOnline(from);
    const out = askTable(t, from, kind, action, body);
    if (action === "/roast") this.toAll(t.data.id, "room:updated", { room_id: t.data.id, roast_mode: !!body?.enabled });
    return out;
  }

  private act(from: string, event: string, payload: any): boolean {
    const t = this.table;
    const out = t && t.data.players.some((p) => p.clerk_user_id === from) ? tableAct(t, from, event, payload) : null;
    if (!t || !out) return false;
    this.toAll(t.data.id, event, out.payload, out.othersOnly ? from : undefined);
    return true;
  }

  private message(key: string, m: FromGuest) {
    if (this.over || !m || typeof m !== "object") return;
    const from = nearbyId(key);
    const reply = (r: { data?: unknown; error?: string; status?: number }) =>
      this.link.send(key, { k: "res", now: Date.now(), n: m.n, ...r } satisfies FromHost);
    if (m.id !== this.table?.data.id) return reply({ error: "Game not found", status: 404 });
    if (m.k === "act") return reply({ data: this.act(from, String(m.event), m.payload) });
    if (m.k === "req") {
      this.request(from, String(m.kind), String(m.action), m.body ?? {}).then(
        (data) => reply({ data }),
        (e) => reply({ error: e instanceof Error ? e.message : "That didn't work", status: e instanceof LocalError ? e.status : 400 }),
      );
    }
  }
}

// ── Guest ──

/** Move a game's times from the host's clock to this phone's. */
export function shiftTimes(g: GameState, by: number): GameState {
  const move = <T extends string | null | undefined>(iso: T): T => (iso ? (new Date(new Date(iso).getTime() + by).toISOString() as T) : iso);
  return {
    ...g,
    updated_at: move(g.updated_at),
    turn_deadline: move(g.turn_deadline),
    challenges: g.challenges?.map((c) => ({ ...c, created_at: move(c.created_at), expires_at: move(c.expires_at) })),
  };
}

export class GuestSession {
  private link: NearbyGuest;
  private view: SessionState;
  private waiting = new Map<number, { resolve: (v: any) => void; reject: (e: unknown) => void; timer: ReturnType<typeof setTimeout> }>();
  private n = 0;
  private room: Room | null = null;
  private players: RoomPlayer[] = [];
  private savedId: string | null = null;
  private reason: EndReason | null = null;

  constructor(
    native: NearbyNative,
    key: string,
    name: string,
    address: string,
    port: number,
    private quit: () => Promise<void> = leaveSession,
    private tell: (s: SessionState | null, ended?: EndReason) => void = (s, why) => {
      if (why) {
        ended = why;
        current = null;
      }
      publish(s);
    },
  ) {
    const me = nearbyId(key);
    this.view = {
      role: "guest",
      status: "connecting",
      me,
      hostId: "",
      hostName: "",
      members: [{ id: me, name, online: true }],
      settings: DEFAULT_SETTINGS,
      gameId: null,
      playing: false,
      paused: false,
    };
    this.link = new NearbyGuest(native, address, { key, name }, { onStatus: (s, h) => this.status(s, h), onMessage: (m) => this.message(m) }, port);
  }

  open() {
    this.tell(this.view);
    this.link.start();
  }

  async leave() {
    this.finish();
    this.tell(null);
    await this.link.stop();
  }

  /** Closed: whatever still arrives must not bring the table back. */
  private over = false;

  private finish() {
    this.over = true;
    if (this.view.gameId) setDriver(this.view.gameId, null);
    this.waiting.forEach((w) => {
      clearTimeout(w.timer);
      w.reject(new LocalError("The table is closed", 404));
    });
    this.waiting.clear();
  }

  private update(change: Partial<SessionState>) {
    this.view = { ...this.view, ...change };
    this.tell(this.view);
  }

  private status(s: GuestStatus, hostName: string) {
    if (this.over) return;
    if (s === "closed" || s === "lost" || s === "version") {
      this.finish();
      this.tell(null, this.reason ?? s);
      return;
    }
    this.update({ status: s, ...(hostName ? { hostName } : {}) });
  }

  private message(m: FromHost) {
    if (this.over || !m || typeof m !== "object") return;
    const by = Date.now() - m.now;
    if (m.k === "no") this.reason = m.reason;
    else if (m.k === "lobby") {
      const before = this.view.gameId;
      if (m.lobby.gameId !== before) {
        if (before) setDriver(before, null);
        if (m.lobby.gameId) this.enter(m.lobby.gameId);
      }
      this.update(m.lobby);
    } else if (m.k === "ev") {
      const payload = m.event === "game:state" ? shiftTimes(m.payload, by) : m.payload;
      if (m.event === "room:players") this.players = payload;
      if (m.event === "game:state") this.keep(payload);
      localSocket(m.id).push(m.event, payload);
    } else if (m.k === "res") {
      const w = this.waiting.get(m.n);
      if (!w) return;
      this.waiting.delete(m.n);
      clearTimeout(w.timer);
      if (m.error) return w.reject(new LocalError(m.error, m.status ?? 400));
      const d = m.data;
      if (d?.game_state) d.game_state = shiftTimes(d.game_state, by);
      if (d?.room) this.room = d.room;
      if (d?.players) this.players = d.players;
      w.resolve(d);
    }
  }

  private enter(id: string) {
    this.room = null;
    this.players = [];
    setDriver(id, {
      request: async (kind, action, body) => {
        // Leaving the game is leaving the table: a bot finishes for them.
        if (action === "/quit") {
          await this.quit();
          return {};
        }
        return this.ask({ k: "req", id, kind, action, body });
      },
      act: (event, payload) => this.ask({ k: "act", id, event, payload }).then(Boolean),
      // The clock runs on the host's phone.
      resume: () => {},
      pause: () => {},
    });
    // Know the table before the first card, so its result can be kept at the end.
    this.ask({ k: "req", id, kind: "rooms", action: "", body: {} }).catch(() => {});
  }

  private ask(m: Omit<Extract<FromGuest, { k: "req" }>, "n"> | Omit<Extract<FromGuest, { k: "act" }>, "n">): Promise<any> {
    const n = ++this.n;
    return new Promise((resolve, reject) => {
      if (!this.link.send({ ...m, n })) return reject(new LocalError("Reconnecting to the host's phone…", 0));
      const timer = setTimeout(() => {
        this.waiting.delete(n);
        reject(new LocalError("The host's phone didn't answer", 0));
      }, ANSWER_MS);
      this.waiting.set(n, { resolve, reject, timer });
    });
  }

  /** Save the final standings on this phone too. */
  private keep(g: GameState) {
    if (g.phase !== "finished" || this.savedId === g.room_id || !this.room || !this.players.length) return;
    this.savedId = g.room_id;
    keepResult({
      id: g.room_id,
      finishedAt: Date.now(),
      options: { ...this.view.settings, username: "" },
      room: { ...this.room, status: "finished" },
      players: this.players,
      state: g,
    });
  }
}

export { isNearbyRoom, NEARBY_VERSION };
