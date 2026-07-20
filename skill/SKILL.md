---
name: luau-executor
description: "Authoritative reference for Roblox Luau scripting and script executor APIs. Use when writing, reviewing, debugging or explaining any Lua/Luau code for Roblox, and whenever a .lua or .luau file is involved. Covers the UNC and sUNC standards, vendor extensions, the Luau language runtime, and function names that are widely cited but do not exist. Functions: hookfunction, hookmetamethod, getnamecallmethod, getrawmetatable, setreadonly, newcclosure, checkcaller, getgenv, getrenv, getgc, filtergc, getreg, getsenv, getscriptclosure, getscriptbytecode, debug.getupvalue, debug.getconstant, debug.getproto, debug.getstack, gethiddenproperty, sethiddenproperty, setscriptable, getthreadidentity, setthreadidentity, cloneref, compareinstances, gethui, getconnections, firesignal, replicatesignal, fireclickdetector, firetouchinterest, fireproximityprompt, Drawing.new, cleardrawcache, isrenderobj, readfile, writefile, listfiles, getcustomasset, request, http_request, WebSocket.connect, identifyexecutor, queue_on_teleport, setclipboard, crypt.hash, base64encode, lz4compress, rconsoleprint, mouse1click, keypress, getactors, run_on_actor, create_comm_channel, is_parallel, rnet, task.spawn, task.wait, buffer, bit32, __namecall. Topics: remote spy, metatable hooking, upvalue scanning, bytecode, ESP and drawing overlays, executor compatibility, anti-detection, parallel Luau actors, packet layer, RakNet."
license: MIT
metadata:
  source: https://github.com/CodeE4X-dev/docsz
  entries: 174
---

# Roblox Executor & Luau API Reference

Authoritative function reference for Roblox script executors and the Luau runtime.
Every claim here traces to a primary source: the UNC specification, the sUNC docs,
vendor documentation, or the Roblox engine API dump.

## How to use this skill

`references/REFERENCE.md` holds all 174 entries with full signatures, parameter
tables, caveats and examples. It is large — **do not read it whole.** Grep it for
the function you need:

```
grep -n -A 40 '^### `hookfunction`' references/REFERENCE.md
```

The rules below are the ones that cause the most broken code. Apply them without
needing to open the reference.

## Hard rules

1. **Never use a function that is not in the reference.** If you cannot find it,
   say so plainly rather than producing a plausible-looking call. This domain is
   full of fabricated APIs — an entire network of lookalike sites publishes
   invented function lists.
2. **Check the tag before relying on anything.**
   - `UNC` / `sUNC` — specified, safe to call directly.
   - `Non-standard` — one vendor implements it. Feature-detect: `if getfflag then`.
   - `Does not exist` — use the stated replacement.
3. **UNC and sUNC are different standards and they disagree.** Where they
   conflict, say so instead of silently picking one.
4. **Prefer `task.*` over `wait`/`spawn`/`delay`.** The legacy globals are
   deprecated and throttled. Note `task.spawn` runs immediately while legacy
   `spawn` defers — they are not interchangeable.

## Functions that do not exist

Refuse these and offer the replacement:

| Fabricated | Reality |
|---|---|
| `raknet.*` | No such global. The real packet library is **`rnet`**, and only a few executors have it. |
| `getnetworkping()` | Not an executor function. Use `Player:GetNetworkPing()`. |
| `getscriptthread()` | Does not exist. The real name is `getscriptfromthread`. |
| `getpcdvalue` / `setpcdvalue` | Do not exist. Use `gethiddenproperty` / `sethiddenproperty`. |
| `MaxSimulationRadius` | Removed from the engine. `SimulationRadius` is a hidden Player property — reach it via `sethiddenproperty`. |
| `WebSocket` `OnError` / `OnOpen` | Do not exist. There are exactly two events: `OnMessage` and `OnClose`. Wrap `WebSocket.connect` in `pcall` instead. |
| A `fireserver` executor helper | Does not exist. Intercept via `hookmetamethod(game, "__namecall", ...)` + `getnamecallmethod()`. |

`Hydroxide`, `SimpleSpy` and `BitBuffer` are **userland Lua libraries**, not
executor globals. Rule of thumb: if a name only appears after
`loadstring(game:HttpGet(...))()`, it is userland.

## Where the two standards conflict

