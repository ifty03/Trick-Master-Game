// Offline play. The game screens ask for things by path (apiFetch) and listen for
// live updates (a socket). For a table that lives on this phone, both are answered
// here instead of by the server, so the same screens work with no internet.

import AsyncStorage from "@react-native-async-storage/async-storage";
import type { GameState, Room, RoomPlayer } from "@/types/game";
import { deviceKeyPref } from "@/lib/prefs";
import { isEmoteId } from "./rules/emotes";
import { OFFLINE_ME, OfflineTable, type TableData, type TableOptions } from "./table";

export { OFFLINE_ME } from "./table";
export type { TableOptions } from "./table";

const PREFIX = "offline-";
const NEARBY_PREFIX = "offline-near-";
const SAVED_KEY = "offline.table";
const HISTORY_KEY = "offline.history";
const HISTORY_MAX = 20;

/** True for a table that runs on this phone. */
export const isLocalRoom = (id: unknown): id is string => typeof id === "string" && id.startsWith(PREFIX);

/** True for a game with friends nearby: it runs on the host's phone. */
export const isNearbyRoom = (id: unknown): id is string => typeof id === "string" && id.startsWith(NEARBY_PREFIX);
export const newNearbyId = () => `${NEARBY_PREFIX}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/**
 * The id others see for a phone. The key itself is what lets a phone take its
 * seat back, so only a fingerprint of it may ever reach the other players.
 */
export const nearbyId = (deviceKey: string) => `near:${fingerprint(deviceKey, 1)}${fingerprint(deviceKey, 2)}`;
function fingerprint(text: string, seed: number) {
  let a = 0xdeadbeef ^ seed;
  let b = 0x41c6ce57 ^ seed;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
/** Who you are at a table without a server. */
export const localMe = (roomId: string) => (isNearbyRoom(roomId) ? nearbyId(deviceKeyPref.get()) : OFFLINE_ME);

/**
 * Answers for one nearby table (lib/nearby/session.ts): directly on the host's
 * phone, or by asking the host from a guest's. Solo tables need none.
 */
export interface TableDriver {
  request: (kind: string, action: string, body: any) => Promise<unknown>;
  act: (event: string, payload: any) => Promise<boolean>;
  resume: () => void;
  pause: () => void;
}
const drivers = new Map<string, TableDriver>();
export const setDriver = (roomId: string, driver: TableDriver | null) => {
  if (driver) drivers.set(roomId, driver);
  else drivers.delete(roomId);
};

/** A finished offline game, kept on the phone only. */
export interface OfflineResult {
  id: string;
  finishedAt: number;
  options: TableOptions;
  room: Room;
  players: RoomPlayer[];
  state: GameState;
}

// ── Live updates: the few socket methods the screens use ──

type Listener = (payload: any) => void;
type Ack = (err: unknown, res: unknown) => void;

class LocalSocket {
  readonly connected = true;
  private listeners = new Map<string, Set<Listener>>();
  constructor(private roomId: string) {}

  on(event: string, fn: Listener) {
    const set = this.listeners.get(event) ?? new Set();
    set.add(fn);
    this.listeners.set(event, set);
    return this;
  }
  off(event: string, fn: Listener) {
    this.listeners.get(event)?.delete(fn);
    return this;
  }
  timeout(_ms: number) {
    return this;
  }
  /** Tell the screens something happened. */
  push(event: string, payload: unknown) {
    [...(this.listeners.get(event) ?? [])].forEach((fn) => fn(payload));
  }
  /** Something this player sent (a roast or an emote). */
  emit(event: string, payload: any, ack?: Ack) {
    const driver = drivers.get(this.roomId);
    const table = tables.get(this.roomId);
    const solo = () => {
      const out = table ? tableAct(table, OFFLINE_ME, event, payload) : null;
      if (out && !out.othersOnly) this.push(event, out.payload);
      return !!out;
    };
    (driver ? driver.act(event, payload) : Promise.resolve(solo()))
      .catch(() => false)
      .then((ok) => ack?.(null, ok ? { ok } : { ok, reason: "Nothing to roast them for" }));
    return this;
  }
}

/** A roast or an emote from one player: what the others should be told, or null if it isn't allowed. */
export function tableAct(table: OfflineTable, from: string, event: string, payload: any): { payload: unknown; othersOnly: boolean } | null {
  // The sender already shows their own emotes and hits.
  if (event === "emote") return isEmoteId(payload?.emote) ? { payload: { from_id: from, emote: payload.emote }, othersOnly: true } : null;
  if (event === "roast:hit") {
    if (!table.roastHit(from, payload?.targetId, payload?.type)) return null;
    return { payload: { from_id: from, target_id: payload.targetId, type: payload.type }, othersOnly: true };
  }
  if (event === "roast:nickname") {
    if (!table.roastNickname(from, payload?.targetId, payload?.nickname)) return null;
    return { payload: { from_id: from, target_id: payload.targetId, nickname: payload.nickname }, othersOnly: false };
  }
  if (event === "roast:revenge") return { payload: { from_id: from }, othersOnly: false };
  return null;
}

const sockets = new Map<string, LocalSocket>();
export function localSocket(roomId: string): LocalSocket {
  let s = sockets.get(roomId);
  if (!s) sockets.set(roomId, (s = new LocalSocket(roomId)));
  return s;
}

// ── Tables, the saved game and the history ──

const tables = new Map<string, OfflineTable>();

/** Storage writes run one after another, so an older save never lands last. */
let writing: Promise<unknown> = Promise.resolve();
const queue = (job: () => Promise<unknown>) => (writing = writing.then(job, job).catch(() => {}));

const hooks = {
  onChange(table: OfflineTable) {
    if (table.finished) {
      // A roast after the final whistle still counts in the saved result.
      if (table.data.room.status === "finished") saveResult(table);
    } else {
      const json = JSON.stringify(table.data);
      queue(() => AsyncStorage.setItem(SAVED_KEY, json));
    }
    localSocket(table.data.id).push("game:state", table.view());
  },
  onFinish(_table: OfflineTable) {
    queue(() => AsyncStorage.removeItem(SAVED_KEY));
  },
};

async function readJson<T>(key: string): Promise<T | null> {
  await writing;
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function saveResult(table: OfflineTable) {
  const d = table.data;
  keepResult({ id: d.id, finishedAt: d.updatedAt, options: d.options, room: d.room, players: d.players, state: table.view(localMe(d.id)) });
}

export const saveTableResult = saveResult;

/** Add a finished game to this phone's history. */
export function keepResult(result: OfflineResult) {
  queue(async () => {
    const raw = await AsyncStorage.getItem(HISTORY_KEY).catch(() => null);
    let list: OfflineResult[] = [];
    try {
      list = raw ? JSON.parse(raw) : [];
    } catch {
      // an unreadable history starts again
    }
    const next = [result, ...list.filter((r) => r.id !== result.id)].slice(0, HISTORY_MAX);
    await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  });
}

/** Finished offline games, newest first. */
export const offlineHistory = async () => (await readJson<OfflineResult[]>(HISTORY_KEY)) ?? [];

/** The unfinished game waiting on this phone, if any. */
export const savedTable = () => readJson<TableData>(SAVED_KEY);

/** Deal a new offline game. It replaces an unfinished one. */
export function startOffline(options: TableOptions): string {
  const id = `${PREFIX}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  tables.forEach((t) => t.pause());
  tables.clear();
  const table = OfflineTable.create(id, options, hooks);
  tables.set(id, table);
  const json = JSON.stringify(table.data);
  queue(() => AsyncStorage.setItem(SAVED_KEY, json));
  return id;
}

