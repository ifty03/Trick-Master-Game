// The game rules and the bots live in the server repo. Offline play needs the
// very same code on the phone, so this copies it into lib/offline/rules.
//
//   node scripts/sync-rules.js          copy the rules in
//   node scripts/sync-rules.js --check  only say whether they still match
//
// Never edit the copies: change the server's file, then run this again.
const fs = require("fs");
const path = require("path");

const FROM = path.resolve(process.env.SERVER_REPO || path.join(__dirname, "../../CardGameServer"), "src/lib");
const TO = path.join(__dirname, "../lib/offline/rules");
const FILES = ["gameLogic", "engine", "autopilot", "bots", "botBrain", "deadlines", "roast", "emotes"];

const check = process.argv.includes("--check");
if (!fs.existsSync(FROM)) {
  console.error(`Server repo not found at ${FROM}. Set SERVER_REPO to its folder.`);
  process.exit(1);
}

let stale = 0;
for (const f of FILES) {
  const src = fs.readFileSync(path.join(FROM, `${f}.ts`), "utf8").replace(/\r\n/g, "\n");
  const out =
    `// COPIED from the server (src/lib/${f}.ts) by scripts/sync-rules.js. Do not edit here.\n` +
    src.replace(/((?:from |import\()"\.\/[\w-]+)\.js"/g, '$1"');
  const file = path.join(TO, `${f}.ts`);
  const now = fs.existsSync(file) ? fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n") : "";
  if (now === out) continue;
  stale += 1;
  if (check) console.log(`${f}.ts is out of date`);
  else {
    fs.mkdirSync(TO, { recursive: true });
    fs.writeFileSync(file, out);
    console.log(`copied ${f}.ts`);
  }
}
if (!stale) console.log("Rules match the server.");
if (check && stale) process.exit(1);