| Function | Conflict |
|---|---|
| Drawing `Transparency` | UNC: `1` = opaque. sUNC: `0` = opaque. Inverted. |
| `lz4decompress` | UNC needs `(data, size)`. sUNC takes `(data)` only. |
| `fireclickdetector` | `distance` defaults to infinite under sUNC, zero under UNC. Pass it explicitly. |
| `newcclosure` | UNC says yielding inside throws. sUNC requires yielding to work. |
| `crypt.encrypt` | UNC returns `(ciphertext, iv)`; Script-Ware returns one value with a different signature. |

## What sUNC removed from UNC

If the target is a modern executor, these may be absent entirely: the whole
`cache` library, all `rconsole*` functions, all input functions (`mouse1click`,
`isrbxactive`, `keypress`, …), and all of `crypt` except base64. Also dropped:
`debug.getinfo`, `dofile`, `setclipboard`, `setrbxclipboard`, `setfpscap`,
`messagebox`, `queue_on_teleport`.

sUNC kept only `base64encode`, `base64decode`, `lz4compress`, `lz4decompress` as
bare globals, and warns if a `crypt` table exists at all.

## Gotchas that silently break scripts

- **`game:HttpGet` is not a Roblox API.** It was removed from the engine in 2018;
  in an executor it is executor-provided. `game:HttpGetAsync` is real but gated
  behind `RobloxScriptSecurity` — it only works because executors raise thread
  identity. Prefer `request` when you need status codes or error handling.
- **Never yield inside a metamethod hook.** No `task.wait`, no `InvokeServer`, no
  `WaitForChild` without a timeout.
- **Never re-enter the hooked operation inside its own hook.** Indexing a property
  inside an `__index` hook recurses forever. Use the returned original.
- **`__namecall` only fires for userdata, never plain tables**, and **dot-syntax
  calls bypass it** — `remote.FireServer(remote, x)` goes through `__index`.
- **`hookfunction` upvalue limit:** if the target is a Luau closure, the hook must
  have no more upvalues than the target. Wrap it in `newcclosure` to get around it.
- **`debug.getupvalue` often throws** because Luau inlines constant strings and
  numbers — they become constants, not upvalues. Use `debug.getconstant`.
- **`debug.getconstants` / `getupvalues` are sparse.** Iterate with `pairs`, never
  `ipairs`.
- **`debug.getproto` returns an inert proto** unless you pass `activated`. The
  working idiom is `debug.getproto(f, 1, true)[1]`.
- **`firetouchinterest` toggle is inverted and dual-typed:** `true` **or `0`**
  starts the touch, `false` **or `1`** ends it.
- **`fireproximityprompt` takes exactly one argument.** Any second parameter is wrong.
- **`replicatesignal` argument count must match the signal exactly** or it throws.
- **`firesignal` does not replicate** — it is client-local. Use `replicatesignal`
  when the server must see it.
- **`getconnections`: guard on `ForeignState`** before touching `Function` or
  `Thread`; they are `nil` for C connections and mishandling them can crash.
  Prefer `Disable()` over `Disconnect()` — it is reversible.
- **`crypt.generatebytes(16)` is not 16 bytes long.** It returns base64.
- **Drawing objects are not garbage collected with your script.** Destroy every
  one you create. `Visible` defaults to `false` on many executors.
- **`Drawing` `Image.Data` needs raw image bytes**, not a URL or an asset id.
- **`isrbxactive()` must be true** or every input function silently does nothing.
- **`WaitForChild` without a timeout yields forever** — always pass one in
  injected scripts.
- **`getrawmetatable` returns a read-only table.** `setreadonly(mt, false)` first,
  and set it back afterwards.
- **`_G` is a shared table, not the global environment.** Use `getgenv()`.
- **Actor VMs are separate.** `_G`, `shared`, `getgenv` and your metatable hooks do
  not cross into an Actor. Pass values through `run_on_actor` varargs.

## Privacy

Every `request` call is fingerprinted: executors inject a hardware identifier and
a persistent per-user id. Any endpoint contacted can correlate the user across
sessions and machines. Mention this when writing code that calls out to a server.

## Reference layout

`references/REFERENCE.md` is organised as 24 `##` categories, each containing
`###` entries per function. Grep by heading:

- Closures · Debug Library · Metatables · Environment & Garbage Collector
- Scripts · Reflection · Instances · Signals · Instance Cache
- Drawing & Render · Encoding & Compression · Crypt Library
- Filesystem · Input Simulation · Console (rconsole)
- HTTP & Network · WebSocket · RakNet / Packet Layer
- Actors & Parallel Luau · Miscellaneous · Vendor Namespaces
- Luau Runtime · Roblox API for Executors · Myths & Non-Existent Functions