async function findTable(id: string): Promise<OfflineTable | null> {
  const open = tables.get(id);
  if (open) return open;
  const data = await savedTable();
  // Someone else may have opened it while the phone was reading.
  if (tables.has(id)) return tables.get(id)!;
  if (!data || data.id !== id) return null;
  const table = new OfflineTable(data, hooks);
  tables.set(id, table);
  return table;
}

/** The table is on screen: its clock runs until the returned function is called. */
export function watchTable(id: string): { resume: () => void; pause: () => void } {
  const driver = drivers.get(id);
  if (driver) return driver;
  let on = false;
  return {
    resume: () => {
      on = true;
      findTable(id).then((t) => {
        if (on) t?.resume();
      });
    },
    pause: () => {
      on = false;
      tables.get(id)?.pause();
    },
  };
}

// ── The requests the game screens make ──

const PATH = /^\/(rooms|game)\/(offline-[^/?]+)(\/[^?]*)?$/;

export class LocalError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** Answers a request about an offline table, or returns null for any other path. */
export function localRequest(path: string, init: RequestInit = {}): Promise<unknown> | null {
  const m = PATH.exec(path);
  if (!m) return null;
  const body = typeof init.body === "string" ? JSON.parse(init.body) : {};
  const driver = drivers.get(m[2]);
  return driver ? driver.request(m[1], m[3] ?? "", body) : answer(m[1], m[2], m[3] ?? "", body);
}

async function answer(kind: string, id: string, action: string, body: any): Promise<unknown> {
  const table = await findTable(id);
  if (!table) {
    const old = (await offlineHistory()).find((r) => r.id === id);
    if (!old) throw new LocalError("Game not found", 404);
    if (action === "/rematch") {
      if (isNearbyRoom(id)) throw new LocalError("This table is closed", 400);
      return rematch(old.options);
    }
    if (kind === "rooms") return { room: old.room, players: old.players };
    return { game_state: old.state, players: old.players, roast_mode: !!old.room.roast_mode };
  }
  if (action === "/rematch") return rematch(table.data.options);
  if (action === "/quit") table.pause(); // the game stays saved
  return askTable(table, OFFLINE_ME, kind, action, body);
}

/** One player's request at a table on this phone. */
export function askTable(table: OfflineTable, me: string, kind: string, action: string, body: any): unknown {
  const d = table.data;
  const host = d.room.creator_id === me;
  const seat = /^\/players\/([^/]+)\/(autopilot|kick)$/.exec(action);
  try {
    if (kind === "rooms") {
      if (action === "/roast") {
        if (!host) throw new Error("Only the host can do this");
        table.setRoast(!!body.enabled);
      }
      return { room: d.room, players: d.players };
    }
    if ((action === "/end" || seat) && !host) throw new Error("Only the host can do this");
    if (action === "/shuffle-deal") table.dealCards(me);
    else if (action === "/bid") table.bid(me, Number(body.bid));
    else if (action === "/play") table.play(me, Number(body.card));
    else if (action === "/next-round") table.markReady(me);
    else if (action === "/challenge") table.challenge(me, String(body.target_id));
    else if (action === "/challenge/respond") table.answer(me, !!body.accept);
    else if (action === "/challenge/done") table.challengeDone(me);
    else if (action === "/end") table.end();
    else if (seat?.[2] === "autopilot") table.autopilot(seat[1]);
    else if (seat?.[2] === "kick") table.leave(seat[1]);
    else if (action) throw new Error("This isn't available offline");
  } catch (e) {
    throw new LocalError(e instanceof Error ? e.message : "That didn't work", 400);
  }
  return { game_state: table.view(me), players: table.data.players, roast_mode: !!table.data.room.roast_mode };
}

function rematch(options: TableOptions) {
  const id = startOffline(options);
  return { room: tables.get(id)!.data.room, created: true };
}
