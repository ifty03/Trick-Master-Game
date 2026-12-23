// Phones talking to each other on the same Wi-Fi or hotspot, with no internet.
// One phone is the host; the others are guests. Every message is one line of
// JSON. This file only knows about connections, not about the card game.

import type { Address, NearbyNative } from "./native";

/** Every table listens here, so a guest can find it without typing anything. */
export const NEARBY_PORT = 47823;
/** The connection test uses its own, so it never shows up as a table. */
export const TEST_PORT = 47824;
/** Goes up when the messages change: phones on different versions can't play together. */
export const NEARBY_VERSION = 2;

const PING_MS = 2000;
/** Nothing heard for this long: the other phone is gone. */
const SILENT_MS = 9000;
/** A new connection must say who it is within this time. */
const HELLO_MS = 5000;
const RETRY_MS = 1500;
/** How long a guest keeps trying to get back to the host: a phone call or an app restart fits in. */
const GIVE_UP_MS = 3 * 60_000;
/** The first time, a phone that doesn't answer soon isn't there. */
const FIRST_TRY_MS = 12_000;
/** No attempt takes this long, so the app was asleep: that time doesn't count. */
const ASLEEP_MS = 25_000;

type Frame =
  | { t: "hello"; v: number; key: string; name: string }
  | { t: "welcome"; v: number; name: string }
  | { t: "sorry"; reason: "version" }
  /** Asked before joining: whose table is this? */
  | { t: "who" }
  | { t: "table"; v: number; d: unknown }
  | { t: "ping" }
  | { t: "bye" }
  | { t: "msg"; d: unknown };

const pack = (f: Frame) => JSON.stringify(f);
function unpack(text: string): Frame | null {
  try {
    const f = JSON.parse(text);
    return f && typeof f.t === "string" ? f : null;
  } catch {
    return null;
  }
}

// ── Finding a table ──

/** Interfaces that lead to the mobile network or a VPN, never to a friend's phone. */
const NOT_LOCAL = /^(rmnet|ccmni|pdp_ip|v4-|clat|tun|ppp|ipsec|utun|dummy)/;

/** This phone's addresses on Wi-Fi or its own hotspot. */
export const localAddresses = (list: Address[]) =>
  list.filter((a) => !NOT_LOCAL.test(a.name) && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address));

