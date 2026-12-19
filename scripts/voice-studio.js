// Voice Studio: record the announcer's lines in real voices, yours and your friends'.
//
//   node scripts/voice-studio.js        then open http://localhost:5178
//
// Each take is trimmed, levelled and saved as a WAV in assets/voice/<bn|en>/<line>/,
// credited in assets/voice/CREDITS.md, and lib/voiceClips.ts is rebuilt, so the next
// app build plays it. Runs only on this computer (127.0.0.1); nothing is uploaded.
const http = require("http");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.join(__dirname, "..");
const VOICE = path.join(ROOT, "assets", "voice");
const CREDITS = path.join(VOICE, "CREDITS.md");
const PAGE = path.join(__dirname, "voice-studio.html");
const PORT = Number(process.env.PORT) || 5178;
const EXT = new Set([".wav", ".mp3", ".m4a", ".ogg", ".aac"]);

function loadLines() {
  const ts = require("typescript");
  const src = fs.readFileSync(path.join(ROOT, "lib", "voiceLines.ts"), "utf8");
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const mod = { exports: {} };
  new Function("module", "exports", "require", js)(mod, mod.exports, require);
  return mod.exports.LINES;
}

/** Files already recorded, per language and line. */
function listClips() {
  const out = { bn: {}, en: {} };
  for (const lang of ["bn", "en"]) {
    const dir = path.join(VOICE, lang);
    if (!fs.existsSync(dir)) continue;
    for (const line of fs.readdirSync(dir)) {
      const d = path.join(dir, line);
      if (!fs.statSync(d).isDirectory()) continue;
      const files = fs.readdirSync(d).filter((f) => EXT.has(path.extname(f).toLowerCase())).sort();
      if (files.length) out[lang][line] = files.map((f) => `${lang}/${line}/${f}`);
    }
  }
  return out;
}

function rebuild() {
  try {
    return execFileSync(process.execPath, [path.join(__dirname, "build-voice-clips.js")], { encoding: "utf8" }).trim();
  } catch (e) {
    return String(e.stdout || "") + String(e.stderr || e.message);
  }
}

const slug = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24);

function readBody(req, limit = 8 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const parts = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error("too large"));
        req.destroy();
      } else parts.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(parts)));
    req.on("error", reject);
  });
}

const send = (res, code, body, type = "application/json") => {
  res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

/** A path inside assets/voice/<lang>/<line>/<file>, or null. */
function safeClip(rel) {
  const m = /^(bn|en)\/([A-Za-z]+)\/([A-Za-z0-9._-]+)$/.exec(String(rel || ""));
  if (!m) return null;
  const full = path.join(VOICE, m[1], m[2], m[3]);
  return full.startsWith(VOICE + path.sep) ? full : null;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    if (req.method === "GET" && url.pathname === "/") return send(res, 200, fs.readFileSync(PAGE), "text/html; charset=utf-8");
    if (req.method === "GET" && url.pathname === "/api/state") return send(res, 200, { lines: loadLines(), clips: listClips() });
    if (req.method === "GET" && url.pathname === "/api/script") {
      const f = path.join(__dirname, "voice-script.json");
      if (!fs.existsSync(f)) return send(res, 404, { error: "run node scripts/voice-script.js first" });
      return send(res, 200, fs.readFileSync(f, "utf8"));
    }
    if (req.method === "POST" && url.pathname === "/api/rebuild") return send(res, 200, { build: rebuild() });
    if (req.method === "GET" && url.pathname === "/clip") {
      const f = safeClip(url.searchParams.get("p"));
      if (!f || !fs.existsSync(f)) return send(res, 404, { error: "not found" });
      return send(res, 200, fs.readFileSync(f), "audio/wav");
    }
    if (req.method === "POST" && url.pathname === "/api/save") {
      const lang = url.searchParams.get("lang");
      const line = url.searchParams.get("line");
      const who = slug(url.searchParams.get("speaker"));
      const text = String(url.searchParams.get("text") || "").slice(0, 200);
      const lines = loadLines();
      if (!["bn", "en"].includes(lang) || !lines[line] || !who) return send(res, 400, { error: "bad lang, line or speaker" });
      const body = await readBody(req);
      if (body.slice(0, 4).toString() !== "RIFF" || body.slice(8, 12).toString() !== "WAVE") return send(res, 400, { error: "not a WAV" });
      const dir = path.join(VOICE, lang, line);
      fs.mkdirSync(dir, { recursive: true });
      let n = 1;
      while (fs.existsSync(path.join(dir, `${who}-${n}.wav`))) n++;
      const file = `${who}-${n}.wav`;
      fs.writeFileSync(path.join(dir, file), body);
      const rel = `${lang}/${line}/${file}`;
      let credits = fs.readFileSync(CREDITS, "utf8");
      if (!credits.endsWith("\n")) credits += "\n";
      const said = text.replace(/\|/g, "/").replace(/\s+/g, " ");
      const name = url.searchParams.get("speaker").replace(/\|/g, "/").slice(0, 40);
      const quote = said ? ` ("${said}")` : "";
      credits +=
        url.searchParams.get("source") === "elevenlabs"
          ? `| ${rel} | ElevenLabs voice "${name}", Eleven v3${quote} | ElevenLabs paid plan, commercial licence |\n`
          : `| ${rel} | ${name}, own voice, recorded in Voice Studio${quote} | Given by the speaker for use in the app |\n`;
      fs.writeFileSync(CREDITS, credits);
      // Batch saves skip the rebuild and call /api/rebuild once at the end.
      return send(res, 200, { saved: rel, build: url.searchParams.get("build") === "0" ? "" : rebuild() });
    }
    if (req.method === "POST" && url.pathname === "/api/delete") {
      const rel = url.searchParams.get("p");
      const f = safeClip(rel);
      if (!f || !fs.existsSync(f)) return send(res, 404, { error: "not found" });
      fs.unlinkSync(f);
      const dir = path.dirname(f);
      if (!fs.readdirSync(dir).length) fs.rmdirSync(dir);
      const credits = fs.readFileSync(CREDITS, "utf8").split("\n").filter((l) => !l.startsWith(`| ${rel} |`)).join("\n");
      fs.writeFileSync(CREDITS, credits);
      return send(res, 200, { deleted: rel, build: rebuild() });
    }
    send(res, 404, { error: "not found" });
  } catch (e) {
    send(res, 500, { error: e.message });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Voice Studio: http://localhost:${PORT}  (Ctrl+C to stop)`);
});
