#!/usr/bin/env node
// Synthesizes the game's sound effects into assets/sounds/*.wav.
// Every sound is generated here from scratch (no samples), so there is no licence
// to track. Re-run after tweaking: `node scripts/generate-sounds.js`.
//
// Bengali flavour: tabla (bayan + dayan), ghungroo ankle bells, sitar plucks
// (Karplus-Strong with a jawari buzz) over a tanpura-style drone, wooden khol taps.
/* eslint-disable no-console */
const fs = require("fs");
const path = require("path");

const SR = 44100;
const OUT = path.join(__dirname, "..", "assets", "sounds");

// ── tiny DSP kit ────────────────────────────────────────────────────────────
let seed = 1234567;
const rand = () => {
  // deterministic, so re-running gives identical files
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const noise = () => rand() * 2 - 1;
const buf = (sec) => new Float32Array(Math.ceil(sec * SR));
const mixInto = (dst, src, at = 0, gain = 1) => {
  const o = Math.round(at * SR);
  for (let i = 0; i < src.length && o + i < dst.length; i++) if (o + i >= 0) dst[o + i] += src[i] * gain;
  return dst;
};
const env = (i, attack, decay) => {
  const t = i / SR;
  return t < attack ? t / attack : Math.exp(-(t - attack) / decay);
};
/** One-pole low/high pass and a simple biquad band-pass. */
function lowpass(x, fc) {
  const a = Math.exp((-2 * Math.PI * fc) / SR);
  let y = 0;
  return x.map((v) => (y = (1 - a) * v + a * y));
}
function highpass(x, fc) {
  const lp = lowpass(x, fc);
  return x.map((v, i) => v - lp[i]);
}
function bandpass(x, fcAt, q = 2) {
  // fcAt: number or (i) => centre frequency, for sweeps
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const fc = typeof fcAt === "function" ? fcAt(i) : fcAt;
    const w = (2 * Math.PI * fc) / SR;
    const alpha = Math.sin(w) / (2 * q);
    const b0 = alpha, b2 = -alpha, a0 = 1 + alpha, a1 = -2 * Math.cos(w), a2 = 1 - alpha;
    const v = (b0 * x[i] + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v;
    y[i] = v;
  }
  return y;
}
function normalize(x, peak = 0.89) {
  let m = 0;
  for (const v of x) m = Math.max(m, Math.abs(v));
  if (m === 0) return x;
  const g = peak / m;
  return x.map((v) => v * g);
}
function fadeOut(x, sec = 0.02) {
  const n = Math.min(x.length, Math.round(sec * SR));
  for (let i = 0; i < n; i++) x[x.length - 1 - i] *= i / n;
  return x;
}
function trim(x, threshold = 0.0005) {
  let end = x.length;
  while (end > 1 && Math.abs(x[end - 1]) < threshold) end--;
  return x.slice(0, Math.min(x.length, end + Math.round(0.01 * SR)));
}

// ── instruments ─────────────────────────────────────────────────────────────
/** Pitched partials with independent decays: the basis of tabla and bells. */
function partials(sec, list, attack = 0.002) {
  const x = buf(sec);
  for (const { f, a, d, glide = 0 } of list) {
    let ph = rand() * Math.PI * 2;
    for (let i = 0; i < x.length; i++) {
      const t = i / SR;
      const freq = f * (1 + glide * Math.exp(-t / 0.06));
      ph += (2 * Math.PI * freq) / SR;
      x[i] += a * Math.sin(ph) * env(i, attack, d);
    }
  }
  return x;
}
/** Dayan "na/ta": bright ringing right-hand drum, near-harmonic partials. */
const dayan = (f = 520, ring = 0.45) => {
  const x = partials(ring * 2.2, [
    { f, a: 1, d: ring },
    { f: f * 2, a: 0.55, d: ring * 0.7 },
    { f: f * 3, a: 0.35, d: ring * 0.5 },
    { f: f * 4.1, a: 0.2, d: ring * 0.3 },
    { f: f * 5.3, a: 0.1, d: ring * 0.15 },
  ]);
  // finger strike
  const hit = highpass(buf(0.02).map((_, i) => noise() * env(i, 0.0005, 0.004)), 2000);
  return mixInto(x, hit, 0, 0.6);
};
/** Bayan "ge": the left-hand bass drum with its signature downward pitch glide. */
const bayan = (f = 85, ring = 0.5) =>
  partials(ring * 2.5, [
    { f, a: 1, d: ring, glide: 0.45 },
    { f: f * 1.5, a: 0.3, d: ring * 0.4, glide: 0.45 },
    { f: f * 2.02, a: 0.2, d: ring * 0.3, glide: 0.4 },
  ], 0.003);
/** "Dha" = both drums together. */
const dha = (f = 520) => mixInto(mixInto(buf(1.4), dayan(f, 0.4)), bayan(), 0, 0.9);
/** Ghungroo: a cluster of tiny bells shaken once. */
function ghungroo(sec = 0.5, bells = 7, spread = 0.08) {
  const x = buf(sec + spread + 0.3);
  for (let b = 0; b < bells; b++) {
    const f = 4200 + rand() * 3800;
    const bell = partials(0.35, [
      { f, a: 1, d: 0.07 + rand() * 0.06 },
      { f: f * 1.47, a: 0.5, d: 0.04 },
      { f: f * 2.09, a: 0.25, d: 0.03 },
    ], 0.0008);
    mixInto(x, bell, rand() * spread, 0.5 + rand() * 0.5);
  }
  // metallic rattle
  const rattle = highpass(buf(sec).map((_, i) => noise() * env(i, 0.002, 0.05)), 5000);
  return mixInto(x, rattle, 0, 0.15);
}
/** Sitar-like pluck: Karplus-Strong with a buzzing bridge (jawari) and chikari shimmer. */
function sitar(freq, sec = 1.6, opts = {}) {
  const { bendTo = null, bendAt = 0.25, bright = 0.9985, buzz = 0.35 } = opts;
  const x = buf(sec);
  const maxN = Math.ceil(SR / Math.min(freq, bendTo ?? freq)) + 2;
  const line = new Float32Array(maxN);
  let n = Math.round(SR / freq);
  for (let i = 0; i < n; i++) line[i] = noise() * (1 - i / n) + noise() * 0.3;
  let idx = 0, last = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    if (bendTo && t > bendAt) {
      // meend: slide the string's pitch, as a sitar player pulls the string
      const k = Math.min(1, (t - bendAt) / 0.35);
      const f = freq + (bendTo - freq) * (k * k * (3 - 2 * k));
      n = Math.max(2, Math.min(maxN - 1, Math.round(SR / f)));
    }
    const cur = line[idx % n];
    const next = line[(idx + 1) % n];
    // The loop itself stays linear (and so stable): it loses a little each pass.
    line[idx % n] = bright * 0.5 * (cur + next);
    idx++;
    // jawari: the buzzing bridge, as a waveshaper on the output only
    const shaped = cur + buzz * (Math.tanh(3 * cur) - cur * 0.8);
    x[i] = shaped + (cur - last) * 0.5; // a little pick brightness
    last = cur;
  }
  // body resonance
  const body = bandpass(x, freq * 2, 1.2);
  return mixInto(highpass(x, 90), body, 0, 0.4);
}
/** Tanpura-style drone: slowly beating Pa and Sa with a soft swell. */
function drone(sa, sec) {
  const x = buf(sec);
  const voices = [sa / 2, sa * 0.75, sa / 2 * 1.003, sa];
  voices.forEach((f, k) => {
    let ph = rand() * 6.28;
    for (let i = 0; i < x.length; i++) {
      const t = i / SR;
      ph += (2 * Math.PI * f) / SR;
      const sw = Math.min(1, t / 0.35) * Math.min(1, (sec - t) / 0.6);
      let s = 0;
      for (let h = 1; h <= 6; h++) s += Math.sin(ph * h) / (h * h * 0.8);
      x[i] += s * sw * (k === 1 ? 0.5 : 0.7);
    }
  });
  return lowpass(x, 2400);
}
/** Card noises. */
function flick(dur = 0.06, centre = 3500) {
  const x = buf(dur + 0.02).map((_, i) => noise() * env(i, 0.002, dur / 3));
  return bandpass(x, (i) => centre * (1.3 - 0.5 * (i / x.length)), 1.4);
}
function thump(f = 120, d = 0.06) {
  return partials(d * 5, [{ f, a: 1, d, glide: 0.6 }], 0.001);
}
function clink(f = 2400, d = 0.18) {
  return partials(d * 4, [
    { f, a: 1, d },
    { f: f * 1.53, a: 0.6, d: d * 0.7 },
    { f: f * 2.71, a: 0.35, d: d * 0.4 },
    { f: f * 4.07, a: 0.15, d: d * 0.25 },
  ], 0.0005);
}

