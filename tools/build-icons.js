#!/usr/bin/env node
// Downloads the Lucide icons index.html actually uses and inlines them as an SVG
// sprite, so the page makes no external requests at runtime.
//
// Run this only when you add an icon. The sprite is committed; normal builds do
// not need network access.
//
//   node tools/build-icons.js

const fs = require("fs");
const path = require("path");

const VERSION = "1.25.0"; // pinned deliberately — never use @latest for a runtime dependency
const root = path.join(__dirname, "..");
const file = path.join(root, "index.html");

const START = "<!-- icon-sprite:start -->";
const END = "<!-- icon-sprite:end -->";

// Icons chosen at runtime rather than written into markup — the scan below cannot
// see these, so they must be listed explicitly. Keep in sync with NOTE_ICON.
const EXTRA = ["triangle-alert", "octagon-alert", "lightbulb", "info"];

(async () => {
  const html = fs.readFileSync(file, "utf8");
  const nl = html.includes("\r\n") ? "\r\n" : "\n";
  const flat = html.replace(/\r\n/g, "\n");

  // icons referenced statically, plus the per-category icons inside DATA
  const used = new Set(EXTRA);
  for (const m of flat.matchAll(/data-lucide="([a-z0-9-]+)"/g)) used.add(m[1]);
  for (const m of flat.matchAll(/#i-([a-z0-9-]+)/g)) used.add(m[1]);
  const dataSrc = flat.slice(flat.indexOf("const DATA = ["), flat.indexOf("function esc("));
  const { DATA } = new Function(dataSrc + "; return { DATA };")();
  DATA.forEach(c => used.add(c.icon));

  const names = [...used].filter(Boolean).sort();
  console.log(`${names.length} icons to fetch (lucide-static@${VERSION})`);

  const symbols = [];
  const failed = [];
  for (const name of names) {
    const url = `https://unpkg.com/lucide-static@${VERSION}/icons/${name}.svg`;
    const res = await fetch(url);
    if (!res.ok) { failed.push(`${name} (HTTP ${res.status})`); continue; }
    const svg = await res.text();
    const body = svg.slice(svg.indexOf(">", svg.indexOf("<svg")) + 1, svg.lastIndexOf("</svg>"));
    const compact = body.replace(/\s+/g, " ").replace(/> </g, "><").trim();
    symbols.push(`<symbol id="i-${name}" viewBox="0 0 24 24">${compact}</symbol>`);
  }

  if (failed.length) {
    console.error("Failed to fetch: " + failed.join(", "));
    process.exit(1);
  }

  const sprite = [
    START,
    `<svg xmlns="http://www.w3.org/2000/svg" style="display:none" aria-hidden="true">`,
    `<!-- Lucide v${VERSION} — ISC licence — https://lucide.dev -->`,
    `<defs>`,
    ...symbols,
    `</defs>`,
    `</svg>`,
    END
  ].join("\n");

  let out;
  if (flat.includes(START)) {
    out = flat.replace(new RegExp(START + "[\\s\\S]*?" + END), sprite);
  } else {
    out = flat.replace("<body>", "<body>\n" + sprite);
  }

  fs.writeFileSync(file, out.replace(/\n/g, nl));
  console.log(`sprite written: ${(sprite.length / 1024).toFixed(1)} KB inline, 0 runtime requests`);
})();