/** Every address near this one (at most 254): one of them may be the host. */
export function neighbours({ address, prefix }: Address): string[] {
  const own = address.split(".").reduce((n, x) => n * 256 + Number(x), 0);
  const size = 2 ** (32 - Math.min(30, Math.max(24, prefix)));
  const start = Math.floor(own / size) * size;
  const out: string[] = [];
  for (let n = start + 1; n < start + size - 1; n++) {
    if (n !== own) out.push([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join("."));
  }
  return out;
}

/** Addresses of the tables open on this network. */
export async function findHosts(native: NearbyNative, port = NEARBY_PORT): Promise<string[]> {
  const mine = localAddresses(await native.getAddresses());
  const hosts = [...new Set(mine.flatMap(neighbours))];
  return hosts.length ? native.scan(hosts, port, 1200) : [];
}

/** A table seen on this network. */
export interface TableAd<T = any> {
  address: string;
  version: number;
  info: T;
}

/** Find the tables on this network and ask each whose it is. */
export async function lookAround<T>(native: NearbyNative, port = NEARBY_PORT): Promise<TableAd<T>[]> {
  const hosts = await findHosts(native, port);
  const ads = await Promise.all(hosts.map((h) => askTable<T>(native, h, port)));
  return ads.filter((a): a is TableAd<T> => a !== null);
}

async function askTable<T>(native: NearbyNative, address: string, port: number): Promise<TableAd<T> | null> {
  // The answer can arrive before connect() has told us our connection's id.
  const lines: { id: number; text: string }[] = [];
  let id: number | null = null;
  let answer: (ad: TableAd<T> | null) => void = () => {};
  const read = () => {
    for (const l of lines) {
      const f = l.id === id ? unpack(l.text) : null;
      if (f?.t === "table") answer({ address, version: f.v, info: f.d as T });
    }
  };
  const sub = native.addListener("onLine", (l) => {
    lines.push(l);
    read();
  });
  try {
    id = await native.connect(address, port, 2000);
    const got = new Promise<TableAd<T> | null>((resolve) => {
      answer = resolve;
      setTimeout(() => resolve(null), 2000);
    });
    native.send(id, pack({ t: "who" }));
    read();
    return await got;
  } catch {
    return null;
  } finally {
    sub.remove();
    if (id !== null) native.close(id).catch(() => {});
  }
}

// ── Host ──

export interface Peer {
  /** Stays the same when a guest drops and comes back. */
  key: string;
  name: string;
  online: boolean;
}

export interface HostEvents {
  onPeers?: (peers: Peer[]) => void;
  onMessage?: (key: string, data: any) => void;
  /** What someone looking for tables is told about this one. */
  info?: () => unknown;
}

export class NearbyHost {
  private port = NEARBY_PORT;
  private subs: { remove: () => void }[] = [];
  private conns = new Map<number, { key: string | null; heard: number }>();
  private people = new Map<string, Peer & { conn: number | null }>();
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private native: NearbyNative,
    private name: string,
    private events: HostEvents,
  ) {}

  get peers(): Peer[] {
    return [...this.people.values()].map(({ key, name, online }) => ({ key, name, online }));
  }

  async start(port = NEARBY_PORT) {
    this.port = port;
    this.subs = [
      this.native.addListener("onAccept", ({ id }) => this.conns.set(id, { key: null, heard: Date.now() })),
      this.native.addListener("onLine", ({ id, text }) => this.heard(id, text)),
      this.native.addListener("onClose", ({ id }) => this.dropped(id)),
    ];
    try {
      await this.native.listen(port);
    } catch (e) {
      this.subs.forEach((s) => s.remove());
      this.subs = [];
      throw e;
    }
    this.timer = setInterval(() => this.check(), PING_MS);
  }

  /** Close the table for everyone. */
  async stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.people.forEach((p) => p.conn !== null && this.native.send(p.conn, pack({ t: "bye" })));
    // Let the goodbye leave before the connection does.
    await new Promise((r) => setTimeout(r, 150));
    this.subs.forEach((s) => s.remove());
    this.subs = [];
    this.conns.clear();
    await this.native.stop();
  }

  /** Back from the background: nobody was silent, we were just not listening. */
  async wake() {
    const now = Date.now();
    this.conns.forEach((c) => (c.heard = now));
    // The phone may have closed our ear meanwhile. The old one can take a moment to let go.
    for (let i = 0; i < 6 && this.timer; i++) {
      try {
        await this.native.listen(this.port);
        return;
      } catch {
        await new Promise((r) => setTimeout(r, 500));
      }
    }
  }

  /** Send someone away, with a last message saying why. */
  remove(key: string, why?: unknown) {
    const conn = this.people.get(key)?.conn;
    this.people.delete(key);
    if (conn === null || conn === undefined) return;
    if (why !== undefined) this.native.send(conn, pack({ t: "msg", d: why }));
    this.native.send(conn, pack({ t: "bye" }));
    const c = this.conns.get(conn);
    if (c) c.key = null;
    setTimeout(() => this.native.close(conn).catch(() => {}), 300);
  }

  send(key: string, data: unknown) {
    const conn = this.people.get(key)?.conn;
    if (conn === null || conn === undefined) return false;
    this.native.send(conn, pack({ t: "msg", d: data }));
    return true;
  }

  private heard(id: number, text: string) {
    const c = this.conns.get(id);
    if (!c) return;
    c.heard = Date.now();
    const f = unpack(text);
    if (!f) return;
    if (f.t === "who" && c.key === null) {
      return this.native.send(id, pack({ t: "table", v: NEARBY_VERSION, d: this.events.info?.() ?? null }));
    }
    if (f.t === "hello" && c.key === null) return this.hello(id, f);
    if (c.key === null) return; // must say hello first
    if (f.t === "msg") this.events.onMessage?.(c.key, f.d);
    if (f.t === "bye") {
      this.people.delete(c.key);
      c.key = null;
      this.native.close(id).catch(() => {});
      this.events.onPeers?.(this.peers);
    }
  }

  private hello(id: number, f: { v: number; key: string; name: string }) {
    if (f.v !== NEARBY_VERSION) {
      this.native.send(id, pack({ t: "sorry", reason: "version" }));
      return;
    }
    const key = String(f.key).slice(0, 40);
    const before = this.people.get(key);
    // The same phone came back before we noticed it had gone: drop the old line.
    if (before?.conn !== null && before?.conn !== undefined) {
      const old = before.conn;
      this.conns.delete(old);
      this.native.close(old).catch(() => {});
    }
    this.conns.get(id)!.key = key;
    this.people.set(key, { key, name: String(f.name).slice(0, 20), online: true, conn: id });
    this.native.send(id, pack({ t: "welcome", v: NEARBY_VERSION, name: this.name }));
    this.events.onPeers?.(this.peers);
  }

  private dropped(id: number) {
    const c = this.conns.get(id);
    this.conns.delete(id);
    const p = c?.key ? this.people.get(c.key) : undefined;
    if (!p || p.conn !== id) return;
    p.online = false;
    p.conn = null;
    this.events.onPeers?.(this.peers);
  }

  private check() {
    const now = Date.now();
    for (const [id, c] of [...this.conns]) {
      if (now - c.heard > (c.key === null ? HELLO_MS : SILENT_MS)) {
        this.native.close(id).catch(() => {});
        this.dropped(id);
      } else if (c.key !== null) this.native.send(id, pack({ t: "ping" }));
    }
  }
}

// ── Guest ──

export type GuestStatus = "connecting" | "online" | "reconnecting" | "closed" | "lost" | "version";