// Sa = C#4. Notes of Raag Yaman (Sa Re Ga Ma# Pa Dha Ni) relative to Sa.
const SA = 277.18;
const st = (semis) => SA * Math.pow(2, semis / 12);
const YAMAN = { Ni_: -1, Sa: 0, Re: 2, Ga: 4, Ma: 6, Pa: 7, Dha: 9, Ni: 11, Sa2: 12, Re2: 14, Ga2: 16 };

// ── the sounds ──────────────────────────────────────────────────────────────
const SOUNDS = {
  /** Riffle shuffle, then a bridge. */
  shuffle() {
    const x = buf(1.1);
    const n = 30;
    for (let k = 0; k < n; k++) {
      const p = k / n;
      const t = 0.03 + 0.55 * (p + 0.25 * Math.sin(p * Math.PI) * 0.5);
      mixInto(x, flick(0.018, 2600 + rand() * 2200), t, 0.55 + 0.45 * Math.sin(p * Math.PI));
    }
    const rush = bandpass(buf(0.35).map((_, i) => noise() * env(i, 0.12, 0.08)), 2200, 0.8);
    mixInto(x, rush, 0.62, 0.6);
    mixInto(x, flick(0.05, 1800), 0.92, 0.7);
    return x;
  },
  /** One card dealt across the table. */
  deal() {
    return mixInto(flick(0.07, 3800), thump(160, 0.02), 0.045, 0.35);
  },
  /** A card slapped down on the felt. */
  slap() {
    const x = buf(0.25);
    mixInto(x, flick(0.03, 2400), 0, 1);
    mixInto(x, thump(115, 0.05), 0.004, 0.9);
    return x;
  },
  /** Bid sealed: wax-stamp thud and a brass clink. */
  seal() {
    const x = buf(0.7);
    mixInto(x, thump(90, 0.07), 0, 1);
    mixInto(x, clink(2350, 0.2), 0.012, 0.45);
    return x;
  },
  /** Your turn: tabla "na" with a ghungroo shake. */
  turn() {
    const x = buf(1.0);
    mixInto(x, dayan(560, 0.45), 0, 0.9);
    mixInto(x, ghungroo(0.4, 6, 0.06), 0.02, 0.35);
    return x;
  },
  /** Clock tick in the last seconds of your turn: wooden khol tap. */
  tick() {
    const x = partials(0.15, [
      { f: 980, a: 1, d: 0.025 },
      { f: 2150, a: 0.4, d: 0.012 },
    ], 0.0005);
    return mixInto(x, highpass(buf(0.01).map(() => noise() * 0.5), 3000), 0, 0.4);
  },
  /** The winning trick sweeps to its owner. */
  sweep() {
    const len = 0.55;
    const x = buf(len).map((_, i) => noise() * Math.sin(Math.PI * Math.min(1, i / (len * SR))) ** 1.5);
    return bandpass(x, (i) => 500 + 3200 * (i / (len * SR)) ** 1.3, 1.1);
  },
  /** Points land: a short coin shower. */
  coins() {
    const x = buf(1.0);
    for (let k = 0; k < 9; k++) mixInto(x, clink(2600 + rand() * 1800, 0.12 + rand() * 0.08), k * 0.055 + rand() * 0.03, 0.4 + rand() * 0.3);
    return x;
  },
  /** Play begins after the bids: a tabla "dha ... dha-dha" with bells. */
  start() {
    const x = buf(1.6);
    mixInto(x, dha(520), 0, 1);
    mixInto(x, dha(540), 0.32, 0.75);
    mixInto(x, dha(520), 0.48, 0.9);
    mixInto(x, ghungroo(0.6, 9, 0.12), 0.48, 0.45);
    return x;
  },
  /** Someone sat down at the table: two small bells. */
  chime() {
    const x = buf(0.9);
    mixInto(x, clink(1760, 0.3), 0, 0.6);
    mixInto(x, clink(2637, 0.35), 0.11, 0.5);
    return x;
  },
  /** Made your bid: rising sitar phrase in Yaman over a drone. */
  win() {
    const x = buf(2.4);
    mixInto(x, drone(SA, 2.3), 0, 0.12);
    [["Sa", 0], ["Ga", 0.13], ["Pa", 0.26], ["Ni", 0.39], ["Sa2", 0.55]].forEach(([n, t], k) =>
      mixInto(x, sitar(st(YAMAN[n]), k === 4 ? 1.8 : 0.9), t, k === 4 ? 0.95 : 0.7),
    );
    mixInto(x, ghungroo(0.6, 8, 0.1), 0.55, 0.25);
    return x;
  },
  /** Missed your bid: a drooping meend, sad and a little comic. */
  miss() {
    const x = buf(2.0);
    mixInto(x, drone(SA, 1.9), 0, 0.1);
    mixInto(x, sitar(st(YAMAN.Pa), 0.7), 0, 0.7);
    mixInto(x, sitar(st(YAMAN.Ga), 1.6, { bendTo: st(YAMAN.Ni_), bendAt: 0.22 }), 0.26, 0.85);
    mixInto(x, bayan(80, 0.5), 0.95, 0.5);
    return x;
  },
  /** Game won: drone swell, a fast sitar run and a tabla tihai. */
  fanfare() {
    const x = buf(3.4);
    mixInto(x, drone(SA, 3.3), 0, 0.13);
    const run = ["Ni_", "Sa", "Re", "Ga", "Ma", "Pa", "Dha", "Ni", "Sa2", "Re2", "Ga2"];
    run.forEach((n, k) => mixInto(x, sitar(st(YAMAN[n]), 0.6), k * 0.075, 0.5));
    mixInto(x, sitar(st(YAMAN.Sa2), 2.4), 0.85, 0.9);
    // tihai: dha-dha-dha, three times, the last landing on "sam"
    const tihai = [0, 0.15, 0.3, 0.6, 0.75, 0.9, 1.2, 1.35, 1.5];
    tihai.forEach((t, k) => mixInto(x, dha(k === 8 ? 500 : 530), 0.85 + t, k === 8 ? 1 : 0.6));
    mixInto(x, ghungroo(0.8, 14, 0.25), 2.35, 0.4);
    return x;
  },
  // ── Roast moments (Phase 4) ──
  /** Thappor: a sharp open-hand smack. */
  slapHit() {
    const x = buf(0.4);
    const crack = highpass(buf(0.06).map((_, i) => noise() * env(i, 0.0003, 0.012)), 1200);
    mixInto(x, crack, 0, 1);
    mixInto(x, bandpass(buf(0.12).map((_, i) => noise() * env(i, 0.001, 0.03)), 900, 1.2), 0.002, 0.8);
    mixInto(x, thump(180, 0.04), 0, 0.5);
    return x;
  },
  /** Ghusi: a deep punch with a little whoosh before it. */
  punch() {
    const x = buf(0.55);
    const whoosh = bandpass(buf(0.12).map((_, i) => noise() * Math.sin(Math.PI * i / (0.12 * SR))), (i) => 400 + 2000 * i / (0.12 * SR), 1);
    mixInto(x, whoosh, 0, 0.35);
    mixInto(x, thump(70, 0.12), 0.11, 1);
    mixInto(x, lowpass(buf(0.08).map((_, i) => noise() * env(i, 0.001, 0.02)), 1500), 0.11, 0.7);
    return x;
  },
  /** Chappal: a rubbery thwack and a springy boing as it bounces off. */
  chappal() {
    const x = buf(0.9);
    mixInto(x, bandpass(buf(0.08).map((_, i) => noise() * env(i, 0.0005, 0.015)), 1400, 0.9), 0, 1);
    mixInto(x, thump(140, 0.03), 0, 0.6);
    // boing: a wobbling sine that rises and decays
    const n = Math.round(0.6 * SR);
    const b = new Float32Array(n);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const f = 220 + 160 * (1 - Math.exp(-t / 0.08)) + 40 * Math.sin(2 * Math.PI * 14 * t) * Math.exp(-t / 0.2);
      ph += (2 * Math.PI * f) / SR;
      b[i] = Math.sin(ph) * env(i, 0.003, 0.18);
    }
    mixInto(x, b, 0.05, 0.6);
    return x;
  },
  /** Tomato: a wet splat. */
  splat() {
    const x = buf(0.5);
    const wet = lowpass(buf(0.35).map((_, i) => noise() * env(i, 0.002, 0.07)), 1800);
    mixInto(x, wet, 0, 1);
    for (let k = 0; k < 6; k++) mixInto(x, bandpass(buf(0.03).map((_, i) => noise() * env(i, 0.001, 0.006)), 600 + rand() * 900, 3), 0.02 + rand() * 0.15, 0.5);
    mixInto(x, thump(95, 0.05), 0, 0.5);
    return x;
  },
  /** Dim (egg): a crisp crack, then a splat. */
  egg() {
    const x = buf(0.6);
    mixInto(x, highpass(buf(0.02).map((_, i) => noise() * env(i, 0.0002, 0.003)), 3000), 0, 1);
    mixInto(x, highpass(buf(0.02).map((_, i) => noise() * env(i, 0.0002, 0.003)), 2500), 0.018, 0.7);
    mixInto(x, lowpass(buf(0.3).map((_, i) => noise() * env(i, 0.003, 0.05)), 1400), 0.04, 0.8);
    return x;
  },
  /** Combo milestone: a quick tabla tirakita with a bell on top. */
  combo() {
    const x = buf(0.9);
    [0, 0.06, 0.12, 0.18].forEach((t, k) => mixInto(x, dayan(600 + k * 30, 0.15), t, 0.55));
    mixInto(x, dha(620), 0.26, 0.9);
    mixInto(x, clink(2093, 0.35), 0.26, 0.5);
    return x;
  },

  /** Chicken cluck, for a declined challenge (Phase 5): "bok bok bok-BAGAWK". */
  chicken() {
    const x = buf(1.5);
    const cluck = (t0, f0, len, up = false) => {
      const n = Math.round(len * SR);
      let ph = 0, ph2 = 0;
      const c = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const k = i / n;
        const f = up ? f0 * (1 + 0.9 * Math.sin(Math.PI * Math.min(1, k * 1.4))) : f0 * (1.35 - 0.5 * k);
        ph += (2 * Math.PI * f) / SR;
        ph2 += (2 * Math.PI * f * 2.01) / SR;
        // nasal squawk: FM-ish rich tone plus breath
        const tone = Math.sin(ph + 2.2 * Math.sin(ph2)) + 0.35 * noise();
        c[i] = tone * Math.sin(Math.PI * k) ** 0.6;
      }
      mixInto(x, bandpass(c, up ? 1400 : 1100, 1.6), t0, up ? 1 : 0.8);
    };
    cluck(0.0, 520, 0.09);
    cluck(0.18, 540, 0.09);
    cluck(0.36, 510, 0.09);
    cluck(0.56, 600, 0.42, true);
    return x;
  },
};

