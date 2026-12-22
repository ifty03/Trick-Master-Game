// Cuts the logo artwork into layers and writes every icon the app uses.
//   node scripts/build-logo.js            (needs "sharp": npm i --no-save sharp, or SHARP=path/to/sharp)
// Source: assets/brand/logo-source.jpg, 2000 x 2000. The shapes below are measured
// from that picture, so new artwork needs new measurements.
const path = require("path");
const fs = require("fs");
const sharp = require(process.env.SHARP || "sharp");

const N = 2000;
const root = path.join(__dirname, "..");
const SRC = path.join(root, "assets/brand/logo-source.jpg");
const IMAGES = path.join(root, "assets/images");
const BRAND = path.join(root, "assets/brand");
const raw = { raw: { width: N, height: N, channels: 1 } };
const NIGHT = "#12040A"; // theme night

// The part of the picture every layer is cropped to (see LOGO in components/royal/Logo.tsx).
const BOX = { left: 60, top: 200, width: 1880, height: 1700 };
const CHIP = { x: 1000, y: 1387, rx: 446, ry: 442, rim: 26 };

const svg = (body) => Buffer.from(`<svg width="${N}" height="${N}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#000"/>${body}</svg>`);
const shape = async (body) => sharp(svg(`<g fill="#fff">${body}</g>`)).extractChannel(0).raw().toBuffer();
const both = (d) => `<path d="${d}"/><path d="${d}" transform="translate(${N} 0) scale(-1 1)"/>`; // the logo is symmetric

/** The bright emblem (gold and ivory), with everything inside it filled. */
function silhouette(p) {
  const bright = (i) => p[i * 3 + 1] > 92;
  const label = new Uint32Array(N * N);
  const stack = new Int32Array(N * N);
  const around = (i) => {
    const x = i % N;
    return [x ? i - 1 : -1, x < N - 1 ? i + 1 : -1, i - N, i + N].filter((j) => j >= 0 && j < N * N);
  };
  let best = 0, most = 0, next = 0;
  for (let s = 0; s < N * N; s++) {
    if (label[s] || !bright(s)) continue;
    let n = 0, t = 0;
    label[s] = ++next;
    stack[t++] = s;
    while (t) {
      n++;
      for (const j of around(stack[--t])) if (!label[j] && bright(j)) (label[j] = next), (stack[t++] = j);
    }
    if (n > most) (most = n), (best = next);
  }
  const out = new Uint8Array(N * N);
  let t = 1;
  out[0] = 1;
  stack[0] = 0;
  while (t) for (const j of around(stack[--t])) if (!out[j] && label[j] !== best) (out[j] = 1), (stack[t++] = j);
  return Buffer.from(out.map((o) => (o ? 0 : 255)));
}

const mix = (n, f) => Buffer.from(Uint8Array.from({ length: n }, (_, i) => Math.max(0, Math.min(255, Math.round(f(i))))));
/** Pull the edge in a touch, softly, so no dark background shows around it. */
const soften = async (m) => {
  const b = await sharp(m, raw).blur(1.6).extractChannel(0).raw().toBuffer();
  return mix(N * N, (i) => (b[i] - 128) * 2);
};
const layer = async (rgb, mask) =>
  sharp(rgb, { raw: { width: N, height: N, channels: 3 } }).joinChannel(await soften(mask), raw).png().toBuffer();

