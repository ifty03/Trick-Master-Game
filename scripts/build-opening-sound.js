// Mixes the opening animation's sound from the game's own real recordings.
//   node scripts/build-opening-sound.js && node scripts/build-sounds.js
// Times are milliseconds on the clock in components/Opening.tsx: change them together.
const fs = require("fs");
const path = require("path");

const DIR = path.join(__dirname, "..", "assets/sounds/real");
const RATE = 44100;
const LENGTH = Math.round(RATE * 3);

/** A mono 16-bit WAV as numbers from -1 to 1, without the quiet lead-in. */
function read(name) {
  const b = fs.readFileSync(path.join(DIR, `${name}.wav`));
  let at = 12, rate = 0, data = null;
  while (at + 8 <= b.length) {
    const id = b.toString("ascii", at, at + 4);
    const size = b.readUInt32LE(at + 4);
    if (id === "fmt ") {
      rate = b.readUInt32LE(at + 12);
      if (b.readUInt16LE(at + 10) !== 1 || b.readUInt16LE(at + 22) !== 16) throw new Error(`${name}: expected mono 16-bit`);
    }
    if (id === "data") data = b.subarray(at + 8, Math.min(b.length, at + 8 + size));
    at += 8 + size + (size % 2);
  }
  let s = Float64Array.from({ length: data.length >> 1 }, (_, i) => data.readInt16LE(i * 2) / 32768);
  const top = s.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const first = s.findIndex((v) => Math.abs(v) > top * 0.05);
  s = s.subarray(Math.max(0, first - 60)).map((v) => v / top);
  return { s, rate };
}

/** Slower and deeper (speed < 1) or quicker and brighter (speed > 1). */
function at(name, speed = 1) {
  const { s, rate } = read(name);
  const step = (rate / RATE) * speed;
  return Float64Array.from({ length: Math.floor((s.length - 1) / step) }, (_, i) => {
    const x = i * step, k = Math.floor(x);
    return s[k] + (s[k + 1] - s[k]) * (x - k);
  });
}
function lowpass(s, hz, times = 2) {
  const a = 1 - Math.exp((-2 * Math.PI * hz) / RATE);
  for (let t = 0; t < times; t++) {
    let y = 0;
    s = s.map((v) => (y += a * (v - y)));
  }
  return s;
}
const highpass = (s, hz) => {
  const low = lowpass(s, hz, 1);
  return s.map((v, i) => v - low[i]);
};
const loudest = (s) => s.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-9);
const level = (s) => { const m = loudest(s); return s.map((v) => v / m); };
/** Fades in over the first part and out over the last (shares of its length). */
const swell = (s, up, down) => s.map((v, i) => v * Math.min(1, i / (s.length * up || 1)) * Math.min(1, (s.length - i) / (s.length * down || 1)));

const dry = new Float64Array(LENGTH); // heard directly
const hall = new Float64Array(LENGTH); // sent to the echo
function put(s, ms, gain, echo) {
  const o = Math.round((ms / 1000) * RATE);
  for (let i = 0; i < s.length && o + i < LENGTH; i++) {
    dry[o + i] += s[i] * gain;
    hall[o + i] += s[i] * gain * echo;
  }
}

// The chip spins, with small ticks that slow down like a coin settling.
put(level(swell(lowpass(at("sweep", 0.55), 2600), 0.5, 0.4)), 70, 0.22, 0.5);
[90, 190, 310, 455, 620].forEach((ms, i) => put(level(at("turn", 1.5 - i * 0.08)), ms, 0.1 + i * 0.025, 0.5));
// It lands, and the middle card slides up from behind it.
put(level(at("deal", 0.9)), 575, 0.38, 0.25);
put(level(at("seal")), 750, 0.62, 0.45);
put(level(lowpass(at("seal", 0.22), 320)), 748, 0.55, 0.3);
// The side cards fan out and stop.
put(level(at("start", 1.05)), 790, 0.6, 0.35);
put(level(at("slap")), 1150, 0.3, 0.35);
// The ribbon unrolls and snaps into place: the biggest moment.
put(level(swell(at("sweep", 0.85), 0.25, 0.3)), 1085, 0.42, 0.4);
put(level(at("slap", 0.8)), 1400, 0.6, 0.5);
put(level(at("coins", 0.9)), 1405, 0.5, 0.6);
put(level(lowpass(at("seal", 0.16), 240)), 1395, 0.95, 0.35);
// The shine: the same chips, light and high, rising as it crosses.
[1.7, 2, 2.25, 2.55, 3].forEach((speed, i) => put(level(highpass(at("coins", speed), 2500)), 1470 + i * 115, 0.17 + 0.02 * i, 1.6));

// Echo of a large hall: many quiet reflections dying away, darker as they go.
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const taps = Array.from({ length: 1400 }, () => {
  const t = 0.012 + 1.35 * Math.pow((rand() + 1) / 2, 1.3);
  return { o: Math.round(t * RATE), g: rand() * Math.exp(-3.6 * t) };
});
const dark = lowpass(hall, 5200, 1);
let wet = new Float64Array(LENGTH);
for (const { o, g } of taps) for (let i = 0; i + o < LENGTH; i++) wet[i + o] += dark[i] * g;
wet = highpass(wet, 160);
const wetGain = 0.42 / loudest(wet);

let mix = dry.map((v, i) => v + wet[i] * wetGain);
mix = mix.map((v) => Math.tanh(v * 1.15)); // rounds off the peaks
const gain = 0.8 / loudest(mix);
const fade = RATE * 0.7;
const out = Buffer.alloc(44 + LENGTH * 2);
out.write("RIFF", 0); out.writeUInt32LE(36 + LENGTH * 2, 4); out.write("WAVEfmt ", 8);
out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22);
out.writeUInt32LE(RATE, 24); out.writeUInt32LE(RATE * 2, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34);
out.write("data", 36); out.writeUInt32LE(LENGTH * 2, 40);
for (let i = 0; i < LENGTH; i++) out.writeInt16LE(Math.round(mix[i] * gain * Math.min(1, (LENGTH - i) / fade) * 32767), 44 + i * 2);
fs.writeFileSync(path.join(DIR, "opening.wav"), out);
console.log("Wrote opening.wav", (LENGTH / RATE).toFixed(1), "s");
