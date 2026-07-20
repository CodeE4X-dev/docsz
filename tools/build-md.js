#!/usr/bin/env node
// Extracts DATA from index.html and emits the Markdown reference plus llms.txt.
// Single source of truth: index.html. Run `node tools/build-md.js` after editing it.

const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8").replace(/\r\n/g, "\n");

const from = html.indexOf("const DATA = [");
const to = html.indexOf("function esc(");
if (from === -1 || to === -1 || to < from) {
  console.error("Could not locate the DATA block in index.html — did the markers change?");
  process.exit(1);
}
const { DATA, TAG_META } = new Function(html.slice(from, to) + "; return { DATA, TAG_META };")();

const cell = s => String(s == null ? "" : s).replace(/\|/g, "\\|").replace(/\n/g, " ");
const NOTE_WORD = { danger: "WARNING", warn: "CAUTION", tip: "TIP", info: "NOTE" };

const L = [];
const w = (...lines) => { L.push(...lines); };

w("# Roblox Executor & Luau API Reference");
w("");
w("Function reference for Roblox script executors: the UNC and sUNC standards, vendor");
w("extensions, the Luau runtime, and widely-cited functions that do not actually exist.");
w("");
w("Every entry traces to a primary source — an official specification, a vendor's own");
w("documentation, or the Roblox engine API dump. Unverifiable claims were omitted rather");
w("than guessed at.");
w("");
w("## How to read the tags");
w("");
w("| Tag | Meaning |");
w("|---|---|");
w("| **UNC** | Specified by the Unified Naming Convention. |");
w("| **sUNC** | Specified by sUNC, which tests behaviour rather than mere presence. |");
w("| **Non-standard** | A single vendor implements it. Feature-detect before calling. |");
w("| **Does not exist** | Circulates widely but is not real. Each entry names the real alternative. |");
w("| **Yields** | Blocks the calling thread until it completes. |");
w("| **Throws** | Raises an error on failure instead of returning nil. |");
w("| **Spotty support** | Inconsistent or missing across executors. |");
w("| **Deprecated** | Removed or superseded. |");
w("");
w("## Rules that prevent most mistakes");
w("");
w("1. **UNC and sUNC are not the same standard, and they disagree.** sUNC removed the");
w("   `cache`, `rconsole`, input and `crypt` categories entirely. Where the two conflict —");
w("   Drawing's `Transparency` direction, `lz4decompress`'s parameter count — this reference");
w("   states both readings. Do not silently pick one.");
w("2. **Feature-detect anything tagged Non-standard.** `if getfflag then ... end`.");
w("3. **`game:HttpGet` is not a Roblox API.** It was removed from the engine in 2018; in an");
w("   executor it is executor-provided. Prefer `request` when you need real error handling.");
w("4. **Never yield inside a metamethod hook.** `hookmetamethod` hooks must not block.");
w("5. **Every `request` call is fingerprinted** with a hardware id and a persistent user id.");
w("");

const total = DATA.reduce((a, c) => a + c.fns.length, 0);
w(`This document covers **${total} entries** across **${DATA.length} categories**.`);
w("");
w("## Contents");
w("");
DATA.forEach(cat => {
  const slug = cat.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  w(`- [${cat.title}](#${slug}) — ${cat.fns.length} entries. ${cat.desc}`);
});
w("");
w("---");
w("");

DATA.forEach(cat => {
  w(`## ${cat.title}`, "", cat.desc, "");

  cat.fns.forEach(fn => {
    const tags = fn.tags.map(t => (TAG_META[t] || {}).label).filter(Boolean);
    w(`### \`${fn.name}\`${fn.ret ? " → " + fn.ret : ""}`, "");
    if (tags.length) w(`*${tags.join(" · ")}*`, "");
    w(fn.desc, "");

    if (fn.aliases && fn.aliases.length) {
      w("**Aliases:** " + fn.aliases.map(a => "`" + a + "`").join(", "), "");
    }
    if (fn.syntax) w("```lua", fn.syntax, "```", "");

    if (fn.params && fn.params.length) {
      w("| Parameter | Type | Description |", "|---|---|---|");
      fn.params.forEach(p => w(`| \`${cell(p.n)}\` | \`${cell(p.t)}\` | ${cell(p.d)} |`));
      w("");
    }
    if (fn.ret_desc) w("**Returns:** " + fn.ret_desc, "");

    (fn.fields || []).forEach(g => {
      w(`**${g.label}**`, "");
      w("| Name | Type | Description |", "|---|---|---|");
      g.rows.forEach(r => w(`| \`${cell(r.n)}\` | \`${cell(r.t)}\` | ${cell(r.d)} |`));
      w("");
    });

    (fn.notes || []).forEach(n => {
      w(`> **${NOTE_WORD[n.t] || "NOTE"}:** ${n.d}`, "");
    });

    if (fn.ex) w("```lua", fn.ex, "```", "");
    if (fn.related && fn.related.length) {
      w("**See also:** " + fn.related.map(r => "`" + r + "`").join(", "), "");
    }
    if (fn.src) w(`Source: ${fn.src}`, "");
  });
});

const md = L.join("\n");
fs.writeFileSync(path.join(root, "luau-executor-api.md"), md);

// llms.txt — the convention for pointing AI tools at a machine-readable version.
// https://llmstxt.org/
const llms = [
  "# Roblox Executor & Luau API Reference",
  "",
  "> Function reference for Roblox script executors: the UNC and sUNC standards, vendor",
  "> extensions, the Luau runtime, and commonly-cited functions that do not exist.",
  `> ${total} entries across ${DATA.length} categories, each traced to a primary source.`,
  "",
  "## Docs",
  "",
  "- [Full API reference (Markdown)](https://raw.githubusercontent.com/CodeE4X-dev/docsz/main/luau-executor-api.md): every entry with signature, parameters, caveats and examples",
  "- [Browsable reference](https://codee4x-dev.github.io/docsz/): searchable single-page site with a compatibility scanner",
  "- [Repository](https://github.com/CodeE4X-dev/docsz): source and contribution guide",
  "",
  "## Categories",
  "",
  ...DATA.map(c => `- ${c.title} (${c.fns.length}): ${c.desc}`),
  ""
].join("\n");

fs.writeFileSync(path.join(root, "llms.txt"), llms);

const kb = n => (n / 1024).toFixed(0) + " KB";
console.log(`luau-executor-api.md  ${kb(md.length)}  (${total} entries, ${DATA.length} categories)`);
console.log(`llms.txt              ${kb(llms.length)}`);