/** The chip as it would look without the ribbon across it. */
async function wholeChip(p, ribbon) {
  // The ribbon and about 20 px around it, for its bright edges and shadow.
  const wide = await sharp(ribbon, raw).blur(16).extractChannel(0).raw().toBuffer();
  const cover = mix(N * N, (i) => wide[i] * 12);
  const out = Buffer.from(p);
  // The disc's own colour, just above the ribbon.
  const tone = [0, 0, 0];
  for (let k = 0; k < 160; k++) for (let c = 0; c < 3; c++) tone[c] += p[(1488 * N + (k < 80 ? 760 : 1080) + k) * 3 + c] / 160;
  for (let y = 1480; y < 1860; y++) {
    for (let x = 540; x < 1460; x++) {
      const i = y * N + x;
      const a = cover[i] / 255;
      if (!a) continue;
      const r = Math.hypot((x - CHIP.x) / CHIP.rx, (y - CHIP.y) / CHIP.ry);
      const from = (Math.round(2 * CHIP.y - y) * N + x) * 3;
      // Inside the disc a plain fade; around it, the top of the chip mirrored.
      const inner = Math.max(0, Math.min(1, (0.645 - r) / 0.02));
      const fade = Math.max(0, Math.min(1, (y - 1500) / 200));
      const disc = tone.map((v) => v * (1 - 0.25 * fade));
      for (let c = 0; c < 3; c++) {
        const ring = r < 0.985 ? p[from + c] * 0.88 : [178, 128, 66][c] * (1.05 - 0.25 * (r - 0.985) * 12);
        out[i * 3 + c] = p[i * 3 + c] * (1 - a) + a * (inner * disc[c] + (1 - inner) * ring);
      }
    }
  }
  return out;
}

/** Wine velvet with the logo's gold-red lattice. */
const backdrop = (size) => {
  let lines = "";
  for (let k = -12; k <= 24; k++) lines += `<path d="M${k * 256 - 2048} 0l2048 2048M${k * 256} 0l-2048 2048"/>`;
  return sharp(Buffer.from(`<svg width="${size}" height="${size}" viewBox="0 0 2048 2048" xmlns="http://www.w3.org/2000/svg">
    <defs><radialGradient id="g" r=".72"><stop offset="0" stop-color="#7A1A2C"/><stop offset=".55" stop-color="#4C0B1B"/><stop offset="1" stop-color="#2A0510"/></radialGradient></defs>
    <rect width="2048" height="2048" fill="url(#g)"/><g stroke="#9A3040" stroke-width="7" opacity=".5">${lines}</g></svg>`));
};