export interface GuestEvents {
  onStatus?: (status: GuestStatus, hostName: string) => void;
  onMessage?: (data: any) => void;
  /** The host may have a new address after its Wi-Fi changed: look for it. */
  locate?: () => Promise<string | null>;
}

export class NearbyGuest {
  private tries = 0;
  private triedAt = 0;
  private everOnline = false;
  private subs: { remove: () => void }[] = [];
  private conn: number | null = null;
  private heardAt = 0;
  private lostAt = 0;
  private pinger: ReturnType<typeof setInterval> | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private done = false;
  private hostName = "";
  /** Lines can arrive a moment before connect() has told us our connection's id. */
  private early: { id: number; text: string }[] = [];
  status: GuestStatus = "connecting";

  constructor(
    private native: NearbyNative,
    private host: string,
    private me: { key: string; name: string },
    private events: GuestEvents,
    private port = NEARBY_PORT,
  ) {}

  start() {
    this.subs = [
      this.native.addListener("onLine", ({ id, text }) => {
        if (id === this.conn) this.heard(text);
        else if (this.conn === null) this.early.push({ id, text });
      }),
      this.native.addListener("onClose", ({ id }) => id === this.conn && this.dropped()),
    ];
    this.lostAt = this.triedAt = Date.now();
    this.pinger = setInterval(() => {
      if (this.conn === null) return;
      if (Date.now() - this.heardAt > SILENT_MS) {
        this.native.close(this.conn).catch(() => {});
        this.dropped();
      } else if (this.status === "online") this.native.send(this.conn, pack({ t: "ping" }));
    }, PING_MS);
    this.open();
  }

  send(data: unknown) {
    if (this.conn === null || this.status !== "online") return false;
    this.native.send(this.conn, pack({ t: "msg", d: data }));
    return true;
  }

  /** The app is on screen again: check the line at once instead of waiting. */
  wake() {
    if (this.done) return;
    if (this.conn !== null) {
      // Nobody was silent, we were asleep. A few seconds to prove the line still works.
      this.heardAt = Math.max(this.heardAt, Date.now() - SILENT_MS + 4500);
      this.native.send(this.conn, pack({ t: "ping" }));
    } else if (this.retry) {
      clearTimeout(this.retry);
      this.retry = null;
      this.lostAt = this.triedAt = Date.now();
      this.open();
    }
  }

  /** Leave the table. */
  async stop() {
    if (this.conn !== null) {
      this.native.send(this.conn, pack({ t: "bye" }));
      await new Promise((r) => setTimeout(r, 150));
    }
    this.end("closed", false);
  }

  private async open() {
    this.retry = null;
    if (this.done) return;
    try {
      this.tries += 1;
      if (this.everOnline && this.tries % 4 === 0) {
        const moved = await this.events.locate?.().catch(() => null);
        if (moved) this.host = moved;
        if (this.done) return;
      }
      const id = await this.native.connect(this.host, this.port, 5000);
      if (this.done) {
        this.native.close(id).catch(() => {});
        return;
      }
      this.conn = id;
      this.heardAt = Date.now();
      this.native.send(id, pack({ t: "hello", v: NEARBY_VERSION, key: this.me.key, name: this.me.name }));
      this.early.splice(0).forEach((e) => e.id === id && this.heard(e.text));
    } catch {
      this.again();
    }
  }

  private heard(text: string) {
    this.heardAt = Date.now();
    const f = unpack(text);
    if (!f) return;
    if (f.t === "welcome") {
      this.hostName = f.name;
      this.everOnline = true;
      this.tries = 0;
      this.set("online");
    } else if (f.t === "sorry") this.end("version");
    else if (f.t === "bye") this.end("closed");
    else if (f.t === "msg") this.events.onMessage?.(f.d);
  }

  private dropped() {
    this.conn = null;
    if (this.done) return;
    if (this.status === "online") {
      this.lostAt = this.triedAt = Date.now();
      this.set("reconnecting");
    }
    this.again();
  }

  private again() {
    if (this.done) return;
    const now = Date.now();
    if (now - this.triedAt > ASLEEP_MS) this.lostAt += now - this.triedAt;
    this.triedAt = now;
    if (now - this.lostAt > (this.everOnline ? GIVE_UP_MS : FIRST_TRY_MS)) return this.end("lost");
    if (this.retry) clearTimeout(this.retry);
    this.retry = setTimeout(() => this.open(), RETRY_MS);
  }

  private end(status: GuestStatus, tell = true) {
    if (this.done) return;
    this.done = true;
    if (this.pinger) clearInterval(this.pinger);
    if (this.retry) clearTimeout(this.retry);
    this.subs.forEach((s) => s.remove());
    this.subs = [];
    if (this.conn !== null) this.native.close(this.conn).catch(() => {});
    this.conn = null;
    if (tell) this.set(status);
    else this.status = status;
  }

  private set(status: GuestStatus) {
    this.status = status;
    this.events.onStatus?.(status, this.hostName);
  }
}
