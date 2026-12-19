// Builds docs/privacy.html and docs/terms.html from lib/legal.ts, so the store
// listings link to the same words the app shows. Run after changing lib/legal.ts:
//   node scripts/build-legal-pages.js
// Then publish the docs/ folder with GitHub Pages (Settings → Pages → main, /docs).

const fs = require("fs");
const path = require("path");
const ts = require("typescript");

const root = path.join(__dirname, "..");
const src = fs.readFileSync(path.join(root, "lib/legal.ts"), "utf8");
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 } }).outputText;
const mod = { exports: {} };
new Function("module", "exports", "process", js)(mod, mod.exports, { env: {} });
const { PRIVACY, TERMS, LEGAL_UPDATED, SUPPORT_EMAIL } = mod.exports;

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function page(title, bnTitle, intro, sections, other) {
  const part = (i) =>
    sections.map((s) => `      <h2>${esc(s.title[i])}</h2>\n      <p>${esc(s.body[i])}</p>`).join("\n");
  const contact = SUPPORT_EMAIL
    ? `      <h2>Contact · যোগাযোগ</h2>\n      <p><a href="mailto:${esc(SUPPORT_EMAIL)}">${esc(SUPPORT_EMAIL)}</a></p>\n`
    : "";
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)} · Trick Master</title>
  <style>
    body { margin: 0; background: #13040B; color: #EFE4CF; font: 16px/1.6 system-ui, -apple-system, "Segoe UI", "Noto Sans Bengali", sans-serif; }
    main { max-width: 720px; margin: 0 auto; padding: 40px 22px 64px; }
    h1 { color: #E3C384; font-family: Georgia, serif; font-weight: 600; margin: 0 0 4px; }
    h2 { color: #E3C384; font-size: 18px; margin: 28px 0 6px; }
    .updated { color: #A8977E; font-size: 14px; margin: 0 0 20px; }
    section + section { border-top: 1px solid #4A2A1E; margin-top: 40px; padding-top: 24px; }
    a { color: #E3C384; }
    nav { font-size: 14px; margin-bottom: 28px; }
  </style>
</head>
<body>
  <main>
    <nav><a href="${other.href}">${esc(other.label)}</a></nav>
    <section lang="en">
      <h1>${esc(title)}</h1>
      <p class="updated">${esc(LEGAL_UPDATED.en)}</p>
      <p>${esc(intro[0])}</p>
${part(0)}
${contact}    </section>
    <section lang="bn">
      <h1>${esc(bnTitle)}</h1>
      <p class="updated">${esc(LEGAL_UPDATED.bn)}</p>
      <p>${esc(intro[1])}</p>
${part(1)}
    </section>
  </main>
</body>
</html>
`;
}

fs.writeFileSync(
  path.join(root, "docs/privacy.html"),
  page("Privacy policy", "গোপনীয়তা নীতি", ["What Trick Master collects, why, and what you can do about it.", "Trick Master কী তথ্য রাখে, কেন রাখে, আর তুমি কী করতে পারো।"], PRIVACY, { href: "terms.html", label: "Terms & conditions →" })
);
fs.writeFileSync(
  path.join(root, "docs/terms.html"),
  page("Terms & conditions", "শর্তাবলি", ["By creating an account and playing, you agree to these terms.", "অ্যাকাউন্ট খুলে খেললে তুমি এই শর্তগুলো মেনে নিচ্ছ।"], TERMS, { href: "privacy.html", label: "← Privacy policy" })
);
console.log("Wrote docs/privacy.html and docs/terms.html");