(async () => {
  const p = await sharp(SRC).removeAlpha().raw().toBuffer();
  const sil = silhouette(p);

  const card = await shape(`<rect x="643" y="253" width="714" height="1000" rx="48"/>`);
  // The lights above the cards are as bright as their edges: cut along the edges instead.
  const underLeft = await shape(`<path d="M0 ${522.6 + 1}L700 ${522.6 - 0.2583 * 700 + 1}V2000H0z"/>`);
  const underRight = await shape(`<path d="M1300 ${7.6 + 0.2575 * 1300 + 1}L2000 ${7.6 + 0.2575 * 2000 + 1}V2000H1300z"/>`);
  const { x, y, rx, ry, rim } = CHIP;
  const chip = await shape(`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/><ellipse cx="${x}" cy="${y + rim}" rx="${rx}" ry="${ry}"/><path d="M${x - rx} ${y}h${2 * rx}v${rim}h${-2 * rx}z"/>`);
  const band = await shape(`<path d="M486 1600Q490 1582 505 1579Q750 1517 1000 1517Q1250 1517 1495 1579Q1510 1582 1514 1600L1465 1750Q1250 1685 1000 1685Q750 1685 535 1750z"/>`);
  const curls = await shape(both("M500 1700L600 1690L639 1720L645 1745L649.5 1766L650 1776L645 1786L632 1793L610 1798L560 1803L530 1808L500 1816z"));
  const beside = await shape(both("M340 1560H560V1900H340z")); // the ribbon's ends

  const n = N * N;
  const ribbon = mix(n, (i) => Math.max(band[i], curls[i], Math.min(beside[i], sil[i], i / N > 1560 ? 255 : 0)));
  const onlyCards = mix(n, (i) => Math.min(sil[i], 255 - Math.max(chip[i], ribbon[i]), i / N < 1520 ? 255 : 0));
  const middle = mix(n, (i) => Math.min(card[i], 255 - chip[i]));
  const left = mix(n, (i) => (i % N < 646 ? Math.min(onlyCards[i], underLeft[i]) : 0));
  const right = mix(n, (i) => (i % N > 1354 ? Math.min(onlyCards[i], underRight[i]) : 0));
  const all = mix(n, (i) => Math.max(middle[i], left[i], right[i], chip[i], ribbon[i]));

  const chipRgb = await wholeChip(p, ribbon);
  const layers = {
    left: await layer(p, left),
    right: await layer(p, right),
    middle: await layer(p, middle),
    chip: await layer(chipRgb, chip),
    ribbon: await layer(p, ribbon),
    full: await layer(p, all),
  };
  fs.mkdirSync(IMAGES, { recursive: true });
  for (const [name, png] of Object.entries(layers)) {
    await sharp(png).extract(BOX).resize(name === "full" ? 760 : 940).webp({ quality: 88, alphaQuality: 95, effort: 6 }).toFile(path.join(IMAGES, `logo-${name}.webp`));
  }

  // App icon (iOS and older Android): the picture itself, no transparency.
  await sharp(SRC).resize(1024, 1024).png({ palette: true, quality: 95, dither: 0.8 }).toFile(path.join(IMAGES, "icon.png"));
  await sharp(SRC).resize(96, 96).png().toFile(path.join(IMAGES, "favicon.png"));

  const place = async (png, box, width, canvas) => {
    const cut = await sharp(png).extract(box).resize(width).png().toBuffer();
    return sharp({ create: { width: canvas, height: canvas, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: cut, gravity: "centre" }]).png();
  };
  // Android's shaped icon: launchers only promise the middle 66 of 108.
  await (await place(layers.full, { left: 90, top: 245, width: 1820, height: 1610 }, 620, 1024)).toFile(path.join(IMAGES, "icon-front.png"));
  await backdrop(1024).png({ palette: true }).toFile(path.join(IMAGES, "icon-back.png"));

  // One-colour crowned brain: Android themed icons and the notification icon.
  const mark = Buffer.alloc(n);
  for (let i = 0; i < n; i++) {
    const X = i % N, Y = Math.floor(i / N);
    // Gold has more green than blue; the wine chip has less. Leave out the small stars beside it.
    const star = Y > 1270 && Y < 1350 && (X < 840 || X > 1145);
    const glint = Y < 1178 && Math.abs(X - x) > 60;
    if (X > 820 && X < 1180 && Y > 1118 && Y < 1492 && !star && !glint) mark[i] = Math.max(0, Math.min(255, (p[i * 3 + 1] - p[i * 3 + 2] - 10) * 10));
  }
  const white = await sharp({ create: { width: N, height: N, channels: 3, background: "#fff" } }).joinChannel(await sharp(mark, raw).median(5).extractChannel(0).raw().toBuffer(), raw).png().toBuffer();
  const markBox = { left: 820, top: 1115, width: 360, height: 385 };
  await (await place(white, markBox, 440, 1024)).toFile(path.join(IMAGES, "icon-mono.png"));
  await (await place(white, markBox, 84, 96)).toFile(path.join(IMAGES, "icon-notification.png"));

  // The phone's own opening screen: just the chip, which the animation starts from.
  await sharp(layers.chip).extract({ left: x - 480, top: y - 467, width: 960, height: 960 }).resize(720).png({ palette: true, quality: 95 }).toFile(path.join(IMAGES, "splash.png"));
  await sharp(path.join(IMAGES, "splash.png")).resize(360).webp({ quality: 90 }).toFile(path.join(IMAGES, "logo-mark.webp"));

  if (process.argv[2]) {
    // A sheet to check by eye.
    const tile = async (f) => sharp({ create: { width: 470, height: 470, channels: 3, background: "#0a8" } }).composite([{ input: await sharp(path.join(IMAGES, f)).resize(460, 460, { fit: "inside" }).png().toBuffer() }]).png().toBuffer();
    const files = ["logo-left.webp", "logo-middle.webp", "logo-right.webp", "logo-chip.webp", "logo-ribbon.webp", "logo-full.webp", "icon-front.png", "icon-back.png", "icon-mono.png"];
    await sharp({ create: { width: 1430, height: 1430, channels: 3, background: NIGHT } })
      .composite(await Promise.all(files.map(async (f, i) => ({ input: await tile(f), left: (i % 3) * 480, top: Math.floor(i / 3) * 480 }))))
      .png().toFile(process.argv[2]);
  }
})();