// Relative loudness so nothing jumps out (peak level per sound).
const LEVEL = {
  shuffle: 0.75, deal: 0.55, slap: 0.85, seal: 0.8, turn: 0.75, tick: 0.5, sweep: 0.55,
  coins: 0.6, start: 0.85, chime: 0.55, win: 0.85, miss: 0.85, fanfare: 0.9, chicken: 0.85,
  slapHit: 0.9, punch: 0.95, chappal: 0.85, splat: 0.8, egg: 0.8, combo: 0.8,
};

function writeWav(file, x, rate = SR) {
  const data = Buffer.alloc(x.length * 2);
  for (let i = 0; i < x.length; i++) data.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(x[i] * 32767))), i * 2);
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + data.length, 4); h.write("WAVE", 8);
  h.write("fmt ", 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write("data", 36); h.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([h, data]));
}

// ── background music ────────────────────────────────────────────────────────
// A quiet 16 s loop: a steady tanpura drone, a soft keherwa theka on tabla
// (90 bpm, three 8-beat cycles) and a few sitar phrases in Yaman. Built so the
// end flows into the start: every drone frequency fits a whole number of
// cycles in the loop, and notes that ring past the end wrap round to the start.
const LOOP_SEC = 16;
function mixWrap(dst, src, at = 0, gain = 1) {
  const start = Math.round(at * SR);
  for (let i = 0; i < src.length; i++) dst[(start + i) % dst.length] += src[i] * gain;
  return dst;
}
/** Run a filter as if the loop repeated forever, so its start matches its end. */
function circular(filter, x) {
  const twice = new Float32Array(x.length * 2);
  twice.set(x);
  twice.set(x, x.length);
  return filter(twice).slice(x.length);
}
function loopDrone(sa, sec) {
  const x = buf(sec);
  const fit = (f) => Math.round(f * sec) / sec; // whole cycles per loop
  [sa / 2, sa * 0.75, sa / 2 * 1.003, sa].map(fit).forEach((f, k) => {
    for (let i = 0; i < x.length; i++) {
      const ph = (2 * Math.PI * f * i) / SR;
      let v = 0;
      for (let h = 1; h <= 5; h++) v += Math.sin(ph * h) / (h * h * 0.8);
      // slow "breathing", also whole cycles per loop
      x[i] += v * (k === 1 ? 0.45 : 0.6) * (0.8 + 0.2 * Math.sin((2 * Math.PI * (k + 1) * i) / x.length));
    }
  });
  return circular((y) => lowpass(y, 1800), x);
}
function makeMusic() {
  const x = buf(LOOP_SEC);
  mixInto(x, loopDrone(SA, LOOP_SEC), 0, 0.5);
  // keherwa: Dha Ge Na Ti | Na Ka Dhi Na
  const beat = 60 / 90;
  const bols = ["dha", "ge", "na", "ti", "na", "ka", "dhi", "na"];
  for (let b = 0; b < 24; b++) {
    const t = b * beat;
    const bol = bols[b % 8];
    const g = b % 8 === 0 ? 0.55 : 0.38;
    if (bol === "dha" || bol === "dhi") mixWrap(x, dha(500), t, g);
    else if (bol === "ge") mixWrap(x, bayan(80, 0.45), t, g * 0.9);
    else if (bol === "na") mixWrap(x, dayan(540, 0.35), t, g * 0.8);
    else mixWrap(x, dayan(760, 0.12), t, g * 0.5); // ti / ka: short, dry
    if (b % 2 === 1) mixWrap(x, dayan(820, 0.08), t + beat / 2, 0.18); // light off-beat fill
  }
  // sparse sitar: one short phrase per cycle
  const phrases = [
    [["Ga", 0], ["Ma", 0.33], ["Pa", 0.66], ["Ga", 1.33]],
    [["Ni_", 0], ["Re", 0.33], ["Ga", 0.66], ["Re", 1.6]],
    [["Pa", 0], ["Dha", 0.33], ["Ni", 0.66], ["Sa2", 1.0]],
  ];
  phrases.forEach((ph, c) => {
    const at = c * 8 * beat + beat * 2;
    ph.forEach(([n, dt], k) => mixWrap(x, sitar(st(YAMAN[n]), k === ph.length - 1 ? 2.2 : 0.8), at + dt, k === ph.length - 1 ? 0.5 : 0.38));
  });
  return normalize(x, 0.6);
}
/** Halve the sample rate (after a lowpass) to keep the long loop small. */
function halfRate(x) {
  const y = circular((z) => lowpass(z, 9000), x);
  const out = new Float32Array(Math.floor(y.length / 2));
  for (let i = 0; i < out.length; i++) out[i] = (y[2 * i] + y[2 * i + 1]) / 2;
  return out;
}

fs.mkdirSync(OUT, { recursive: true });
for (const [name, make] of Object.entries(SOUNDS)) {
  const x = fadeOut(trim(normalize(make(), LEVEL[name] ?? 0.8)));
  writeWav(path.join(OUT, `${name}.wav`), x);
  console.log(`${name.padEnd(8)} ${(x.length / SR).toFixed(2)}s  ${Math.round((x.length * 2) / 1024)} KB`);
}

// The music loop is written whole: no trimming or fades, so it repeats seamlessly.
const music = halfRate(makeMusic());
writeWav(path.join(OUT, "music.wav"), music, SR / 2);
console.log(`music    ${(music.length / (SR / 2)).toFixed(2)}s  ${Math.round((music.length * 2) / 1024)} KB (loop)`);
