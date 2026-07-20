# Roblox Executor & Luau API Reference

A complete, sourced reference for the functions a Roblox script executor exposes — the
**UNC** and **sUNC** standards, vendor extensions, the Luau runtime itself, and the
widely-circulated function names that turn out not to exist.

**[Browse the reference →](https://codee4x-dev.github.io/docsz/)**

**174 entries · 24 categories · 245 documented caveats · every entry traced to a primary source**

---

## Why this exists

Most executor "documentation" online is wrong. An entire network of lookalike domains
publishes confident, fabricated function lists, citing GitHub repositories that have since
been taken down as spam. Copy a signature from one of those and your script fails in a way
that is genuinely hard to debug — the function name looks right.

This reference takes the opposite approach: **anything that could not be traced to a primary
source was left out or explicitly marked, rather than guessed at.**

That turned up things worth knowing:

- There is no global called `raknet`. The real packet-level library is **`rnet`**, and it
  exists on very few executors.
- `game:HttpGet` **was removed from the Roblox engine in 2018**. What you call in an executor
  is a function the executor synthesised — not a Roblox API.
- **UNC and sUNC contradict each other.** Drawing's `Transparency` is `1 = opaque` in one and
  `0 = opaque` in the other. `lz4decompress` takes two arguments in one and one in the other.
- sUNC **removed** the `cache`, `rconsole`, input and `crypt` categories that UNC specified.
  Docs that tag those as sUNC-compliant are wrong.
- `getscriptthread`, `getpcdvalue`, `setpcdvalue`, `getnetworkping`, and WebSocket's
  `OnError`/`OnOpen` do not exist. `MaxSimulationRadius` was deleted from the engine.

Where the standards genuinely disagree, this reference **states both readings** instead of
silently picking one.

## What's here

| File | What it is |
|---|---|
| [`index.html`](index.html) | The complete reference. Single file, no build step, no runtime network requests. |
| [`luau-executor-api.md`](luau-executor-api.md) | The same content as one Markdown file, for feeding to an LLM. |
| [`llms.txt`](llms.txt) | Machine-readable index following the [llms.txt convention](https://llmstxt.org/). |
| [`tools/build-md.js`](tools/build-md.js) | Regenerates the Markdown and `llms.txt` from `index.html`. |

`index.html` is the single source of truth. The Markdown is generated from it.

## Features

- **Search** across names, aliases, descriptions and signatures.
- **Filter by tag** — UNC, sUNC, Non-standard, Myths — to see exactly what you can rely on.
- **Compatibility scanner.** Paste or drop `.lua` / `.luau` files and it reports which
  executor functions they use, then generates a check script.
- **Export to Markdown** in one click, formatted for LLM consumption.
- **Cross-references** between related functions, and a source link on every entry.

## Using this with an AI coding assistant

LLMs are unreliable on executor APIs. They confidently produce `raknet.send(...)`, tag
removed functions as current, and invent plausible signatures. Giving the model this
reference fixes that.

### Claude Code

Install it as a skill so it loads automatically whenever you work on Luau:

```bash
mkdir -p ~/.claude/skills/luau-executor
curl -fsSL https://raw.githubusercontent.com/CodeE4X-dev/docsz/main/luau-executor-api.md \
  -o ~/.claude/skills/luau-executor/REFERENCE.md
```

Then create `~/.claude/skills/luau-executor/SKILL.md`:

```markdown
---
name: luau-executor
description: >
  Reference for Roblox script executor APIs — UNC and sUNC standards, vendor extensions,
  the Luau runtime, and functions that do not exist. Use whenever writing, reviewing or
  debugging Luau executor scripts, or when asked about hookfunction, getgenv, Drawing,
  request, filtergc, actors, or any executor global.
---

Read `REFERENCE.md` in this skill directory before answering.

Rules:
- Never use a function that is not in the reference. If unsure, say so.
- Check the tag first. `Non-standard` means feature-detect before calling.
  `Does not exist` means use the stated alternative instead.
- Where UNC and sUNC disagree, say so rather than picking one silently.
```

On Windows PowerShell:

```powershell
New-Item -ItemType Directory -Force "$HOME\.claude\skills\luau-executor" | Out-Null
Invoke-WebRequest `
  -Uri "https://raw.githubusercontent.com/CodeE4X-dev/docsz/main/luau-executor-api.md" `
  -OutFile "$HOME\.claude\skills\luau-executor\REFERENCE.md"
```

### Cursor

```bash
mkdir -p .cursor/rules
curl -fsSL https://raw.githubusercontent.com/CodeE4X-dev/docsz/main/luau-executor-api.md \
  -o .cursor/rules/luau-executor.mdc
```

Add this frontmatter to the top of the file so it applies to Luau files:

```
---
description: Roblox executor and Luau API reference
globs: ["**/*.lua", "**/*.luau"]
alwaysApply: false
---
```

### GitHub Copilot

```bash
mkdir -p .github
curl -fsSL https://raw.githubusercontent.com/CodeE4X-dev/docsz/main/luau-executor-api.md \
  -o .github/copilot-instructions.md
```

### Continue, Cline, Aider, and other tools

Point them at the raw Markdown:

```
https://raw.githubusercontent.com/CodeE4X-dev/docsz/main/luau-executor-api.md
```

### ChatGPT, Claude, Gemini (web)

Download the Markdown and attach it to the conversation, then start with:

> Use the attached reference as the authoritative source for Roblox executor APIs.
> Do not use any function that is not in it. If something is missing, say so instead
> of guessing.

### A note on size

The full reference is roughly 159 KB — about 40k tokens. That is fine as a Claude Code skill
or a Cursor rule, since those load on demand. If you are pasting into a fixed context window,
take the categories you need: the Markdown's heading structure makes it easy to cut.

## Building

There is no build step for the site — `index.html` opens directly in a browser.

To regenerate the Markdown and `llms.txt` after editing `index.html`:

```bash
node tools/build-md.js
```

Requires Node. It parses the `DATA` array out of `index.html`, so the two can never drift.

## Contributing

Corrections are very welcome, especially:

- Functions that exist but are missing here.
- Signatures that are wrong on a specific executor.
- Anything marked non-standard that has since been standardised.
- Names listed under **Myths** that turn out to be real.

**One requirement: cite a primary source.** An official specification, a vendor's own
documentation, the Roblox API dump, or working code from a public repository. Screenshots,
forum posts and "my executor has it" are not enough — that is exactly how the bad
documentation this project exists to correct got written.

If you cannot source something but are confident it is real, open an issue rather than a
pull request and say what you observed. Undocumented-but-real behaviour is worth recording
as a known gap.

To add an entry, edit the `DATA` array in `index.html`, then run `node tools/build-md.js`.

## Sources

- [unified-naming-convention/NamingStandard](https://github.com/unified-naming-convention/NamingStandard) — the UNC specification
- [docs.sunc.su](https://docs.sunc.su/) — the sUNC standard
- [luau.org](https://luau.org/library) — the Luau language reference
- [create.roblox.com](https://create.roblox.com/docs/reference/engine) — Roblox engine reference
- [robloxapi.github.io](https://robloxapi.github.io/ref/) — full API dump with version history
- [docs.potassium.pro](https://docs.potassium.pro/) and [seliware.com/docs](https://seliware.com/docs) — vendor documentation
- [celeryrblx.github.io/lua/rnet](https://celeryrblx.github.io/lua/rnet/) — the `rnet` packet library

## Disclaimer

This is an educational API reference. It documents what these functions are and how they
behave; it does not endorse using them, and availability depends entirely on the executor
you run. Many entries describe functions Roblox actively blocks.
