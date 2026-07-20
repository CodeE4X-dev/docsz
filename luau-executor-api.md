# Roblox Executor & Luau API Reference

Function reference for Roblox script executors: the UNC and sUNC standards, vendor
extensions, the Luau runtime, and widely-cited functions that do not actually exist.

Every entry traces to a primary source — an official specification, a vendor's own
documentation, or the Roblox engine API dump. Unverifiable claims were omitted rather
than guessed at.

## How to read the tags

| Tag | Meaning |
|---|---|
| **UNC** | Specified by the Unified Naming Convention. |
| **sUNC** | Specified by sUNC, which tests behaviour rather than mere presence. |
| **Non-standard** | A single vendor implements it. Feature-detect before calling. |
| **Does not exist** | Circulates widely but is not real. Each entry names the real alternative. |
| **Yields** | Blocks the calling thread until it completes. |
| **Throws** | Raises an error on failure instead of returning nil. |
| **Spotty support** | Inconsistent or missing across executors. |
| **Deprecated** | Removed or superseded. |

## Rules that prevent most mistakes

1. **UNC and sUNC are not the same standard, and they disagree.** sUNC removed the
   `cache`, `rconsole`, input and `crypt` categories entirely. Where the two conflict —
   Drawing's `Transparency` direction, `lz4decompress`'s parameter count — this reference
   states both readings. Do not silently pick one.
2. **Feature-detect anything tagged Non-standard.** `if getfflag then ... end`.
3. **`game:HttpGet` is not a Roblox API.** It was removed from the engine in 2018; in an
   executor it is executor-provided. Prefer `request` when you need real error handling.
4. **Never yield inside a metamethod hook.** `hookmetamethod` hooks must not block.
5. **Every `request` call is fingerprinted** with a hardware id and a persistent user id.

This document covers **174 entries** across **24 categories**.

## Contents

- [Closures](#closures) — 12 entries. Create, identify and hook Luau closures — the foundation of almost every executor script.
- [Debug Library](#debug-library) — 12 entries. Executor extensions to Luau's debug library — read and write bytecode constants, upvalues, protos and stack frames.
- [Metatables](#metatables) — 5 entries. Elevated access to locked metatables — read, write, and unfreeze what Roblox protects.
- [Environment & Garbage Collector](#environment-garbage-collector) — 5 entries. Reach the executor's globals, the game's globals, the Luau registry, and every live object on the heap.
- [Scripts](#scripts) — 9 entries. Enumerate scripts, read their bytecode, and reach into their environments.
- [Reflection](#reflection) — 6 entries. Read and write properties Roblox hides from scripts, and control the thread's security level.
- [Instances](#instances) — 10 entries. Interact with game objects — fire their events, read protected containers, and hide your own UI.
- [Signals](#signals) — 4 entries. Inspect, fire and replicate RBXScriptSignals — how remote spies and event hooks are built.
- [Instance Cache](#instance-cache) — 3 entries. Manipulate the internal Instance cache that maps engine objects to Lua references.
- [Drawing & Render](#drawing-render) — 15 entries. Draw shapes and text directly over the game window — the foundation of every ESP and overlay.
- [Encoding & Compression](#encoding-compression) — 4 entries. Base64 and LZ4 as bare globals — the only encoding surface sUNC kept.
- [Crypt Library](#crypt-library) — 5 entries. AES and hashing from the UNC era. sUNC deliberately removed all of this — read the notice below before relying on it.
- [Filesystem](#filesystem) — 11 entries. Read and write inside the executor's sandboxed workspace folder.
- [Input Simulation](#input-simulation) — 12 entries. Dispatch real mouse and keyboard input on the user's behalf. Removed from sUNC — UNC-era only.
- [Console (rconsole)](#console-rconsole) — 9 entries. Drive a separate console window for logging. UNC-era; removed from sUNC.
- [HTTP & Network](#http-network) — 2 entries. Make real HTTP requests from the client — and understand the identifying headers executors attach to them.
- [WebSocket](#websocket) — 1 entries. Open a persistent two-way connection to a server. Client only — you cannot host with this.
- [RakNet / Packet Layer](#raknet-packet-layer) — 6 entries. Raw packet access to Roblox's RakNet transport. Vendor-specific and rare — read the naming warning first.
- [Actors & Parallel Luau](#actors-parallel-luau) — 10 entries. Reach into the separate Lua VMs that Actor instances create. Vendor extensions — neither UNC nor sUNC covers any of this.
- [Miscellaneous](#miscellaneous) — 11 entries. Clipboard, teleport queues, FPS control and other utilities that resist categorisation.
- [Vendor Namespaces](#vendor-namespaces) — 5 entries. Executor-prefixed APIs. Most of today's standard globals were standardized out of these — worth knowing because old scripts still call them.
- [Luau Runtime](#luau-runtime) — 5 entries. The language itself — what Roblox's Luau removed from Lua 5.1, and the libraries you actually write scripts with.
- [Roblox API for Executors](#roblox-api-for-executors) — 4 entries. Engine APIs executor scripts lean on — including one that almost everyone misidentifies.
- [Myths & Non-Existent Functions](#myths-non-existent-functions) — 8 entries. Names that circulate widely in scripts and tutorials but are not real. Each entry says what to use instead.

---

## Closures

Create, identify and hook Luau closures — the foundation of almost every executor script.

### `checkcaller` → boolean

*UNC · sUNC*

Returns whether the function currently running was called by the executor rather than by the game. The standard guard inside a hook, so your own code does not trip the hook you just installed.

```lua
checkcaller(): boolean
```

**Returns:** `true` when the caller is an executor closure, `false` when it is game code.

```lua
local oldNamecall
oldNamecall = hookmetamethod(game, "__namecall", function(self, ...)
    -- only interfere when the GAME calls the method, never when we do
    if not checkcaller() and getnamecallmethod() == "Kick" then
        return nil
    end
    return oldNamecall(self, ...)
end)
```

**See also:** `hookmetamethod`, `getnamecallmethod`, `isexecutorclosure`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/closures.md

### `clonefunction` → function

*UNC · sUNC*

Generates a new closure from the bytecode of an existing function. The clone behaves identically but is a distinct object, so identity checks against the original fail.

```lua
clonefunction<A..., R...>(functionToClone: (A...) -> R...): (A...) -> R...
```

| Parameter | Type | Description |
|---|---|---|
| `functionToClone` | `function` | The function to copy. |

**Returns:** A new function with identical behaviour but a different reference.

> **NOTE:** sUNC requires the clone to **share the original's environment** — `getfenv(clone) == getfenv(original)` must be `true`.

> **NOTE:** sUNC also requires the clone to be **immune to hooks placed on the original**. Hooking the original must not affect the clone.

```lua
local function hello()
    print("Hello world")
end

local copy = clonefunction(hello)
copy()                          --> Hello world
print(copy == hello)            --> false
print(getfenv(copy) == getfenv(hello))  --> true
```

**See also:** `hookfunction`, `newcclosure`

Source: https://docs.sunc.su/Closures/clonefunction/

### `getfunctionhash` → string

*sUNC*

Returns the hex-represented SHA384 hash of a function's instructions and constants. Two structurally identical functions hash equal; functions differing only in a constant hash differently.

```lua
getfunctionhash(functionToHash: (...any) -> (...any)): string
```

| Parameter | Type | Description |
|---|---|---|
| `functionToHash` | `function` | The Luau function to hash. |

**Returns:** A 96-character lowercase hex string (SHA384).

> **CAUTION:** sUNC prescribes the algorithm: the **constants must be prepended to the instructions** (`l.p->code`) before hashing. A hash over instructions alone does not conform.

> **WARNING:** Must **throw** on C closures, with an error along the lines of `lua function expected`.

```lua
local function a() return 1 + 1 end
local function b() return 1 + 1 end
local function c() return 2 + 2 end

print(getfunctionhash(a) == getfunctionhash(b))  --> true
print(getfunctionhash(a) == getfunctionhash(c))  --> false
print(#getfunctionhash(a))                       --> 96
```

**See also:** `getscripthash`, `clonefunction`

Source: https://docs.sunc.su/Closures/getfunctionhash/

### `hookfunction` → function

*UNC · sUNC*

Replaces a function's behaviour with your own. Returns a reference to the original so it can still be invoked from inside the hook.

**Aliases:** `replaceclosure`

```lua
hookfunction<A1..., R1..., A2..., R2...>(functionToHook: (A1...) -> R1..., hook: (A2...) -> R2...): (A1...) -> R1...
```

| Parameter | Type | Description |
|---|---|---|
| `functionToHook` | `function` | The function to replace. |
| `hook` | `function` | The replacement function. |

**Returns:** The original, pre-hook function. Always keep this — it is the only way back.

> **WARNING:** **Upvalue restriction.** If the target is a Luau closure (`islclosure(target)` is `true`), the hook must have **fewer than or equal to** the target's upvalue count. Exceeding it fails or errors.

> **TIP:** To get around the upvalue limit, wrap the hook in `newcclosure` or a fresh Luau closure before passing it.

> **NOTE:** sUNC requires **all nine closure-pair combinations** to work — Luau, `newcclosure`-wrapped and C, in every source/target pairing. UNC effectively tested only one.

```lua
local function greet(name)
    return "Hi " .. name
end

local original
original = hookfunction(greet, function(name)
    return "Hooked: " .. name
end)

print(greet("Bob"))      --> Hooked: Bob
print(original("Bob"))   --> Hi Bob
```

**See also:** `restorefunction`, `hookmetamethod`, `newcclosure`, `islclosure`

Source: https://docs.sunc.su/Closures/hookfunction/

### `hookmetamethod` → function

*UNC · sUNC*

Hooks a single metamethod of an object's metatable and returns the original. The usual entry point for intercepting `__namecall` and `__index` on Roblox instances.

```lua
hookmetamethod(object: table | Instance | userdata, metamethodName: string, hook: (...any) -> (...any)): (...any) -> (...any)
```

| Parameter | Type | Description |
|---|---|---|
| `object` | `table \| Instance \| userdata` | The object whose metatable is hooked. |
| `metamethodName` | `string` | Metamethod name, e.g. `"__namecall"` or `"__index"`. |
| `hook` | `function` | The replacement metamethod. |

**Returns:** The original metamethod.

> **WARNING:** **The hook must not yield or block the thread.** No `task.wait`, no `WaitForChild` without a timeout, no `InvokeServer`.

> **WARNING:** **Do not invoke the hooked operation from inside the hook** — indexing a property of an Instance inside an `__index` hook recurses infinitely. Use the returned original, or `rawget`.

> **NOTE:** `__namecall` only fires for **userdata**, never for plain Lua tables. Every Roblox `Instance` is userdata sharing one metatable, which is why hooking `game` intercepts every instance in the game.

> **NOTE:** sUNC allows this to be implemented in Luau, but only if `hookfunction` is already correctly implemented in C++.

```lua
local oldIndex
oldIndex = hookmetamethod(game, "__index", function(self, key)
    if not checkcaller() and key == "Health" then
        return 100
    end
    return oldIndex(self, key)
end)
```

**See also:** `hookfunction`, `getnamecallmethod`, `getrawmetatable`, `checkcaller`

Source: https://docs.sunc.su/Closures/hookmetamethod/

### `iscclosure` → boolean

*UNC · sUNC*

Returns whether the function is a closure whose source is written in C rather than Luau.

```lua
iscclosure(func: (...any) -> (...any)): boolean
```

| Parameter | Type | Description |
|---|---|---|
| `func` | `function` | The function to check. |

**Returns:** `true` for a C closure.

```lua
print(iscclosure(print))           --> true
print(iscclosure(function() end))  --> false
```

**See also:** `islclosure`, `newcclosure`, `isexecutorclosure`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/closures.md

### `islclosure` → boolean

*UNC · sUNC*

The inverse of `iscclosure` — returns whether the function is a Luau closure.

```lua
islclosure(func: (...any) -> (...any)): boolean
```

| Parameter | Type | Description |
|---|---|---|
| `func` | `function` | The function to check. |

**Returns:** `true` for a Luau closure.

```lua
print(islclosure(function() end))  --> true
print(islclosure(print))           --> false
```

**See also:** `iscclosure`, `hookfunction`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/closures.md

### `isexecutorclosure` → boolean

*UNC · sUNC*

Returns whether the function was created by the executor rather than by the game or Roblox. Includes closures obtained from `getscriptclosure` and `loadstring`.

**Aliases:** `checkclosure`, `isourclosure`

```lua
isexecutorclosure(func: (...any) -> (...any)): boolean
```

| Parameter | Type | Description |
|---|---|---|
| `func` | `function` | The function to check. |

**Returns:** `true` when the function belongs to the executor environment.

```lua
print(isexecutorclosure(function() end))     --> true
print(isexecutorclosure(isexecutorclosure))  --> true  (executor API itself)
print(isexecutorclosure(print))              --> false (genuine Roblox global)
```

**See also:** `checkcaller`, `getscriptclosure`, `loadstring`

Source: https://docs.sunc.su/Closures/isexecutorclosure/

### `loadstring` → function?

*UNC · sUNC*

Compiles a Luau source string into a callable chunk running in the global environment. Executors ship their own implementation because Roblox disables the engine's by default.

```lua
loadstring<A...>(source: string, chunkname: string?): (((A...) -> any) | nil, string?)
```

| Parameter | Type | Description |
|---|---|---|
| `source` | `string` | Luau source code. |
| `chunkname` | `string?` | Name used in error messages and debug info. Defaults to a random string when omitted. |

**Returns:** The compiled chunk, or `nil` plus an error message string when compilation fails.

> **CAUTION:** **Must not throw on a syntax error** — it returns `nil, errorMessage`. Compare `loadfile`, which sUNC requires to throw instead.

> **WARNING:** Vanilla Lua allows `source` to contain bytecode. UNC states plainly this is a security vulnerability and **should not be implemented**.

```lua
local fn, err = loadstring("return 10 * 5")
if fn then
    print(fn())   --> 50
else
    warn("Compile failed:", err)
end

-- failure returns nil + message, it does not throw
local bad, why = loadstring("this is not luau")
print(bad, why)   --> nil  [string "..."]:1: ...
```

**See also:** `loadfile`, `dofile`, `isexecutorclosure`

Source: https://docs.sunc.su/Closures/loadstring/

### `newcclosure` → function

*UNC · sUNC*

Wraps a Luau function so that it reports as a C closure. Used to disguise executor functions from `iscclosure` checks and to sidestep the `hookfunction` upvalue limit.

```lua
newcclosure<A..., R...>(functionToWrap: (A...) -> R...): (A...) -> R...
```

| Parameter | Type | Description |
|---|---|---|
| `functionToWrap` | `function` | The Luau function to wrap. |

**Returns:** A new C closure that forwards to the original.

> **WARNING:** **Do not implement with coroutines.** sUNC explicitly fails implementations built on `coroutine.wrap` — this is the single largest cause of executors failing the suite.

> **CAUTION:** **The wrapped function must still be able to yield** — calling `task.wait` inside it has to work. Note this pulls against the coroutine ban, which is exactly what forces a real C-level implementation.

> **CAUTION:** **Error spoofing:** errors raised inside must surface as *C closure* errors, not Luau errors.

> **CAUTION:** **The returned function must have no upvalues.**

> **NOTE:** UNC's older guidance said yielding inside a C closure throws. sUNC reverses this and requires yielding to work. Behaviour therefore depends on which standard your executor targets.

```lua
local wrapped = newcclosure(function()
    task.wait(1)          -- must be allowed under sUNC
    return "done"
end)

print(iscclosure(wrapped))  --> true
print(wrapped())            --> done
```

**See also:** `iscclosure`, `hookfunction`, `clonefunction`

Source: https://docs.sunc.su/Closures/newcclosure/

### `restorefunction` → void

*sUNC*

Reverts a hooked function to its original definition, unwinding every layer even if it was hooked repeatedly.

```lua
restorefunction(functionToRestore: (...any) -> (...any)): ()
```

| Parameter | Type | Description |
|---|---|---|
| `functionToRestore` | `function` | The previously hooked function. |

**Returns:** Nothing.

> **CAUTION:** **Must error when the function was never hooked**, with a message along the lines of `restorefunction: function is not hooked`.

> **NOTE:** Restores through **multiple** hook layers back to the very first original, not just the most recent hook.

```lua
hookfunction(print, function() end)
-- print is now silenced
restorefunction(print)
print("back to normal")   --> back to normal
```

**See also:** `hookfunction`

Source: https://docs.sunc.su/Closures/restorefunction/

### `getcallingscript` → BaseScript?

*UNC · sUNC*

Returns the script responsible for the function currently running. Used inside hooks to allow or deny specific callers.

```lua
getcallingscript(): BaseScript | ModuleScript | nil
```

**Returns:** The calling script, or `nil` when there is none.

> **CAUTION:** sUNC requires the correct script to be returned **even if that script set its own `script` global to `nil`** — a common hiding trick.

> **WARNING:** Inside a `__namecall` hook, call methods on the result with **dot notation** (`caller.IsDescendantOf(caller, x)`). Using `:` re-enters your own hook.

```lua
local oldNamecall
oldNamecall = hookmetamethod(game, "__namecall", function(self, ...)
    local caller = getcallingscript()
    -- dot notation, NOT colon — colon would recurse into this hook
    if caller and caller.IsDescendantOf(caller, game.Players) then
        return nil
    end
    return oldNamecall(self, ...)
end)
```

**See also:** `getscriptfromthread`, `getrunningscripts`, `hookmetamethod`

Source: https://docs.sunc.su/Scripts/getcallingscript/

## Debug Library

Executor extensions to Luau's debug library — read and write bytecode constants, upvalues, protos and stack frames.

### `debug.getconstant` → any

*UNC · sUNC · Throws*

Returns the constant at the given index in a function's constant table.

```lua
debug.getconstant(func: (...any) -> (...any) | number, index: number): number | string | boolean | nil
```

| Parameter | Type | Description |
|---|---|---|
| `func` | `function \| number` | A Luau function, or a stack level. |
| `index` | `number` | Constant index (1-based). |

**Returns:** The constant value. Constants may legitimately be `nil` at a given index.

> **WARNING:** **Throws** when the constant does not exist. It does not return `nil` for a missing index.

> **WARNING:** **Throws on C closures.** The whole debug library is Luau-only — you cannot inspect `print`.

> **NOTE:** Indices are bytecode-dependent and sparse. In UNC's own example index 1 is `"print"`, index 2 is `nil`, and index 3 is `"Hello, world!"`.

```lua
local function test()
    print("Hello, world!")
end

print(debug.getconstant(test, 1))  --> print
print(debug.getconstant(test, 2))  --> nil
print(debug.getconstant(test, 3))  --> Hello, world!
```

**See also:** `debug.getconstants`, `debug.setconstant`, `debug.getupvalue`

Source: https://docs.sunc.su/Debug/getconstant/

### `debug.getconstants` → table

*UNC · sUNC*

Returns the entire constant table of a Luau function.

```lua
debug.getconstants(func: (...any) -> (...any) | number): { number | string | boolean | nil }
```

| Parameter | Type | Description |
|---|---|---|
| `func` | `function \| number` | A Luau function, or a stack level. |

**Returns:** A list of every constant. The table is **sparse**.

> **CAUTION:** **Do not iterate with `ipairs`.** Constants can be `nil` or skipped entirely, so `ipairs` stops early. Use `pairs`.

```lua
local function test()
    local x = 5
    print("a", x)
end

for i, c in pairs(debug.getconstants(test)) do
    print(i, c)
end
```

**See also:** `debug.getconstant`, `debug.setconstant`

Source: https://docs.sunc.su/Debug/getconstants/

### `debug.getinfo` → table

*UNC · Spotty support*

Returns a table of debug information about a function or stack level. This is the executor's Lua 5.1-style table form — distinct from Roblox's native `debug.info`, which returns a tuple.

```lua
debug.getinfo(func: (...any) -> (...any) | number): DebugInfo
```

| Parameter | Type | Description |
|---|---|---|
| `func` | `function \| number` | A function, or a stack level. |

**Returns:** A `DebugInfo` table — see the field list below.

**DebugInfo fields**

| Name | Type | Description |
|---|---|---|
| `source` | `string` | Name of the chunk that created the function. |
| `short_src` | `string` | Printable version of `source`, for error messages. |
| `func` | `function` | The function itself. |
| `what` | `string` | `"Lua"` for Luau functions, `"C"` for C functions. |
| `currentline` | `number` | Currently executing line, or `-1` when unavailable. |
| `name` | `string` | Function name; an empty string when none was found. |
| `nups` | `number` | Number of upvalues. |
| `numparams` | `number` | Number of parameters. **Always 0 for C functions.** |
| `is_vararg` | `number` | `1` when variadic, `0` when not — a number, not a boolean. |

> **CAUTION:** **Dropped by sUNC.** It is not part of the modern standard, and some executors ship it with fields missing.

> **NOTE:** Roblox natively provides `debug.info(level, options)` which returns a tuple selected by an option string. That one works in ordinary game scripts; this one does not.

```lua
local function demo(a, b) return a + b end

local info = debug.getinfo(demo)
print(info.numparams)   --> 2
print(info.nups)        --> 0
print(info.what)        --> Lua
print(info.is_vararg)   --> 0
```

**See also:** `debug.getprotos`, `getscriptclosure`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/debug.md

### `debug.getproto` → function | table

*UNC · sUNC · Throws · Security*

Returns a nested function (proto) defined inside another function, by index.

```lua
debug.getproto(func: (...any) -> (...any) | number, index: number, activated: boolean?): (...any) -> (...any) | { (...any) -> (...any) }
```

| Parameter | Type | Description |
|---|---|---|
| `func` | `function \| number` | A Luau function, or a stack level. |
| `index` | `number` | Proto index (1-based). |
| `activated` | `boolean?` | When `true`, returns a **table of every active closure** of that proto instead of the proto itself. |

**Returns:** The proto when `activated` is falsy, or a list of live closures when `activated` is `true`.

> **CAUTION:** **A proto retrieved without `activated` is usually not callable** — debug information is preserved but the closure is inert. sUNC requires exactly this: inactive protos must not be callable, because callable ones create vulnerabilities.

> **TIP:** The working idiom is `debug.getproto(f, 1, true)[1]` — activate, then take the first live closure.

> **WARNING:** Throws on C closures.

```lua
local function outer()
    local function inner()
        return "secret"
    end
end

-- inert: debug info only
local proto = debug.getproto(outer, 1)

-- callable: grab the live closure
local live = debug.getproto(outer, 1, true)[1]
print(live())   --> secret
```

**See also:** `debug.getprotos`, `debug.getconstants`

Source: https://docs.sunc.su/Debug/getproto/

### `debug.getprotos` → table

*UNC · sUNC · Security*

Returns every proto (nested function) defined inside the given function.

```lua
debug.getprotos(func: (...any) -> (...any) | number): { (...any) -> (...any) }
```

| Parameter | Type | Description |
|---|---|---|
| `func` | `function \| number` | A Luau function, or a stack level. |

**Returns:** A list of protos, subject to the same callability caveat as `debug.getproto`.

> **CAUTION:** Same limitation as `debug.getproto` — the returned protos carry debug info but are typically not callable. Re-fetch each with `debug.getproto(func, i, true)[1]` to invoke it.

```lua
local function outer()
    local function a() return 1 end
    local function b() return 2 end
end

for i in pairs(debug.getprotos(outer)) do
    local fn = debug.getproto(outer, i, true)[1]
    print(i, fn())
end
```

**See also:** `debug.getproto`

Source: https://docs.sunc.su/Debug/getprotos/

### `debug.getstack` → any | table

*UNC · sUNC · Throws*

Reads a value out of a live stack frame by register index, or returns the whole frame.

```lua
debug.getstack(level: number, index: number?): any | { any }
```

| Parameter | Type | Description |
|---|---|---|
| `level` | `number` | Stack level to inspect. |
| `index` | `number?` | Register index. When omitted the **entire stack frame** is returned as a table. |

**Returns:** The value at that register, or the full frame when `index` is omitted.

> **WARNING:** **Throws** when no value exists at the requested index.

```lua
local function demo()
    local a = 10
    local b = 20
    print(debug.getstack(1, 1))   --> 10
    print(debug.getstack(1, 2))   --> 20
end
demo()
```

**See also:** `debug.setstack`, `debug.getupvalue`

Source: https://docs.sunc.su/Debug/getstack/

### `debug.getupvalue` → any

*UNC · sUNC · Throws*

Returns the upvalue at the given index — an external local variable captured by the function.

```lua
debug.getupvalue(func: (...any) -> (...any) | number, index: number): any
```

| Parameter | Type | Description |
|---|---|---|
| `func` | `function \| number` | A Luau function, or a stack level. |
| `index` | `number` | Upvalue index (1-based). |

**Returns:** The captured value.

> **WARNING:** **Luau inlines constant strings and numbers.** A captured literal often is not an upvalue at all — it becomes a constant, and this throws `upvalue index out of range`. Reach for `debug.getconstant` instead when that happens.

> **WARNING:** An out-of-bounds index such as `0` must **error**, not return `nil`.

```lua
local counter = 0                 -- captured by reference: a real upvalue
local function increment()
    counter = counter + 1
end

print(debug.getupvalue(increment, 1))  --> 0

-- but a captured literal is usually INLINED as a constant:
local name = "steve"
local function greet() return name end
-- debug.getupvalue(greet, 1) may throw; use debug.getconstant(greet, 1)
```

**See also:** `debug.getupvalues`, `debug.setupvalue`, `debug.getconstant`

Source: https://docs.sunc.su/Debug/getupvalue/

### `debug.getupvalues` → table

*UNC · sUNC*

Returns every upvalue captured by the function.

```lua
debug.getupvalues(func: (...any) -> (...any) | number): { any }
```

| Parameter | Type | Description |
|---|---|---|
| `func` | `function \| number` | A Luau function, or a stack level. |

**Returns:** A list of upvalues. Returns an **empty table** when there are none — it does not error.

> **CAUTION:** Like `debug.getconstants`, entries can be `nil` or skipped. Iterate with `pairs`, not `ipairs`.

```lua
local a, b = 1, "two"
local function fn()
    return a, b
end

for i, v in pairs(debug.getupvalues(fn)) do
    print(i, v)
end
```

**See also:** `debug.getupvalue`, `debug.setupvalue`

Source: https://docs.sunc.su/Debug/getupvalues/

### `debug.setconstant` → void

*UNC · sUNC · Throws*

Overwrites the constant at the given index in a function's constant table.

```lua
debug.setconstant(func: (...any) -> (...any) | number, index: number, value: number | string | boolean | nil): ()
```

| Parameter | Type | Description |
|---|---|---|
| `func` | `function \| number` | A Luau function, or a stack level. |
| `index` | `number` | Constant index. |
| `value` | `any` | The replacement value. |

**Returns:** Nothing.

> **WARNING:** **The type of `value` must match the existing constant's type**, otherwise it throws.

> **NOTE:** sUNC notes that if `game` is a mutable global, constant indices shift — the same source can produce different indices.

```lua
local function announce()
    print("original")
end

debug.setconstant(announce, 2, "replaced")
announce()   --> replaced
```

**See also:** `debug.getconstant`, `debug.setupvalue`

Source: https://docs.sunc.su/Debug/setconstant/

### `debug.setstack` → void

*UNC · sUNC · Throws*

Writes a value into a register of a live stack frame.

```lua
debug.setstack(level: number, index: number, value: any): ()
```

| Parameter | Type | Description |
|---|---|---|
| `level` | `number` | Stack level. |
| `index` | `number` | Register index. |
| `value` | `any` | The replacement value. |

**Returns:** Nothing.

> **WARNING:** The type of `value` must match what currently occupies the register.

> **NOTE:** The write must take precedence over arithmetic already applied within the frame — sUNC's test expects the injected value, not the computed one.

```lua
local function demo()
    local value = 19
    debug.setstack(1, 1, 100)
    return value
end
print(demo())   --> 100
```

**See also:** `debug.getstack`

Source: https://docs.sunc.su/Debug/setstack/

### `debug.setupvalue` → void

*UNC · sUNC*

Replaces the upvalue at the given index.

```lua
debug.setupvalue(func: (...any) -> (...any) | number, index: number, value: any): ()
```

| Parameter | Type | Description |
|---|---|---|
| `func` | `function \| number` | A Luau function, or a stack level. |
| `index` | `number` | Upvalue index. |
| `value` | `any` | The replacement value. |

**Returns:** Nothing.

> **NOTE:** Notably the only debug setter UNC documents **without** a type-match requirement.

```lua
local counter = 0
local function increment()
    counter = counter + 1
    return counter
end

debug.setupvalue(increment, 1, 100)
print(increment())   --> 101
```

**See also:** `debug.getupvalue`, `debug.setconstant`

Source: https://docs.sunc.su/Debug/setupvalue/

### `debug.isvalidlevel` → boolean

*Non-standard*

Returns whether the given stack level exists and can be inspected. Documented by Potassium; it is in neither UNC nor sUNC.

```lua
debug.isvalidlevel(level: number): boolean
```

| Parameter | Type | Description |
|---|---|---|
| `level` | `number` | The stack level to test. |

**Returns:** `true` when the level is valid.

> **CAUTION:** **Non-standard.** Verified only in Potassium's official documentation. Feature-detect before calling.

```lua
if debug.isvalidlevel and debug.isvalidlevel(2) then
    print(debug.getstack(2))
end
```

**See also:** `debug.getstack`

Source: https://potassium.gitbook.io/api

## Metatables

Elevated access to locked metatables — read, write, and unfreeze what Roblox protects.

### `getrawmetatable` → table?

*UNC · sUNC*

Returns an object's real metatable, bypassing the `__metatable` field that normally hides it.

```lua
getrawmetatable(object: { any } | userdata): { [any]: any } | nil
```

| Parameter | Type | Description |
|---|---|---|
| `object` | `table \| userdata` | The object whose metatable is retrieved. |

**Returns:** The raw metatable, or `nil` when the object has none.

> **NOTE:** Where `getmetatable(game)` returns the protection string, `getrawmetatable(game)` returns the actual table.

> **CAUTION:** sUNC requires `getrawmetatable(newproxy(false))` to return **`nil`**, not to error.

> **CAUTION:** The returned metatable is usually **read-only**. Call `setreadonly(mt, false)` before writing to it.

```lua
local mt = getrawmetatable(game)
print(getmetatable(game))   --> The metatable is locked
print(typeof(mt))           --> table

setreadonly(mt, false)      -- required before writing
local oldIndex = mt.__index
```

**See also:** `setrawmetatable`, `setreadonly`, `hookmetamethod`, `isreadonly`

Source: https://docs.sunc.su/Metatable/getrawmetatable/

### `setrawmetatable` → any

*UNC · sUNC*

Sets an object's metatable, bypassing `__metatable` protection.

```lua
setrawmetatable<T>(object: T & ({ any } | userdata), metatable: { any }): T
```

| Parameter | Type | Description |
|---|---|---|
| `object` | `table \| userdata` | The object to modify. |
| `metatable` | `table` | The new metatable. |

**Returns:** The object.

```lua
local t = setmetatable({}, { __metatable = "locked" })
setrawmetatable(t, { __index = function() return "injected" end })
print(t.anything)   --> injected
```

**See also:** `getrawmetatable`, `setreadonly`

Source: https://docs.sunc.su/Metatable/setrawmetatable/

### `getnamecallmethod` → string?

*UNC · sUNC*

Returns the name of the method that triggered the currently running `__namecall` metamethod. The core of every remote-interception script.

```lua
getnamecallmethod(): string?
```

**Returns:** The method name, or `nil` when not inside a `__namecall` hook.

> **CAUTION:** Called outside a `__namecall` hook it must return **`nil`**, not error.

> **WARNING:** `__namecall` fires only for **colon** calls. `remote.FireServer(remote, args)` written with a dot goes through `__index` instead and slips straight past your hook — a standard evasion and a standard blind spot.

```lua
local oldNamecall
oldNamecall = hookmetamethod(game, "__namecall", function(self, ...)
    local method = getnamecallmethod()
    if not checkcaller() and method == "FireServer" then
        print("remote fired:", self:GetFullName(), ...)
    end
    return oldNamecall(self, ...)
end)
```

**See also:** `hookmetamethod`, `checkcaller`, `getcallingscript`

Source: https://docs.sunc.su/Metatable/getnamecallmethod/

### `isreadonly` → boolean

*UNC · sUNC*

Returns whether a table is frozen. Functionally identical to `table.isfrozen`, but also accepts userdata.

```lua
isreadonly(table: { any }): boolean
```

| Parameter | Type | Description |
|---|---|---|
| `table` | `table \| userdata` | The object to test. |

**Returns:** `true` when the object is frozen.

```lua
local t = table.freeze({})
print(isreadonly(t))   --> true

setreadonly(t, false)
print(isreadonly(t))   --> false
```

**See also:** `setreadonly`, `getrawmetatable`

Source: https://docs.sunc.su/Metatable/isreadonly/

### `setreadonly` → void

*UNC · sUNC*

Freezes or unfreezes a table. This is the inverse of `table.freeze`, which Luau otherwise makes permanent — the only way to write to a frozen table.

```lua
setreadonly(table: { any }, state: boolean): ()
```

| Parameter | Type | Description |
|---|---|---|
| `table` | `table \| userdata` | The object to modify. |
| `state` | `boolean` | `true` to freeze, `false` to unfreeze. |

**Returns:** Nothing.

> **TIP:** Luau marks every standard library table and the global table read-only. This is how you patch `string`, `math`, or an Instance metatable.

> **CAUTION:** Re-freeze what you unfroze. Leaving core tables writable is an obvious detection signal.

```lua
local mt = getrawmetatable(game)
setreadonly(mt, false)

local oldIndex = mt.__index
mt.__index = newcclosure(function(self, key)
    return oldIndex(self, key)
end)

setreadonly(mt, true)   -- put it back
```

**See also:** `isreadonly`, `getrawmetatable`, `hookmetamethod`

Source: https://docs.sunc.su/Metatable/setreadonly/

## Environment & Garbage Collector

Reach the executor's globals, the game's globals, the Luau registry, and every live object on the heap.

### `getgenv` → table

*UNC · sUNC*

Returns the executor's own global environment. Anything written here persists across separately executed scripts, which makes it the standard place for load-once guards and shared state.

```lua
getgenv(): { any }
```

**Returns:** The executor's writable global table.

> **CAUTION:** sUNC requires isolation: **changes to a thread's environment via `getfenv` must not leak into `getgenv`**, and setting a global to `nil` must not erase the `getgenv` entry.

> **NOTE:** Distinct from `getrenv`, which returns the *game's* environment. Writing to `getgenv` does not expose anything to game scripts.

```lua
if getgenv().__MY_SCRIPT_LOADED then
    return warn("already running")
end
getgenv().__MY_SCRIPT_LOADED = true

getgenv().sharedConfig = { walkSpeed = 100 }
```

**See also:** `getrenv`, `getreg`, `getsenv`

Source: https://docs.sunc.su/Environment/getgenv/

### `getrenv` → table

*UNC · sUNC*

Returns the global environment of the game client — the globals ordinary LocalScripts and ModuleScripts see.

```lua
getrenv(): { any }
```

**Returns:** The game's global table.

> **WARNING:** sUNC warns that `_G` and `shared` must be implemented properly in this environment. Several executors leak them into the main thread's globals after `getrenv()` is called, which is a live detection vector.

> **TIP:** Hooking `getrenv().require` is the usual way to intercept every module load in the game.

```lua
local renv = getrenv()
print(renv.print == print)   --> false (game's print vs executor's)

local oldRequire = renv.require
renv.require = newcclosure(function(module)
    print("required:", module:GetFullName())
    return oldRequire(module)
end)
```

**See also:** `getgenv`, `getsenv`, `getreg`

Source: https://docs.sunc.su/Environment/getrenv/

### `getreg` → table

*sUNC*

Returns the Luau registry — the internal table holding every reference the VM tracks, including all live threads.

```lua
getreg(): { [any]: any }
```

**Returns:** The registry table.

> **CAUTION:** sUNC-only; not part of UNC. The registry is large and walking it is slow — prefer `filtergc` when you are searching for something specific.

```lua
for i, v in pairs(getreg()) do
    if type(v) == "thread" then
        print("thread:", v, coroutine.status(v))
    end
end
```

**See also:** `getgc`, `filtergc`, `getgenv`

Source: https://docs.sunc.su/Environment/getreg/

### `getgc` → table

*UNC · sUNC*

Returns every object currently tracked by the Luau garbage collector — functions and userdata by default, tables as well when asked.

```lua
getgc(includeTables: boolean?): { function | userdata | table }
```

| Parameter | Type | Description |
|---|---|---|
| `includeTables` | `boolean?` | When `true`, tables are included. Defaults to `false`. |

**Returns:** A list of live collectable objects.

> **CAUTION:** When `includeTables` is falsy, tables must **not** appear in the result — sUNC tests this specifically.

> **TIP:** `getgc` returns everything and leaves the searching to you. `filtergc` pushes the search down into the executor and is dramatically faster.

```lua
for _, obj in pairs(getgc(true)) do
    if type(obj) == "table" and rawget(obj, "Balance") then
        print("found a table with a Balance field")
    end
end
```

**See also:** `filtergc`, `getreg`

Source: https://docs.sunc.su/Environment/getgc/

### `filtergc` → function | table

*sUNC*

Searches the garbage collector for functions or tables matching a filter. The modern replacement for hand-walking `getgc`, and far faster.

```lua
filtergc(filterType: "function" | "table", filterOptions: table, returnOne: boolean?): any
```

| Parameter | Type | Description |
|---|---|---|
| `filterType` | `string` | Either `"function"` or `"table"`. |
| `filterOptions` | `table` | The filter — see the two option tables below. |
| `returnOne` | `boolean?` | When `true`, returns the first match instead of a list. Defaults to `false`. |

**Returns:** A single match when `returnOne` is `true`, otherwise a list of matches.

**FunctionFilterOptions**

| Name | Type | Description |
|---|---|---|
| `Name` | `string?` | Function name to match. Default `nil`. |
| `IgnoreExecutor` | `boolean?` | Skip executor-created closures. **Defaults to `true`.** |
| `Hash` | `string?` | Match against the function's hash. Default `nil`. |
| `Constants` | `{any}?` | Constants the function must contain. Does not apply to C closures. |
| `Upvalues` | `{any}?` | Upvalues the function must capture. Does not apply to C closures. |

**TableFilterOptions**

| Name | Type | Description |
|---|---|---|
| `Keys` | `{any}?` | Keys the table must have. Uses *also includes* semantics. |
| `Values` | `{any}?` | Values the table must contain. *Only includes* semantics. |
| `KeyValuePairs` | `{[any]: any}?` | Exact key/value pairs. *Only includes* semantics. |
| `Metatable` | `table?` | The table's metatable must match. *Only includes* semantics. |

> **CAUTION:** `IgnoreExecutor` defaults to **`true`** — your own script's functions are excluded unless you turn it off.

> **CAUTION:** A GC value must still be referenced by a live thread to be findable. Objects only reachable from a dead coroutine will not appear.

> **NOTE:** `Constants`, `Upvalues` and `Hash` filters have no effect on C closures, which carry neither.

```lua
-- find the function that handles a purchase
local buy = filtergc("function", {
    Constants = { "PurchaseItem" },
    IgnoreExecutor = true
}, true)

-- find the table holding player settings
local settings = filtergc("table", {
    Keys = { "WalkSpeed", "JumpPower" }
}, true)
```

**See also:** `getgc`, `getreg`, `debug.getconstants`

Source: https://docs.sunc.su/Environment/filtergc/

## Scripts

Enumerate scripts, read their bytecode, and reach into their environments.

### `getsenv` → table?

*UNC · sUNC*

Returns the global environment of a running script, exposing every non-local variable and function it declared.

```lua
getsenv(script: BaseScript | ModuleScript): { [any]: any } | nil
```

| Parameter | Type | Description |
|---|---|---|
| `script` | `BaseScript \| ModuleScript` | A script currently running on the client. |

**Returns:** The script's environment table.

> **WARNING:** **Throws** when the script is not running.

> **CAUTION:** Returns **`nil`** when the script runs on a different Lua state — for example inside an `Actor`.

```lua
local ls = game.Players.LocalPlayer.PlayerScripts:FindFirstChild("Movement")
local env = getsenv(ls)

for name, value in pairs(env) do
    print(name, typeof(value))
end

if env.speed then env.speed = 200 end
```

**See also:** `getgenv`, `getrenv`, `getrunningscripts`

Source: https://docs.sunc.su/Scripts/getsenv/

### `getscripts` → table

*UNC · sUNC*

Returns every script instance present in the game, whether running or not.

```lua
getscripts(): { BaseScript | ModuleScript }
```

**Returns:** A list of all script instances.

```lua
for _, s in pairs(getscripts()) do
    print(s.ClassName, s:GetFullName())
end
```

**See also:** `getrunningscripts`, `getloadedmodules`

Source: https://docs.sunc.su/Scripts/getscripts/

### `getrunningscripts` → table

*UNC · sUNC*

Returns only the scripts that are currently executing.

```lua
getrunningscripts(): { BaseScript | ModuleScript }
```

**Returns:** A list of running scripts.

> **CAUTION:** sUNC requires these to be found **regardless of mutations the script made to itself** — including setting its own `script` global to `nil` or reassigning it.

```lua
for _, s in pairs(getrunningscripts()) do
    print(s:GetFullName())
end
```

**See also:** `getscripts`, `getcallingscript`, `getsenv`

Source: https://docs.sunc.su/Scripts/getrunningscripts/

### `getloadedmodules` → table

*UNC · sUNC*

Returns the ModuleScripts that have actually been `require`d — not every ModuleScript in the game.

```lua
getloadedmodules(excludeCore: boolean?): { ModuleScript }
```

| Parameter | Type | Description |
|---|---|---|
| `excludeCore` | `boolean?` | When `true`, omits CoreScript modules. |

**Returns:** A list of loaded ModuleScripts.

> **NOTE:** Only `require`d modules appear. A ModuleScript sitting unused in ReplicatedStorage will not be listed.

```lua
for _, m in pairs(getloadedmodules(true)) do
    print(m:GetFullName())
end
```

**See also:** `getscripts`, `getscriptclosure`

Source: https://docs.sunc.su/Scripts/getloadedmodules/

### `getscriptbytecode` → string?

*UNC · sUNC*

Returns the raw compiled Luau bytecode of a script.

**Aliases:** `dumpstring`

```lua
getscriptbytecode(script: BaseScript | ModuleScript): string | nil
```

| Parameter | Type | Description |
|---|---|---|
| `script` | `BaseScript \| ModuleScript` | The script to dump. |

**Returns:** The bytecode string, or **`nil`** when the script has no bytecode.

> **CAUTION:** Returns `nil` rather than throwing when there is nothing to dump — check before using.

```lua
local bc = getscriptbytecode(game.Players.LocalPlayer.PlayerScripts.Main)
if bc then
    print(#bc .. " bytes of bytecode")
    writefile("dump.luac", bc)
end
```

**See also:** `getscripthash`, `getscriptclosure`, `decompile`

Source: https://docs.sunc.su/Scripts/getscriptbytecode/

### `getscripthash` → string?

*UNC · sUNC*

Returns a SHA384 hash of a script's bytecode. Useful for detecting when a script's code has changed.

```lua
getscripthash(script: BaseScript | ModuleScript): string | nil
```

| Parameter | Type | Description |
|---|---|---|
| `script` | `BaseScript \| ModuleScript` | The script to hash. |

**Returns:** A hex hash string, or `nil` when there is no bytecode.

> **CAUTION:** sUNC requires the hash to be computed on the **encrypted, compressed bytecode** — before any modification. Hashing post-processed bytecode does not conform.

```lua
local s = game.Players.LocalPlayer.PlayerScripts.Main
local before = getscripthash(s)
task.wait(5)
if getscripthash(s) ~= before then
    warn("script changed")
end
```

**See also:** `getscriptbytecode`, `getfunctionhash`

Source: https://docs.sunc.su/Scripts/getscripthash/

### `getscriptclosure` → function?

*UNC · sUNC*

Builds a fresh closure from a script's bytecode. Lets you evaluate what a ModuleScript returns without going through the real `require`.

**Aliases:** `getscriptfunction`

```lua
getscriptclosure(script: BaseScript | ModuleScript): (...any) -> (...any) | nil
```

| Parameter | Type | Description |
|---|---|---|
| `script` | `BaseScript \| ModuleScript` | The script whose bytecode is used. |

**Returns:** A new closure, or `nil` when there is no bytecode.

> **NOTE:** The generated result is **not equal** to the genuinely required value — the field types match but the identity does not. Use it for inspection, not substitution.

```lua
local module = game.ReplicatedStorage.Modules.Config
local generated = getscriptclosure(module)()

for k, v in pairs(generated) do
    print(k, v)
end
```

**See also:** `getscriptbytecode`, `getloadedmodules`, `isexecutorclosure`

Source: https://docs.sunc.su/Scripts/getscriptclosure/

### `getscriptfromthread` → BaseScript?

*sUNC*

Returns the script associated with a given thread, read from the thread itself rather than from its environment.

```lua
getscriptfromthread(thread: thread): BaseScript | ModuleScript | nil
```

| Parameter | Type | Description |
|---|---|---|
| `thread` | `thread` | The thread to resolve. |

**Returns:** The owning script, or `nil`.

> **CAUTION:** Must read the script reference **stored on the thread**, not the thread environment's `script` value — so it still works when a script nils out its own `script` global.

> **NOTE:** That reference is **weak**: it must not keep the script alive.

> **WARNING:** The name `getscriptthread` does **not** exist. This function is `getscriptfromthread`.

```lua
local co = coroutine.running()
local owner = getscriptfromthread(co)
print(owner and owner:GetFullName() or "no owning script")
```

**See also:** `getcallingscript`, `getrunningscripts`

Source: https://docs.sunc.su/Scripts/getscriptfromthread/

### `decompile` → string

*Non-standard*

Attempts to reconstruct readable Luau source from a script's bytecode. Not part of either standard, and output quality varies widely.

```lua
decompile(script: BaseScript | ModuleScript): string
```

| Parameter | Type | Description |
|---|---|---|
| `script` | `BaseScript \| ModuleScript` | The script to decompile. |

**Returns:** Reconstructed source code as a string.

> **CAUTION:** **Non-standard.** In neither UNC nor sUNC. Availability and output fidelity differ per executor; expect approximate source, not the original.

> **NOTE:** Documented for Zenith and listed in Potassium's unofficial docs. Feature-detect before calling.

```lua
if decompile then
    local src = decompile(game.Players.LocalPlayer.PlayerScripts.Main)
    writefile("main_decompiled.luau", src)
else
    warn("this executor has no decompiler")
end
```

**See also:** `getscriptbytecode`, `getscriptclosure`

Source: https://docs.sunc.su/

## Reflection

Read and write properties Roblox hides from scripts, and control the thread's security level.

### `gethiddenproperty` → (any, boolean)

*UNC · sUNC*

Reads a property that cannot be indexed normally, including non-scriptable and internal ones.

```lua
gethiddenproperty(instance: Instance, property_name: string): (any, boolean)
```

| Parameter | Type | Description |
|---|---|---|
| `instance` | `Instance` | The instance to read from. |
| `property_name` | `string` | The property name. |

**Returns:** **Two values** — the property value, and a boolean that is `true` when the property was actually hidden.

> **CAUTION:** Do not discard the second return. It is how you tell a genuinely hidden property from an ordinary one.

> **WARNING:** sUNC warns against implementing this via `setscriptable` — that approach is limited and detectable.

```lua
local value, wasHidden = gethiddenproperty(workspace.Part, "size_xml")
print(value, wasHidden)   --> 5 true

local v2, hidden2 = gethiddenproperty(workspace.Part, "Size")
print(v2, hidden2)        --> Vector3 false
```

**See also:** `sethiddenproperty`, `isscriptable`, `setscriptable`

Source: https://docs.sunc.su/Reflection/gethiddenproperty/

### `sethiddenproperty` → boolean

*UNC · sUNC*

Writes to a property that cannot be set normally.

```lua
sethiddenproperty(instance: Instance, property_name: string, property_value: any): boolean
```

| Parameter | Type | Description |
|---|---|---|
| `instance` | `Instance` | The instance to modify. |
| `property_name` | `string` | The property name. |
| `property_value` | `any` | The new value. |

**Returns:** `true` when the property was hidden, `false` when it was an ordinary property that simply got updated.

> **NOTE:** This is the correct way to reach `SimulationRadius` on a `Player` — it is a hidden property, not an executor global.

> **WARNING:** sUNC warns against `setscriptable`-based implementations for the same reason as `gethiddenproperty`.

```lua
local player = game.Players.LocalPlayer
sethiddenproperty(player, "SimulationRadius", 1000)

-- returns false for a normal property
print(sethiddenproperty(workspace.Part, "Size", Vector3.one))   --> false
```

**See also:** `gethiddenproperty`, `setscriptable`

Source: https://docs.sunc.su/Reflection/sethiddenproperty/

### `isscriptable` → boolean?

*UNC · sUNC · Spotty support*

Returns whether a property is scriptable — that is, whether it can be indexed normally.

```lua
isscriptable(object: Instance, property: string): boolean | nil
```

| Parameter | Type | Description |
|---|---|---|
| `object` | `Instance` | The instance. |
| `property` | `string` | The property name. |

**Returns:** `true` when scriptable, `false` when not, and **`nil` when the property does not exist at all**.

> **CAUTION:** Distinguish `false` from `nil` — the first means hidden, the second means the property is not real. A plain truthiness check conflates them.

```lua
print(isscriptable(workspace.Part, "Size"))         --> true
print(isscriptable(workspace.Part, "size_xml"))     --> false
print(isscriptable(workspace.Part, "NotAThing"))    --> nil
```

**See also:** `setscriptable`, `gethiddenproperty`

Source: https://docs.sunc.su/Reflection/isscriptable/

### `setscriptable` → boolean?

*UNC · sUNC · Spotty support · Security*

Makes a hidden property scriptable, or hides a scriptable one.

```lua
setscriptable(instance: Instance, property_name: string, state: boolean): boolean | nil
```

| Parameter | Type | Description |
|---|---|---|
| `instance` | `Instance` | The instance. |
| `property_name` | `string` | The property name. |
| `state` | `boolean` | `true` to expose, `false` to hide. |

**Returns:** The property's **previous** scriptable state, or `nil` when it does not exist.

> **WARNING:** **Detection risk.** Games can check whether properties are unexpectedly accessible. Making a hidden property scriptable and leaving it that way is a visible anomaly.

> **CAUTION:** **Not all hidden properties can be exposed** this way — coverage is partial.

```lua
local prev = setscriptable(workspace.Part, "size_xml", true)
print(workspace.Part.size_xml)
setscriptable(workspace.Part, "size_xml", prev)   -- restore
```

**See also:** `isscriptable`, `gethiddenproperty`, `sethiddenproperty`

Source: https://docs.sunc.su/Reflection/setscriptable/

### `getthreadidentity` → number

*UNC · sUNC*

Returns the security identity of the current thread. Identity determines which protected APIs the thread may touch.

**Aliases:** `getidentity`, `getthreadcontext`

```lua
getthreadidentity(): number
```

**Returns:** The numeric identity level.

> **NOTE:** Executors typically run at identity 7 or 8, which is what unlocks `RobloxScriptSecurity` members such as `game:HttpGetAsync` and `game:GetObjects`.

```lua
print(getthreadidentity())   --> 8 on most executors
```

**See also:** `setthreadidentity`

Source: https://docs.sunc.su/Reflection/getthreadidentity/

### `setthreadidentity` → void

*UNC · sUNC · Security*

Sets the current thread's security identity, raising or lowering what it is permitted to access.

```lua
setthreadidentity(id: number): ()
```

| Parameter | Type | Description |
|---|---|---|
| `id` | `number` | The identity level to assume. |

**Returns:** Nothing.

> **CAUTION:** Lower the identity before calling into game code that inspects it, and raise it back afterwards. Running at identity 8 where a normal script would be 2 is itself a signal.

> **TIP:** Identity 2 mimics a regular LocalScript; 7 and 8 are the elevated CoreScript-like levels.

```lua
local old = getthreadidentity()
setthreadidentity(2)          -- act like an ordinary LocalScript
local ok = pcall(function()
    return game:GetService("CoreGui").Name
end)
print(ok)                     --> false at identity 2
setthreadidentity(old)
```

**See also:** `getthreadidentity`, `gethui`

Source: https://docs.sunc.su/Reflection/setthreadidentity/

## Instances

Interact with game objects — fire their events, read protected containers, and hide your own UI.

### `cloneref` → Instance

*UNC · sUNC*

Returns a reference-distinct handle to the same underlying Instance. The clone behaves identically but fails `==` against the original, which defeats identity-based detection and weak-table tricks.

```lua
cloneref<T>(object: T & Instance): T
```

| Parameter | Type | Description |
|---|---|---|
| `object` | `Instance` | The instance to clone a reference to. |

**Returns:** A new reference to the same instance.

> **CAUTION:** `cloneref(game) == game` is **`false`** by design. Use `compareinstances` when you need to know whether two handles point at the same object.

> **TIP:** The standard use is safely touching services like `CoreGui` — sUNC states the purpose is making weak-table style attacks fail.

```lua
local realPlayers = game:GetService("Players")
local safePlayers = cloneref(realPlayers)

print(safePlayers == realPlayers)                     --> false
print(compareinstances(safePlayers, realPlayers))     --> true
print(safePlayers.LocalPlayer.Name)                   --> works normally
```

**See also:** `compareinstances`, `gethui`, `cache.replace`

Source: https://docs.sunc.su/Instances/cloneref/

### `compareinstances` → boolean

*UNC · sUNC*

Returns whether two references point at the same underlying Instance. The correct equality test once `cloneref` is in play.

```lua
compareinstances(object1: Instance, object2: Instance): boolean
```

| Parameter | Type | Description |
|---|---|---|
| `object1` | `Instance` | First reference. |
| `object2` | `Instance` | Second reference. |

**Returns:** `true` when both reference the same instance.

```lua
local a = workspace
local b = cloneref(workspace)

print(a == b)                    --> false
print(compareinstances(a, b))    --> true
```

**See also:** `cloneref`, `cache.iscached`

Source: https://docs.sunc.su/Instances/compareinstances/

### `gethui` → Instance

*UNC · sUNC*

Returns a hidden container for your GUI objects. Parenting UI here protects it from the common detection sweeps that scan CoreGui and PlayerGui.

```lua
gethui(): BasePlayerGui | Folder
```

**Returns:** A protected GUI container.

> **TIP:** Prefer this over `CoreGui` and `PlayerGui` for any UI you inject. Those two are the first places anticheats look.

```lua
local gui = Instance.new("ScreenGui")
gui.Name = ""
gui.Parent = gethui()

local label = Instance.new("TextLabel", gui)
label.Text = "hidden from detection sweeps"
```

**See also:** `cloneref`, `setthreadidentity`

Source: https://docs.sunc.su/Instances/gethui/

### `getinstances` → table

*UNC · sUNC*

Returns every Instance referenced on the client, including objects that live outside the `game` hierarchy entirely.

```lua
getinstances(): { Instance }
```

**Returns:** A list of all known instances.

> **NOTE:** sUNC requires this to reach instances **outside** `game` — meaning a registry walk, not a `GetDescendants` traversal. That is the whole point of the function.

```lua
local count = 0
for _, inst in pairs(getinstances()) do
    if inst:IsA("RemoteEvent") then
        count += 1
        print(inst:GetFullName())
    end
end
print(count .. " remotes found")
```

**See also:** `getnilinstances`, `getscripts`

Source: https://docs.sunc.su/Instances/getinstances/

### `getnilinstances` → table

*UNC · sUNC*

Like `getinstances`, but returns only instances whose parent is `nil` — objects deliberately orphaned so they cannot be found by ordinary traversal.

```lua
getnilinstances(): { Instance }
```

**Returns:** A list of parentless instances.

> **TIP:** Games hide remotes and modules here precisely because `game:GetDescendants()` cannot see them.

```lua
for _, inst in pairs(getnilinstances()) do
    print(inst.ClassName, inst.Name)
end
```

**See also:** `getinstances`

Source: https://docs.sunc.su/Instances/getnilinstances/

### `fireclickdetector` → void

*UNC · sUNC*

Dispatches a click or hover event to a ClickDetector without the player being anywhere near it.

```lua
fireclickdetector(detector: ClickDetector, distance: number?, event: string?): ()
```

| Parameter | Type | Description |
|---|---|---|
| `detector` | `ClickDetector` | The target detector. |
| `distance` | `number?` | Simulated distance. **Defaults to infinite** under sUNC; UNC documents the default as zero. |
| `event` | `string?` | Event name. Defaults to `"MouseClick"`. |

**Returns:** Nothing.

> **NOTE:** Events exercised in the specs: `MouseClick`, `RightMouseClick`, `MouseHoverEnter`, `MouseHoverLeave`. sUNC publishes no explicit whitelist, so anything beyond these four is unverified.

> **WARNING:** sUNC states this **must not be implemented in Luau** — a Luau implementation is trivially detectable.

> **CAUTION:** The two standards disagree on the `distance` default. Pass it explicitly rather than relying on either.

```lua
for _, d in pairs(workspace:GetDescendants()) do
    if d:IsA("ClickDetector") then
        fireclickdetector(d, 0, "MouseClick")
    end
end
```

**See also:** `fireproximityprompt`, `firetouchinterest`, `firesignal`

Source: https://docs.sunc.su/Instances/fireclickdetector/

### `fireproximityprompt` → void

*UNC · sUNC*

Triggers a ProximityPrompt immediately, bypassing both its hold duration and its activation distance.

```lua
fireproximityprompt(prompt: ProximityPrompt): ()
```

| Parameter | Type | Description |
|---|---|---|
| `prompt` | `ProximityPrompt` | The prompt to trigger. |

**Returns:** Nothing.

> **WARNING:** **Takes exactly one argument.** Widely circulated scripts pass a second 'amount' or 'skip hold' parameter — that is wrong and no standard documents it.

> **WARNING:** Must not be implemented in Luau.

```lua
for _, p in pairs(workspace:GetDescendants()) do
    if p:IsA("ProximityPrompt") then
        fireproximityprompt(p)   -- one argument, always
    end
end
```

**See also:** `fireclickdetector`, `firetouchinterest`

Source: https://docs.sunc.su/Instances/fireproximityprompt/

### `firetouchinterest` → void

*UNC · sUNC*

Simulates one part touching another, firing `Touched` and `TouchEnded` without moving your character.

```lua
firetouchinterest(part1: BasePart, part2: BasePart, toggle: boolean | number): ()
```

| Parameter | Type | Description |
|---|---|---|
| `part1` | `BasePart` | The first part, usually your character's. |
| `part2` | `BasePart` | The part being touched. |
| `toggle` | `boolean \| number` | Touch state — see the inverted mapping below. |

**Returns:** Nothing.

> **WARNING:** **The boolean and number forms are inverted relative to each other.** `true` **or** `0` starts the touch; `false` **or** `1` ends it. Mixing the two conventions up is a very common bug.

> **CAUTION:** Always end the touch. Leaving a touch open can wedge the game's state.

> **WARNING:** Must not be implemented in Luau.

```lua
local root = game.Players.LocalPlayer.Character.HumanoidRootPart
local pad = workspace.TouchPad

firetouchinterest(root, pad, 0)   -- start touch (same as true)
task.wait()
firetouchinterest(root, pad, 1)   -- end touch (same as false)
```

**See also:** `fireclickdetector`, `fireproximityprompt`

Source: https://docs.sunc.su/Instances/firetouchinterest/

### `getcallbackvalue` → any?

*UNC · sUNC*

Reads a callback property such as `BindableFunction.OnInvoke` or `RemoteFunction.OnClientInvoke`, which throw when indexed normally.

```lua
getcallbackvalue(object: Instance, property: string): any | nil
```

| Parameter | Type | Description |
|---|---|---|
| `object` | `Instance` | The instance holding the callback. |
| `property` | `string` | The callback property name. |

**Returns:** The assigned function, or **`nil`** when nothing is assigned — it does not error.

> **NOTE:** Callback properties are write-only from Lua. `print(bindable.OnInvoke)` throws; this is the way to read one.

```lua
local rf = game.ReplicatedStorage.MyRemoteFunction
local handler = getcallbackvalue(rf, "OnClientInvoke")

if handler then
    print("a handler is installed:", handler)
end
```

**See also:** `getconnections`, `hookfunction`

Source: https://docs.sunc.su/Instances/getcallbackvalue/

### `getcustomasset` → string

*UNC · sUNC*

Copies a file from the executor workspace into the game's content directory and returns a `rbxasset://` content id, letting you use unmoderated local assets.

```lua
getcustomasset(path: string, noCache: boolean?): string
```

| Parameter | Type | Description |
|---|---|---|
| `path` | `string` | Path to the file inside the executor workspace. |
| `noCache` | `boolean?` | When false, the file is cached so repeat calls return the same content id. |

**Returns:** A `rbxasset://` content id usable in any Image/Sound property.

> **NOTE:** UNC types `noCache` as required, yet its own example calls the function with a single argument. Treat it as optional in practice; sUNC documents only the one-parameter form.

```lua
writefile("logo.png", game:HttpGet("https://example.com/logo.png"))

local img = Instance.new("ImageLabel")
img.Image = getcustomasset("logo.png")
img.Parent = gethui()
```

**See also:** `writefile`, `isfile`, `gethui`

Source: https://docs.sunc.su/Filesystem/getcustomasset/

## Signals

Inspect, fire and replicate RBXScriptSignals — how remote spies and event hooks are built.

### `getconnections` → table

*UNC · sUNC*

Returns a list of `Connection` objects, one per function connected to a signal. Lets you inspect, disable, or manually fire each handler.

```lua
getconnections(signal: RBXScriptSignal): { Connection }
```

| Parameter | Type | Description |
|---|---|---|
| `signal` | `RBXScriptSignal` | The signal to enumerate. |

**Returns:** A list of `Connection` objects — see the members below.

**Connection fields**

| Name | Type | Description |
|---|---|---|
| `Enabled` | `boolean` | Whether the connection can currently receive events. |
| `ForeignState` | `boolean` | `true` when the handler was connected from a foreign Luau state, such as a CoreScript. |
| `LuaConnection` | `boolean` | Whether the connection was created in Luau code. |
| `Function` | `function?` | The connected function. **`nil` when `ForeignState` is `true`.** |
| `Thread` | `thread?` | The owning thread. **`nil` when `ForeignState` is `true`.** |

**Connection methods**

| Name | Type | Description |
|---|---|---|
| `Fire(...)` | `function` | Invokes this one connection immediately with the given arguments. |
| `Defer(...)` | `function` | Invokes it via `task.defer`, matching Roblox's deferred event behaviour. |
| `Disconnect()` | `function` | Permanently disconnects the handler. |
| `Disable()` | `function` | Temporarily stops the handler from firing. |
| `Enable()` | `function` | Re-enables a previously disabled handler. |

> **WARNING:** **Your game may crash if C connections are not properly supported** — sUNC's own warning. Guard on `ForeignState` before touching `Function` or `Thread`.

> **TIP:** `Disable()` is far safer than `Disconnect()` when neutralising an anticheat handler — it is reversible and leaves the connection in place.

```lua
for _, conn in pairs(getconnections(game.Players.LocalPlayer.Idled)) do
    conn:Disable()          -- stop the AFK kick, reversibly
end

for _, conn in pairs(getconnections(workspace.Part.Touched)) do
    if not conn.ForeignState then
        print(conn.Function)
    end
end
```

**See also:** `firesignal`, `replicatesignal`, `getcallbackvalue`

Source: https://docs.sunc.su/Signals/getconnections/

### `firesignal` → void

*sUNC*

Fires every Luau connection on a signal immediately, as if the event had occurred.

```lua
firesignal(signal: RBXScriptSignal, ...: any?): ()
```

| Parameter | Type | Description |
|---|---|---|
| `signal` | `RBXScriptSignal` | The signal to fire. |
| `...` | `any?` | Arguments passed to each handler. |

**Returns:** Nothing.

> **CAUTION:** **Client-side only — this does not replicate.** The server never sees it. For something the server observes, you need `replicatesignal`.

> **NOTE:** Fires immediately, bypassing `Workspace.SignalBehavior` deferred-event settings.

> **CAUTION:** sUNC-only; not part of UNC.

```lua
firesignal(workspace.Part.Touched, game.Players.LocalPlayer.Character.HumanoidRootPart)
```

**See also:** `getconnections`, `replicatesignal`

Source: https://docs.sunc.su/Signals/firesignal/

### `replicatesignal` → void

*sUNC*

Fires a signal in a way the **server actually receives**. This exists precisely because `firesignal` and `getconnections` are client-local.

```lua
replicatesignal(signal: RBXScriptSignal, ...: any?): ()
```

| Parameter | Type | Description |
|---|---|---|
| `signal` | `RBXScriptSignal` | The signal to replicate. |
| `...` | `any?` | Arguments — the count must match the signal exactly. |

**Returns:** Nothing.

> **WARNING:** **Argument count must match the signal's expected arity exactly, or it throws.** Too few and too many both error.

> **NOTE:** Only certain signals are replicable. sUNC maintains the list off-site rather than in the docs.

> **CAUTION:** sUNC-only; not part of UNC.

```lua
local frame = game.Players.LocalPlayer.PlayerGui.ScreenGui.Frame

-- MouseWheelForward expects exactly two arguments:
-- replicatesignal(frame.MouseWheelForward)            --> errors
-- replicatesignal(frame.MouseWheelForward, 121)       --> errors
replicatesignal(frame.MouseWheelForward, 121, 214)  --> ok
```

**See also:** `firesignal`, `getconnections`

Source: https://docs.sunc.su/Signals/replicatesignal/

### `getconnection` → table

*Non-standard*

Returns a single `Connection` by index rather than the whole list. A Potassium convenience variant of `getconnections`.

```lua
getconnection(signal: RBXScriptSignal, index: number): Connection
```

| Parameter | Type | Description |
|---|---|---|
| `signal` | `RBXScriptSignal` | The signal. |
| `index` | `number` | Which connection to return. |

**Returns:** A single `Connection` object.

> **CAUTION:** **Non-standard** — verified only in Potassium's documentation. Use `getconnections(signal)[i]` for portable code.

```lua
if getconnection then
    local first = getconnection(workspace.Part.Touched, 1)
    first:Disable()
else
    getconnections(workspace.Part.Touched)[1]:Disable()
end
```

**See also:** `getconnections`

Source: https://potassium.gitbook.io/api

## Instance Cache

Manipulate the internal Instance cache that maps engine objects to Lua references.

### `cache.invalidate` → void

*UNC*

Removes an object from the Instance cache. Afterwards, re-fetching the same engine object produces a **different** Lua reference that no longer equals the old one.

```lua
cache.invalidate(object: Instance): ()
```

| Parameter | Type | Description |
|---|---|---|
| `object` | `Instance` | The instance to evict from the cache. |

**Returns:** Nothing.

> **CAUTION:** **Removed by sUNC.** The entire `cache` library was dropped from the modern standard — treat it as UNC-era and feature-detect.

```lua
local lighting = game:GetService("Lighting")
cache.invalidate(lighting)
print(lighting == game:GetService("Lighting"))   --> false
```

**See also:** `cache.iscached`, `cache.replace`, `cloneref`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/cache.md

### `cache.iscached` → boolean

*UNC*

Returns whether an instance is currently present in the Instance cache.

```lua
cache.iscached(object: Instance): boolean
```

| Parameter | Type | Description |
|---|---|---|
| `object` | `Instance` | The instance to check. |

**Returns:** `true` when cached.

> **CAUTION:** Removed by sUNC along with the rest of the `cache` library.

```lua
local l = game:GetService("Lighting")
print(cache.iscached(l))   --> true
cache.invalidate(l)
print(cache.iscached(l))   --> false
```

**See also:** `cache.invalidate`, `compareinstances`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/cache.md

### `cache.replace` → void

*UNC*

Substitutes one instance for another in the cache, so subsequent uses of the old reference resolve to the replacement.

```lua
cache.replace(object: Instance, newObject: Instance): ()
```

| Parameter | Type | Description |
|---|---|---|
| `object` | `Instance` | The cached instance to replace. |
| `newObject` | `Instance` | The instance to put in its place. |

**Returns:** Nothing.

> **CAUTION:** Removed by sUNC along with the rest of the `cache` library.

```lua
cache.replace(game:GetService("Lighting"), game:GetService("Players"))
print(game:GetService("Lighting"))   --> Players
```

**See also:** `cache.invalidate`, `cloneref`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/cache.md

## Drawing & Render

Draw shapes and text directly over the game window — the foundation of every ESP and overlay.

### `Drawing.new` → Drawing

*UNC · sUNC*

Creates a drawing object of the given type. The object renders above the game window and is not an Instance, so it never appears in the DataModel.

```lua
Drawing.new(type: string): Drawing
```

| Parameter | Type | Description |
|---|---|---|
| `type` | `string` | One of `Line`, `Text`, `Image`, `Circle`, `Square`, `Quad`, `Triangle`. |

**Returns:** A new drawing object. See the class reference entries below for per-type properties.

> **CAUTION:** **`Visible` defaults to `false`** on many executors. A newly created drawing that never appears is almost always this.

> **NOTE:** Older executors ship only five classes (Line, Text, Circle, Square, Triangle) and use `:Remove()` instead of `:Destroy()`. `Image` and `Quad` are the modern additions.

```lua
local box = Drawing.new("Square")
box.Size = Vector2.new(80, 120)
box.Position = Vector2.new(400, 300)
box.Color = Color3.fromRGB(0, 255, 120)
box.Thickness = 2
box.Filled = false
box.Visible = true      -- required: defaults to false

-- always clean up
game:GetService("RunService").RenderStepped:Wait()
box:Destroy()
```

**See also:** `BaseDrawing`, `cleardrawcache`, `isrenderobj`, `Drawing.Fonts`

Source: https://docs.sunc.su/Drawing/

### `Drawing.Fonts` → table

*UNC · Read-only*

A read-only table mapping font names to the numeric ids used by the `Text` class's `Font` property.

```lua
Drawing.Fonts: { UI: 0, System: 1, Plex: 2, Monospace: 3 }
```

**Returns:** A name-to-integer table. The values are plain numbers and can be used in arithmetic.

**Members**

| Name | Type | Description |
|---|---|---|
| `UI` | `0` | The executor's UI font. |
| `System` | `1` | The system font. |
| `Plex` | `2` | IBM Plex. |
| `Monospace` | `3` | A fixed-width font. |

> **CAUTION:** **The typeface each id renders varies by executor.** The integer mapping is standard; the visual result is not.

> **NOTE:** sUNC documents the `Font` property but publishes no enum values — this table comes from UNC and is corroborated by Potassium.

```lua
local label = Drawing.new("Text")
label.Text = "player"
label.Font = Drawing.Fonts.Monospace
label.Size = 18
label.Position = Vector2.new(100, 100)
label.Visible = true
```

**See also:** `Drawing.new`, `Text`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/Drawing.md

### `BaseDrawing`

*Class · UNC · sUNC*

The base class every drawing object inherits from. It cannot be instantiated directly — these members exist on all seven types.

**Inherited members**

| Name | Type | Description |
|---|---|---|
| `Visible` | `boolean` | Whether the drawing renders. **Defaults to `false`** on many executors — set it explicitly. |
| `ZIndex` | `number` | Render order relative to other drawings. Higher draws on top. |
| `Transparency` | `number` | See the conflict note below — the two standards define this in opposite directions. |
| `Color` | `Color3` | The colour of the drawing. |
| `__OBJECT_EXISTS` | `boolean` | Read-only. `true` while alive; flips to `false` after destruction or `cleardrawcache`. **sUNC only.** |
| `Destroy()` | `function` | Destroys the drawing and releases it. Older executors expose `Remove()` instead. |

> **WARNING:** **The two standards contradict each other on `Transparency`.** UNC states `1` is opaque and `0` is transparent. sUNC states the opposite — `0` opaque, `1` transparent — and calls the inverted implementation a classic test failure. Neither is universally right; probe at runtime or set it to the extreme you want and check visually.

> **CAUTION:** Drawings are **not** garbage collected with your script. Destroy every one you create or they persist until the client closes.

```lua
local d = Drawing.new("Circle")
d.Visible = true
d.ZIndex = 10
d.Color = Color3.new(1, 0, 0)

-- Transparency direction differs by standard; test rather than assume
d.Transparency = 1

print(d.__OBJECT_EXISTS)   --> true (sUNC executors)
d:Destroy()
print(d.__OBJECT_EXISTS)   --> false
```

**See also:** `Drawing.new`, `cleardrawcache`, `isrenderobj`

Source: https://docs.sunc.su/Drawing/

### `Line`

*Class · UNC · sUNC*

Draws a straight line between two screen points.

**Properties**

| Name | Type | Description |
|---|---|---|
| `From` | `Vector2` | Start point, in screen coordinates. |
| `To` | `Vector2` | End point. |
| `Thickness` | `number` | Line width in pixels. |

```lua
local tracer = Drawing.new("Line")
tracer.From = Vector2.new(960, 1080)
tracer.To = Vector2.new(400, 500)
tracer.Thickness = 1
tracer.Color = Color3.fromRGB(255, 255, 255)
tracer.Visible = true
```

**See also:** `BaseDrawing`, `Quad`, `Triangle`

Source: https://docs.sunc.su/Drawing/

### `Text`

*Class · UNC · sUNC*

Renders a string of text at a screen position.

**Properties**

| Name | Type | Description |
|---|---|---|
| `Text` | `string` | The string to render. |
| `TextBounds` | `Vector2` | **Read-only.** The measured size of the rendered text. Cannot be assigned. |
| `Font` | `number` | A `Drawing.Fonts` value. |
| `Size` | `number` | Font size. |
| `Position` | `Vector2` | Screen position. |
| `Center` | `boolean` | When `true`, centres horizontally on `Position`. |
| `Outline` | `boolean` | Whether to draw an outline. |
| `OutlineColor` | `Color3` | The outline colour. |

> **CAUTION:** `TextBounds` is read-only — assigning to it fails. Read it after setting `Text` and `Size` if you need to lay something out around the label.

```lua
local name = Drawing.new("Text")
name.Text = "Enemy"
name.Size = 16
name.Center = true
name.Outline = true
name.OutlineColor = Color3.new(0, 0, 0)
name.Position = Vector2.new(500, 300)
name.Visible = true

print(name.TextBounds)   -- read-only, measured after Text is set
```

**See also:** `Drawing.Fonts`, `BaseDrawing`

Source: https://docs.sunc.su/Drawing/

### `Image`

*Class · UNC · sUNC*

Renders a raw image at a screen position.

**Properties**

| Name | Type | Description |
|---|---|---|
| `Data` | `string` | **Raw image bytes** — not a URL and not an asset id. |
| `Size` | `Vector2` | Rendered size. |
| `Position` | `Vector2` | Top-left screen position. |
| `Rounding` | `number` | Corner rounding radius. |

> **WARNING:** `Data` must be the actual file bytes. Passing `rbxassetid://...` or an https URL renders nothing — read the file with `readfile` or fetch it first.

```lua
local img = Drawing.new("Image")
img.Data = readfile("icon.png")      -- raw bytes, not a path or id
img.Size = Vector2.new(64, 64)
img.Position = Vector2.new(20, 20)
img.Rounding = 8
img.Visible = true
```

**See also:** `readfile`, `getcustomasset`, `BaseDrawing`

Source: https://docs.sunc.su/Drawing/

### `Circle`

*Class · UNC · sUNC*

Draws a polygon approximating a circle, centred on `Position`.

**Properties**

| Name | Type | Description |
|---|---|---|
| `NumSides` | `number` | Polygon side count. Higher is rounder. |
| `Radius` | `number` | Circle radius. |
| `Position` | `Vector2` | Centre point. |
| `Thickness` | `number` | Outline width, used only when `Filled` is `false`. |
| `Filled` | `boolean` | Whether the interior is filled. |

> **NOTE:** **This is not a true circle.** It is an n-gon — raise `NumSides` for a smoother result. Low values render visibly polygonal.

```lua
local fov = Drawing.new("Circle")
fov.Radius = 120
fov.NumSides = 64          -- low values look like polygons
fov.Position = Vector2.new(960, 540)
fov.Thickness = 2
fov.Filled = false
fov.Color = Color3.fromRGB(120, 170, 255)
fov.Visible = true
```

**See also:** `BaseDrawing`, `Square`

Source: https://docs.sunc.su/Drawing/

### `Square`

*Class · UNC · sUNC*

Draws a rectangle starting at `Position` and extending by `Size`.

**Properties**

| Name | Type | Description |
|---|---|---|
| `Size` | `Vector2` | Width and height. |
| `Position` | `Vector2` | **Top-left corner**, not the centre. |
| `Thickness` | `number` | Outline width when not filled. |
| `Filled` | `boolean` | Whether the interior is filled. |

> **CAUTION:** `Position` is the **top-left corner**. To centre a box on a point, subtract half of `Size` yourself.

```lua
local box = Drawing.new("Square")
local size = Vector2.new(60, 100)
local centre = Vector2.new(960, 540)

box.Size = size
box.Position = centre - size / 2   -- Position is top-left
box.Filled = false
box.Thickness = 2
box.Visible = true
```

**See also:** `BaseDrawing`, `Quad`

Source: https://docs.sunc.su/Drawing/

### `Quad`

*Class · UNC · sUNC*

Draws a four-sided figure connecting four arbitrary points.

**Properties**

| Name | Type | Description |
|---|---|---|
| `PointA` | `Vector2` | First corner. |
| `PointB` | `Vector2` | Second corner. |
| `PointC` | `Vector2` | Third corner. |
| `PointD` | `Vector2` | Fourth corner. |
| `Thickness` | `number` | Outline width when not filled. |
| `Filled` | `boolean` | Whether the interior is filled. |

```lua
local q = Drawing.new("Quad")
q.PointA = Vector2.new(100, 100)
q.PointB = Vector2.new(200, 120)
q.PointC = Vector2.new(190, 220)
q.PointD = Vector2.new(90, 200)
q.Thickness = 2
q.Filled = false
q.Visible = true
```

**See also:** `Triangle`, `Square`, `BaseDrawing`

Source: https://docs.sunc.su/Drawing/

### `Triangle`

*Class · UNC · sUNC*

Draws a triangle connecting three points.

**Properties**

| Name | Type | Description |
|---|---|---|
| `PointA` | `Vector2` | First vertex. |
| `PointB` | `Vector2` | Second vertex. |
| `PointC` | `Vector2` | Third vertex. |
| `Thickness` | `number` | Outline width when not filled. |
| `Filled` | `boolean` | Whether the interior is filled. |

```lua
local tri = Drawing.new("Triangle")
tri.PointA = Vector2.new(960, 500)
tri.PointB = Vector2.new(940, 540)
tri.PointC = Vector2.new(980, 540)
tri.Filled = true
tri.Color = Color3.fromRGB(255, 80, 80)
tri.Visible = true
```

**See also:** `Quad`, `Line`, `BaseDrawing`

Source: https://docs.sunc.su/Drawing/

### `cleardrawcache` → void

*UNC · sUNC · Global*

Destroys every drawing object at once and invalidates all references to them.

```lua
cleardrawcache(): ()
```

**Returns:** Nothing.

> **CAUTION:** **Every existing reference becomes invalid**, including drawings created by other scripts. Under sUNC this must flip each object's `__OBJECT_EXISTS` from `true` to `false`.

> **TIP:** Call it on script unload as a catch-all, but prefer destroying your own objects individually while running.

```lua
-- nuke every drawing on the screen, including other scripts'
cleardrawcache()
```

**See also:** `Drawing.new`, `isrenderobj`, `BaseDrawing`

Source: https://docs.sunc.su/Drawing/cleardrawcache/

### `getrenderproperty` → any

*UNC · sUNC · Global*

Reads a property from a drawing object. Functionally identical to indexing it directly.

```lua
getrenderproperty(drawing: Drawing, property: string): any
```

| Parameter | Type | Description |
|---|---|---|
| `drawing` | `Drawing` | The drawing object. |
| `property` | `string` | The property name. |

**Returns:** The property's current value.

```lua
local c = Drawing.new("Circle")
c.Radius = 50
print(getrenderproperty(c, "Radius"))   --> 50  (same as c.Radius)
```

**See also:** `setrenderproperty`, `isrenderobj`

Source: https://docs.sunc.su/Drawing/getrenderproperty/

### `setrenderproperty` → void

*UNC · sUNC · Global*

Writes a property on a drawing object. Functionally identical to assigning it directly.

```lua
setrenderproperty(drawing: Drawing, property: string, value: any): ()
```

| Parameter | Type | Description |
|---|---|---|
| `drawing` | `Drawing` | The drawing object. |
| `property` | `string` | The property name. |
| `value` | `any` | The new value. |

**Returns:** Nothing.

```lua
local sq = Drawing.new("Square")
setrenderproperty(sq, "Size", Vector2.new(40, 40))
setrenderproperty(sq, "Visible", true)
```

**See also:** `getrenderproperty`, `isrenderobj`

Source: https://docs.sunc.su/Drawing/setrenderproperty/

### `isrenderobj` → boolean

*UNC · sUNC · Global*

Returns whether the given value is a valid drawing object.

```lua
isrenderobj(object: any): boolean
```

| Parameter | Type | Description |
|---|---|---|
| `object` | `any` | The value to test. |

**Returns:** `true` when it is a Drawing.

```lua
local d = Drawing.new("Line")
print(isrenderobj(d))          --> true
print(isrenderobj(workspace))  --> false
```

**See also:** `Drawing.new`, `getrenderproperty`

Source: https://docs.sunc.su/Drawing/isrenderobj/

### `Drawing.clear` → void

*Non-standard*

Clears all drawings. A WeAreDevs/JJSploit and Krnl-era name that is **not** the same function as `cleardrawcache`.

```lua
Drawing.clear(): ()
```

**Returns:** Nothing.

> **CAUTION:** **Non-standard.** Neither UNC nor sUNC documents it. Portable code should call `cleardrawcache()` and fall back to this only if the former is missing.

```lua
if cleardrawcache then
    cleardrawcache()
elseif Drawing and Drawing.clear then
    Drawing.clear()
end
```

**See also:** `cleardrawcache`

Source: https://wearedevs.net/d/Exploit%20API

## Encoding & Compression

Base64 and LZ4 as bare globals — the only encoding surface sUNC kept.

### `base64encode` → string

*UNC · sUNC*

Encodes a string of bytes into Base64. This has more standard aliases than any other function in either spec.

**Aliases:** `crypt.base64encode`, `crypt.base64.encode`, `crypt.base64_encode`, `base64.encode`, `base64_encode`

```lua
base64encode(data: string): string
```

| Parameter | Type | Description |
|---|---|---|
| `data` | `string` | Raw bytes to encode. |

**Returns:** The Base64 representation.

> **NOTE:** sUNC de-namespaced this to a bare global. Under sUNC the `crypt.*` forms are legacy, and merely having a `crypt` table now produces a warning.

> **CAUTION:** Must handle embedded NUL and control bytes correctly — sUNC tests this explicitly with `"DummyString\0\2"`.

```lua
print(base64encode("test"))                 --> dGVzdA==
print(base64encode("DummyString\0\2"))     --> RHVtbXlTdHJpbmcAAg==
```

**See also:** `base64decode`, `lz4compress`

Source: https://docs.sunc.su/Encoding/base64encode/

### `base64decode` → string

*UNC · sUNC*

Decodes a Base64 string back into raw bytes.

**Aliases:** `crypt.base64decode`, `crypt.base64.decode`, `crypt.base64_decode`, `base64.decode`, `base64_decode`

```lua
base64decode(data: string): string
```

| Parameter | Type | Description |
|---|---|---|
| `data` | `string` | Base64 text to decode. |

**Returns:** The decoded byte string.

```lua
print(base64decode("dGVzdA=="))   --> test
```

**See also:** `base64encode`

Source: https://docs.sunc.su/Encoding/base64decode/

### `lz4compress` → string

*UNC · sUNC*

Compresses a string using LZ4.

```lua
lz4compress(data: string): string
```

| Parameter | Type | Description |
|---|---|---|
| `data` | `string` | The data to compress. |

**Returns:** The compressed bytes.

> **TIP:** Record `#data` before compressing — UNC-style executors require the original length to decompress.

```lua
local original = string.rep("hello world ", 100)
local packed = lz4compress(original)
print(#original, "->", #packed)
```

**See also:** `lz4decompress`

Source: https://docs.sunc.su/Encoding/lz4compress/

### `lz4decompress` → string

*UNC · sUNC · Spotty support*

Decompresses LZ4 data. **The signature differs between the two standards** — this is a real portability trap.

```lua
lz4decompress(data: string, size: number?): string
```

| Parameter | Type | Description |
|---|---|---|
| `data` | `string` | The compressed data. |
| `size` | `number?` | Decompressed length. **Required under UNC, absent under sUNC.** |

**Returns:** The original uncompressed string.

> **WARNING:** **UNC:** `lz4decompress(data, size)` — the size argument is mandatory, because the LZ4 format does not store the original length. **sUNC:** `lz4decompress(data)` — one parameter only. Write for the executor you target, or pass the size and let sUNC implementations ignore it.

```lua
local original = "hello world"
local packed = lz4compress(original)

-- UNC-style executors need the original size:
print(lz4decompress(packed, #original))   --> hello world

-- sUNC-style executors take one argument:
-- print(lz4decompress(packed))           --> hello world
```

**See also:** `lz4compress`

Source: https://docs.sunc.su/Encoding/lz4decompress/

## Crypt Library

AES and hashing from the UNC era. sUNC deliberately removed all of this — read the notice below before relying on it.

### `crypt.hash` → string

*UNC · Deprecated*

Hashes data with the named algorithm and returns hex.

```lua
crypt.hash(data: string, algorithm: string): string
```

| Parameter | Type | Description |
|---|---|---|
| `data` | `string` | The data to hash. |
| `algorithm` | `string` | Algorithm name — see the lists below, which differ by executor. |

**Returns:** A hex digest. UNC's example shows uppercase; no source states the rule, so normalise the case yourself before comparing.

**Algorithm support differs by source**

| Name | Type | Description |
|---|---|---|
| `UNC` | `8` | `sha1`, `sha256`, `sha384`, `sha512`, `md5`, `sha3-224`, `sha3-256`, `sha3-512` — **no `sha3-384`, no `sha224`**. The spec says "some algorithms include", so the list is not exhaustive. |
| `Synapse X` | `10` | `md5`, `sha1`, `sha224`, `sha256`, `sha384`, `sha512`, `sha3-256`, `sha3-384`, `sha3-512` — **has `sha3-384` and `sha224`, but no `sha3-224`**. Accepts `_` in place of `-`. |
| `Script-Ware` | `14` | Adds `md2`, `haval`, `ripemd128`, `ripemd160`, `ripemd256`, `ripemd320`. Defaults to SHA256 when omitted. |
| `Safe intersection` | `5` | `sha1`, `sha256`, `sha384`, `sha512`, `md5` — the only names every source that accepts an algorithm string supports. |

> **WARNING:** **sUNC removed the entire `crypt` library.** Its stated reason: cryptography functions in an executor environment are unsafe, because other scripts can redefine them to hijack sensitive data. sUNC now **warns when a `crypt` table exists at all**.

> **CAUTION:** The SHA-3 short digests are genuinely contested — UNC has `sha3-224` but not `sha3-384`; Synapse has the exact inverse. Stick to the five-name intersection.

> **NOTE:** Argument order is reversed in the Synapse namespace: `crypt.hash(data, algorithm)` versus `syn.crypt.custom.hash(algorithm, data)`.

```lua
print(crypt.hash("Hello, World!", "md5"))
--> 65A8E27D8879283831B664BD8B7F0AD4

-- only these five are safe across every implementation
for _, algo in ipairs({"md5", "sha1", "sha256", "sha384", "sha512"}) do
    print(algo, crypt.hash("data", algo))
end
```

**See also:** `crypt.encrypt`, `getfunctionhash`, `base64encode`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/crypt.md

### `crypt.encrypt` → (string, string)

*UNC · Spotty support · Deprecated*

Encrypts a string with AES and returns the Base64 ciphertext plus the IV.

```lua
crypt.encrypt(data: string, key: string, iv: string?, mode: string?): (string, string)
```

| Parameter | Type | Description |
|---|---|---|
| `data` | `string` | Plaintext. |
| `key` | `string` | A Base64 256-bit key, e.g. from `crypt.generatekey()`. |
| `iv` | `string?` | Base64 initialization vector. A random one is generated and returned when omitted. |
| `mode` | `string?` | Cipher mode — `CBC` (default), `ECB`, `CTR`, `CFB`, `OFB`, `GCM`. |

**Returns:** **Two values** — the Base64 ciphertext and the IV.

> **WARNING:** **UNC and Script-Ware define this incompatibly**, despite UNC citing Script-Ware as its basis. UNC: `(data, key, iv?, mode?)` returning two values, AES-CBC default. Script-Ware: `(data, key, nonce?)` returning **one** value, AES-CTR, with mode selection moved into `crypt.custom_encrypt`.

> **CAUTION:** UNC flags this Compatibility/RFC and states plainly that too few executors support it to write a reliable example. Verify behaviour on your target before depending on it.

> **NOTE:** Synapse uses a different string format entirely — lowercase fused cipher-mode names like `aes-gcm` and `bf-ofb`, rather than a bare uppercase mode.

```lua
local key = crypt.generatekey()
local ciphertext, iv = crypt.encrypt("secret message", key)

print(ciphertext)
print(crypt.decrypt(ciphertext, key, iv, "CBC"))   --> secret message
```

**See also:** `crypt.decrypt`, `crypt.generatekey`, `crypt.hash`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/crypt.md

### `crypt.decrypt` → string

*UNC · Spotty support · Deprecated*

Decrypts Base64 ciphertext produced by `crypt.encrypt`.

```lua
crypt.decrypt(data: string, key: string, iv: string, mode: string): string
```

| Parameter | Type | Description |
|---|---|---|
| `data` | `string` | Base64 ciphertext. |
| `key` | `string` | The same Base64 key used to encrypt. |
| `iv` | `string` | The IV. **Not optional here**, unlike in `encrypt`. |
| `mode` | `string` | The cipher mode. **Not optional here.** |

**Returns:** The decrypted plaintext.

> **CAUTION:** Note the asymmetry: `iv` and `mode` are optional when encrypting but required when decrypting. This is how the spec is written.

```lua
local key = crypt.generatekey()
local ct, iv = crypt.encrypt("hello", key)
print(crypt.decrypt(ct, key, iv, "CBC"))   --> hello
```

**See also:** `crypt.encrypt`, `crypt.generatekey`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/crypt.md

### `crypt.generatekey` → string

*UNC · Deprecated*

Generates a Base64-encoded 256-bit key suitable for `crypt.encrypt` and `crypt.decrypt`.

```lua
crypt.generatekey(): string
```

**Returns:** A Base64 string that decodes to 32 bytes.

```lua
local key = crypt.generatekey()
print(#base64decode(key))   --> 32
```

**See also:** `crypt.generatebytes`, `crypt.encrypt`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/crypt.md

### `crypt.generatebytes` → string

*UNC · Deprecated*

Generates a random byte sequence of the requested size, returned Base64-encoded.

```lua
crypt.generatebytes(size: number): string
```

| Parameter | Type | Description |
|---|---|---|
| `size` | `number` | Number of random bytes to produce. |

**Returns:** A Base64 string — **not** raw bytes.

> **WARNING:** **`#crypt.generatebytes(16)` is not 16.** The result is Base64, so it is longer. Decode it to get the actual byte count: `#base64decode(crypt.generatebytes(16)) == 16`.

> **NOTE:** `size` is required under UNC but optional on Script-Ware, where it defaults to 16.

```lua
local b = crypt.generatebytes(16)
print(#b)                    --> longer than 16 (Base64)
print(#base64decode(b))      --> 16
```

**See also:** `crypt.generatekey`, `base64decode`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/crypt.md

## Filesystem

Read and write inside the executor's sandboxed workspace folder.

### `readfile` → string

*UNC · sUNC*

Returns the contents of a file as a string.

```lua
readfile(path: string): string
```

| Parameter | Type | Description |
|---|---|---|
| `path` | `string` | Path relative to the executor workspace. |

**Returns:** The file contents.

> **CAUTION:** Check with `isfile` first — reading a missing file throws on most executors.

```lua
if isfile("config.json") then
    local cfg = game:GetService("HttpService"):JSONDecode(readfile("config.json"))
    print(cfg.walkSpeed)
end
```

**See also:** `writefile`, `isfile`, `appendfile`

Source: https://docs.sunc.su/Filesystem/readfile/

### `writefile` → void

*UNC · sUNC*

Writes a string to a file, creating or overwriting it.

```lua
writefile(path: string, data: string): ()
```

| Parameter | Type | Description |
|---|---|---|
| `path` | `string` | Destination path inside the workspace. |
| `data` | `string` | Contents to write. |

**Returns:** Nothing.

> **WARNING:** **Escaping the executor's workspace folder is prohibited.** Paths containing `..` are rejected.

> **CAUTION:** Overwrites without warning. Use `appendfile` to add to an existing file.

```lua
local http = game:GetService("HttpService")
writefile("config.json", http:JSONEncode({ walkSpeed = 100, jump = 50 }))
print(isfile("config.json"))   --> true
```

**See also:** `readfile`, `appendfile`, `delfile`, `makefolder`

Source: https://docs.sunc.su/Filesystem/writefile/

### `appendfile` → void

*UNC · sUNC*

Appends a string to the end of a file, creating the file when it does not exist.

```lua
appendfile(path: string, contents: string): ()
```

| Parameter | Type | Description |
|---|---|---|
| `path` | `string` | The file path. |
| `contents` | `string` | Text to append. |

**Returns:** Nothing.

```lua
appendfile("log.txt", os.date("%X") .. " script started\n")
```

**See also:** `writefile`, `readfile`

Source: https://docs.sunc.su/Filesystem/appendfile/

### `isfile` → boolean

*UNC · sUNC*

Returns whether the path points to a file.

```lua
isfile(path: string): boolean
```

| Parameter | Type | Description |
|---|---|---|
| `path` | `string` | The path to test. |

**Returns:** `true` when a file exists there.

```lua
print(isfile("config.json"))   --> true or false
```

**See also:** `isfolder`, `readfile`, `delfile`

Source: https://docs.sunc.su/Filesystem/isfile/

### `isfolder` → boolean

*UNC · sUNC*

Returns whether the path points to a folder.

```lua
isfolder(path: string): boolean
```

| Parameter | Type | Description |
|---|---|---|
| `path` | `string` | The path to test. |

**Returns:** `true` when a folder exists there.

> **NOTE:** sUNC requires this to return **`false`** — not error — when given a path that is a file.

```lua
if not isfolder("myscript") then
    makefolder("myscript")
end
```

**See also:** `makefolder`, `isfile`, `listfiles`

Source: https://docs.sunc.su/Filesystem/isfolder/

### `makefolder` → void

*UNC · sUNC*

Creates a folder, doing nothing when it already exists.

```lua
makefolder(path: string): ()
```

| Parameter | Type | Description |
|---|---|---|
| `path` | `string` | The folder path. |

**Returns:** Nothing.

```lua
makefolder("myscript")
makefolder("myscript/logs")
writefile("myscript/logs/session.txt", "started")
```

**See also:** `isfolder`, `delfolder`, `listfiles`

Source: https://docs.sunc.su/Filesystem/makefolder/

### `delfile` → void

*UNC · sUNC*

Deletes a file.

```lua
delfile(path: string): ()
```

| Parameter | Type | Description |
|---|---|---|
| `path` | `string` | The file to delete. |

**Returns:** Nothing.

```lua
if isfile("temp.txt") then
    delfile("temp.txt")
end
```

**See also:** `delfolder`, `isfile`

Source: https://docs.sunc.su/Filesystem/delfile/

### `delfolder` → void

*UNC · sUNC*

Deletes a folder and its contents.

```lua
delfolder(path: string): ()
```

| Parameter | Type | Description |
|---|---|---|
| `path` | `string` | The folder to delete. |

**Returns:** Nothing.

> **CAUTION:** Recursive. Everything inside goes with it.

```lua
if isfolder("myscript/logs") then
    delfolder("myscript/logs")
end
```

**See also:** `makefolder`, `delfile`

Source: https://docs.sunc.su/Filesystem/delfolder/

### `listfiles` → table

*UNC · sUNC*

Lists the files and folders inside a folder.

```lua
listfiles(path: string): { string }
```

| Parameter | Type | Description |
|---|---|---|
| `path` | `string` | Folder to list. `"."` is the workspace root. |

**Returns:** A list of **whole paths**, not bare names — so entries can be passed straight back into `isfolder` and `listfiles`.

> **TIP:** Because entries are full paths, recursion is a two-liner. Paths are relative to the executor workspace.

```lua
local function walk(dir)
    for _, path in pairs(listfiles(dir)) do
        if isfolder(path) then
            walk(path)
        else
            print(path)
        end
    end
end

walk(".")
```

**See also:** `isfolder`, `isfile`, `makefolder`

Source: https://docs.sunc.su/Filesystem/listfiles/

### `loadfile` → function?

*UNC · sUNC*

Compiles a file into a callable chunk without running it.

```lua
loadfile<A...>(path: string, chunkname: string?): (((A...) -> any) | nil, string?)
```

| Parameter | Type | Description |
|---|---|---|
| `path` | `string` | The file to compile. |
| `chunkname` | `string?` | Name used in errors. Defaults to a random string. |

**Returns:** The chunk, or `nil` plus an error message.

> **WARNING:** **sUNC requires this to throw a real Luau error on a syntax error** — the opposite of `loadstring`, which must return `nil` plus a message instead. Do not assume they behave alike.

> **NOTE:** Arguments passed to the returned chunk arrive as its vararg (`...`).

```lua
local fn, err = loadfile("module.luau")
if fn then
    local result = fn("argument")
    print(result)
else
    warn(err)
end
```

**See also:** `dofile`, `loadstring`, `readfile`

Source: https://docs.sunc.su/Filesystem/loadfile/

### `dofile` → void

*UNC*

Loads a file and executes it on a new thread.

```lua
dofile(path: string): ()
```

| Parameter | Type | Description |
|---|---|---|
| `path` | `string` | The file to run. |

**Returns:** Nothing — it does not return the chunk's results.

> **CAUTION:** **Dropped by sUNC.** Use `loadfile(path)()` instead for portable code.

> **NOTE:** Some executors pass the file name into the chunk's top-level vararg.

```lua
-- portable equivalent, works everywhere
local fn = loadfile("script.luau")
if fn then task.spawn(fn) end
```

**See also:** `loadfile`, `loadstring`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/filesystem.md

## Input Simulation

Dispatch real mouse and keyboard input on the user's behalf. Removed from sUNC — UNC-era only.

### `isrbxactive` → boolean

*UNC*

Returns whether the Roblox window currently has focus.

**Aliases:** `isgameactive`

```lua
isrbxactive(): boolean
```

**Returns:** `true` when the game window is focused.

> **WARNING:** **This must be `true` for any other input function to do anything.** Every input example in the spec gates on it. Silent no-ops here are almost always an unfocused window.

> **CAUTION:** The whole input category was removed from sUNC.

```lua
if isrbxactive() then
    mouse1click()
else
    warn("Roblox window is not focused — input will be ignored")
end
```

**See also:** `mouse1click`, `keypress`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/input.md

### `mouse1click` → void

*UNC*

Dispatches a full left mouse button click — press and release.

```lua
mouse1click(): ()
```

**Returns:** Nothing.

```lua
if isrbxactive() then mouse1click() end
```

**See also:** `mouse1press`, `mouse1release`, `isrbxactive`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/input.md

### `mouse1press` → void

*UNC*

Presses and holds the left mouse button.

```lua
mouse1press(): ()
```

**Returns:** Nothing.

> **CAUTION:** Always pair with `mouse1release`. A stuck button persists after your script stops.

```lua
mouse1press()
task.wait(0.5)
mouse1release()
```

**See also:** `mouse1release`, `mouse1click`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/input.md

### `mouse1release` → void

*UNC*

Releases the left mouse button.

```lua
mouse1release(): ()
```

**Returns:** Nothing.

```lua
mouse1press()
task.wait(0.2)
mouse1release()
```

**See also:** `mouse1press`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/input.md

### `mouse2click` → void

*UNC*

Dispatches a full right mouse button click.

```lua
mouse2click(): ()
```

**Returns:** Nothing.

```lua
if isrbxactive() then mouse2click() end
```

**See also:** `mouse2press`, `mouse2release`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/input.md

### `mouse2press` → void

*UNC*

Presses and holds the right mouse button.

```lua
mouse2press(): ()
```

**Returns:** Nothing.

```lua
mouse2press()
task.wait(0.3)
mouse2release()
```

**See also:** `mouse2release`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/input.md

### `mouse2release` → void

*UNC*

Releases the right mouse button.

```lua
mouse2release(): ()
```

**Returns:** Nothing.

```lua
mouse2press()
task.wait(0.3)
mouse2release()
```

**See also:** `mouse2press`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/input.md

### `mousemoveabs` → void

*UNC*

Moves the cursor to an absolute screen position.

```lua
mousemoveabs(x: number, y: number): ()
```

| Parameter | Type | Description |
|---|---|---|
| `x` | `number` | Absolute X coordinate. |
| `y` | `number` | Absolute Y coordinate. |

**Returns:** Nothing.

```lua
local vp = workspace.CurrentCamera.ViewportSize
mousemoveabs(vp.X / 2, vp.Y / 2)   -- centre of the screen
```

**See also:** `mousemoverel`, `isrbxactive`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/input.md

### `mousemoverel` → void

*UNC*

Moves the cursor by a relative offset from its current position.

```lua
mousemoverel(x: number, y: number): ()
```

| Parameter | Type | Description |
|---|---|---|
| `x` | `number` | Horizontal offset. |
| `y` | `number` | Vertical offset. |

**Returns:** Nothing.

```lua
mousemoverel(10, -5)   -- nudge right and up
```

**See also:** `mousemoveabs`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/input.md

### `mousescroll` → void

*UNC*

Scrolls the mouse wheel by the given number of pixels.

```lua
mousescroll(pixels: number): ()
```

| Parameter | Type | Description |
|---|---|---|
| `pixels` | `number` | Scroll amount. Negative scrolls the other way. |

**Returns:** Nothing.

```lua
mousescroll(120)    -- scroll up
mousescroll(-120)   -- scroll down
```

**See also:** `mousemoverel`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/input.md

### `keypress` → void

*Non-standard*

Presses and holds a key by virtual key code.

```lua
keypress(keycode: number): ()
```

| Parameter | Type | Description |
|---|---|---|
| `keycode` | `number` | A Windows virtual-key code. |

**Returns:** Nothing.

> **CAUTION:** **Not in UNC's input spec** — UNC documents only mouse functions. Widely implemented nonetheless. Feature-detect.

> **CAUTION:** Pair with `keyrelease`, or the key stays down.

```lua
if keypress and isrbxactive() then
    keypress(0x20)      -- space
    task.wait(0.1)
    keyrelease(0x20)
end
```

**See also:** `keyrelease`, `isrbxactive`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/input.md

### `keyrelease` → void

*Non-standard*

Releases a key held by `keypress`.

```lua
keyrelease(keycode: number): ()
```

| Parameter | Type | Description |
|---|---|---|
| `keycode` | `number` | A Windows virtual-key code. |

**Returns:** Nothing.

> **CAUTION:** Not in UNC's input spec, though commonly implemented alongside `keypress`.

```lua
keypress(0x57)   -- W
task.wait(1)
keyrelease(0x57)
```

**See also:** `keypress`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/input.md

## Console (rconsole)

Drive a separate console window for logging. UNC-era; removed from sUNC.

### `rconsolecreate` → void

*UNC*

Opens the console window. Text printed earlier is not cleared.

**Aliases:** `consolecreate`

```lua
rconsolecreate(): ()
```

**Returns:** Nothing.

> **CAUTION:** Some executors open the console implicitly on the first `rconsoleprint`. UNC calls this confusing behaviour that should not be relied on — create it explicitly.

> **NOTE:** The whole rconsole category was removed from sUNC.

```lua
rconsolecreate()
rconsolesettitle("My Script")
rconsoleprint("ready\n")
```

**See also:** `rconsoledestroy`, `rconsoleprint`, `rconsolesettitle`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/console.md

### `rconsoleprint` → void

*UNC*

Prints text to the console window.

**Aliases:** `consoleprint`

```lua
rconsoleprint(text: string): ()
```

| Parameter | Type | Description |
|---|---|---|
| `text` | `string` | The text to print. |

**Returns:** Nothing.

> **CAUTION:** **Does not append a newline.** Include `\n` yourself or everything runs together on one line.

```lua
rconsoleprint("line one\n")
rconsoleprint("line two\n")
```

**See also:** `rconsolecreate`, `rconsoleclear`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/console.md

### `rconsoleinput` → string

*UNC · Yields*

Waits for the user to type a line into the console and returns it.

**Aliases:** `consoleinput`

```lua
rconsoleinput(): string
```

**Returns:** The text the user entered.

> **CAUTION:** **Yields the calling thread** until the user presses enter.

```lua
rconsolecreate()
rconsoleprint("Enter your key: ")
local key = rconsoleinput()
print("got:", key)
```

**See also:** `rconsoleprint`, `rconsolecreate`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/console.md

### `rconsolesettitle` → void

*UNC*

Sets the console window's title.

**Aliases:** `rconsolename`, `consolesettitle`

```lua
rconsolesettitle(title: string): ()
```

| Parameter | Type | Description |
|---|---|---|
| `title` | `string` | The new window title. |

**Returns:** Nothing.

```lua
rconsolesettitle("Debug Output")
```

**See also:** `rconsolecreate`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/console.md

### `rconsoleclear` → void

*UNC*

Clears the console's output, leaving the window open.

**Aliases:** `consoleclear`

```lua
rconsoleclear(): ()
```

**Returns:** Nothing.

```lua
rconsoleclear()
```

**See also:** `rconsoleprint`, `rconsoledestroy`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/console.md

### `rconsoledestroy` → void

*UNC*

Closes the console window and clears its output.

**Aliases:** `consoledestroy`

```lua
rconsoledestroy(): ()
```

**Returns:** Nothing.

> **NOTE:** **The title is preserved.** Reopening with `rconsolecreate()` restores the previous title with empty output.

```lua
rconsoledestroy()
```

**See also:** `rconsolecreate`, `rconsoleclear`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/console.md

### `rconsoleinfo` → void

*Non-standard*

Prints a line tagged as informational. Common but not in UNC's console spec.

```lua
rconsoleinfo(text: string): ()
```

| Parameter | Type | Description |
|---|---|---|
| `text` | `string` | The message. |

**Returns:** Nothing.

> **CAUTION:** **Non-standard.** UNC documents only the six `rconsole` functions above. `rconsoleinfo`, `rconsolewarn` and `rconsoleerr` are widespread vendor additions.

```lua
if rconsoleinfo then rconsoleinfo("loaded") end
```

**See also:** `rconsoleprint`, `rconsolewarn`, `rconsoleerr`

Source: https://fluxusrbx.gitbook.io/fluxus/libraries/console

### `rconsolewarn` → void

*Non-standard*

Prints a line tagged as a warning.

```lua
rconsolewarn(text: string): ()
```

| Parameter | Type | Description |
|---|---|---|
| `text` | `string` | The message. |

**Returns:** Nothing.

> **CAUTION:** Non-standard vendor addition.

```lua
if rconsolewarn then rconsolewarn("deprecated call") end
```

**See also:** `rconsoleinfo`, `rconsoleerr`

Source: https://fluxusrbx.gitbook.io/fluxus/libraries/console

### `rconsoleerr` → void

*Non-standard*

Prints a line tagged as an error.

```lua
rconsoleerr(text: string): ()
```

| Parameter | Type | Description |
|---|---|---|
| `text` | `string` | The message. |

**Returns:** Nothing.

> **CAUTION:** Non-standard vendor addition. Spelling varies — some executors use `rconsoleerror`.

```lua
if rconsoleerr then rconsoleerr("failed to connect") end
```

**See also:** `rconsoleinfo`, `rconsolewarn`

Source: https://fluxusrbx.gitbook.io/fluxus/libraries/console

## HTTP & Network

Make real HTTP requests from the client — and understand the identifying headers executors attach to them.

### `request` → table

*UNC · sUNC · Yields*

Sends a full HTTP request and yields until the response arrives. The standardized descendant of Synapse's `syn.request`.

**Aliases:** `http_request`, `http.request`

```lua
request(options: HttpRequest): HttpResponse
```

| Parameter | Type | Description |
|---|---|---|
| `options` | `table` | The request table — see the fields below. |

**Returns:** A response table — see the fields below.

**Request fields**

| Name | Type | Description |
|---|---|---|
| `Url` | `string` | **Required.** The target URL. Must use `http` or `https`. |
| `Method` | `string` | HTTP method. See the support note below — the standards disagree on the list. |
| `Body` | `string?` | Request body. Must be omitted for `GET` and `HEAD` on some executors. |
| `Headers` | `table?` | A dictionary of request headers. |
| `Cookies` | `table?` | A dictionary of cookies. |

**Response fields**

| Name | Type | Description |
|---|---|---|
| `Success` | `boolean` | `true` when the status code is in the 200–299 range. |
| `StatusCode` | `number` | The numeric status code. |
| `StatusMessage` | `string` | The status line — note this is often the **full** line, e.g. `HTTP/1.1 200 OK`, not just the reason phrase. |
| `Headers` | `table` | A dictionary of response headers. |
| `Body` | `string` | The response body. |

**Headers the executor injects automatically**

| Name | Type | Description |
|---|---|---|
| `PREFIX-Fingerprint` | `string` | The user's hardware identifier. `PREFIX` is the executor's own name — it is a placeholder, never a literal. |
| `PREFIX-User-Identifier` | `string` | A per-user string that stays the same across different computers. |
| `User-Agent` | `string` | The executor's name and version. |

> **WARNING:** **Every request you send is fingerprinted.** The executor attaches a hardware id and a persistent user id to outgoing requests. Any endpoint you contact can identify and correlate you across sessions and machines. Treat this as a privacy fact, not a detail.

> **CAUTION:** **Method support is genuinely inconsistent.** UNC lists four (`GET`, `POST`, `PATCH`, `PUT`). sUNC's detail page lists seven, adding `HEAD`, `DELETE`, `OPTIONS` — and sUNC's own index page contradicts that with five. `GET` and `POST` are universally safe; treat the rest as executor-dependent.

> **TIP:** The prefix differs per executor and is not guessable — verified examples include `Syn-Fingerprint`, `Sw-Fingerprint`, **`Flux-Fingerprint`** (not `Fluxus-`), `Sentinel-Fingerprint`, and Krnl's `Krnl-Hwid` which breaks the pattern entirely. To learn yours, echo a request back rather than assuming.

```lua
local res = request({
    Url = "https://httpbin.org/post",
    Method = "POST",
    Headers = { ["Content-Type"] = "application/json" },
    Body = game:GetService("HttpService"):JSONEncode({ hello = "world" })
})

print(res.StatusCode, res.Success)
print(res.Body)

-- discover exactly what YOUR executor injects:
local echo = request({ Url = "https://httpbin.org/get", Method = "GET" })
for name, value in pairs(game:GetService("HttpService"):JSONDecode(echo.Body).headers) do
    print(name, value)
end
```

**See also:** `identifyexecutor`, `WebSocket.connect`, `setclipboard`

Source: https://docs.sunc.su/Miscellaneous/request/

### `identifyexecutor` → (string, string)

*UNC · sUNC*

Returns the name and version of the executor currently running your script.

**Aliases:** `getexecutorname`

```lua
identifyexecutor(): (string, string)
```

**Returns:** **Two values** — the executor name, and its version. The version is optional in practice; UNC's own test tolerates its absence.

> **CAUTION:** Do not compare the name with `==` against a hardcoded string. Casing and spacing vary between executors and even between an executor and its spoofers. Use a lowercased substring match.

> **NOTE:** Verified return names include `ScriptWare`, `Krnl`, `Fluxus`, `Wave`, and `Oxygen-U`. Most current executors do not publish theirs.

```lua
local name, version = identifyexecutor()
print(name, version)

-- robust check
if name:lower():find("wave") then
    print("running on Wave")
end
```

**See also:** `request`, `getgenv`

Source: https://docs.sunc.su/Miscellaneous/identifyexecutor/

## WebSocket

Open a persistent two-way connection to a server. Client only — you cannot host with this.

### `WebSocket.connect` → WebSocket

*UNC · sUNC*

Opens a WebSocket connection and returns the connection object.

```lua
WebSocket.connect(url: string): WebSocket
```

| Parameter | Type | Description |
|---|---|---|
| `url` | `string` | A `ws://` or `wss://` URL. |

**Returns:** A WebSocket object — see its members below.

**Methods (call with a colon)**

| Name | Type | Description |
|---|---|---|
| `Send(message)` | `function` | Sends a string over the connection. |
| `Close()` | `function` | Closes the connection. Takes **no arguments** — no close code, no reason. |

**Events (access with a dot, connect with :Connect)**

| Name | Type | Description |
|---|---|---|
| `OnMessage` | `signal` | Fires with one argument, the received message string. |
| `OnClose` | `signal` | Fires with no arguments when the connection closes. |

> **WARNING:** **`OnError` and `OnOpen` do not exist.** Neither appears in any specification or executor doc. There are exactly two events.

> **CAUTION:** Mind the syntax asymmetry: `ws:Send(...)` with a colon, but `ws.OnMessage:Connect(...)` with a dot — the events are signal objects, not methods.

> **NOTE:** sUNC explicitly requires **`wss://` (TLS) support** as a conformance condition.

> **NOTE:** Calling `ws:Close()` yourself still fires your own `OnClose` handler.

> **CAUTION:** Throws when the connection fails — wrap in `pcall` if the endpoint may be unreachable.

```lua
local ok, ws = pcall(WebSocket.connect, "wss://ws.postman-echo.com/raw")
if not ok then return warn("connection failed") end

ws.OnMessage:Connect(function(message)
    print("received:", message)
end)

ws.OnClose:Connect(function()
    print("connection closed")
end)

ws:Send("Hello")   --> received: Hello
task.wait(2)
ws:Close()         --> connection closed
```

**See also:** `request`, `identifyexecutor`

Source: https://docs.sunc.su/WebSocket/

## RakNet / Packet Layer

Raw packet access to Roblox's RakNet transport. Vendor-specific and rare — read the naming warning first.

### `rnet.sendraw` → void

*Non-standard · Unsafe*

Sends a raw packet directly onto the Roblox network, bypassing every normal replication path.

```lua
rnet.sendraw(value: string | table): ()
```

| Parameter | Type | Description |
|---|---|---|
| `value` | `string \| table` | A hex-formatted string, or a table of byte values. |

**Returns:** Nothing.

> **WARNING:** **The global is `rnet`, not `raknet`.** No global named `raknet` exists anywhere. Any script calling `raknet.something` is fake — this is one of the most common fabricated APIs in circulation.

> **WARNING:** **Non-standard and rare.** In neither UNC nor sUNC, and absent from every other executor doc that was checked. Feature-detect before use.

> **CAUTION:** Roblox does use a modified RakNet fork as its transport, so this is real — but malformed packets can desync or disconnect you.

```lua
if not rnet then
    return warn("this executor has no rnet library")
end

rnet.sendraw("1B00FF")           -- hex string
rnet.sendraw({0x1B, 0x00, 0xFF})  -- or a byte table
```

**See also:** `rnet.setfilter`, `rnet.startcapture`, `replicatesignal`

Source: https://celeryrblx.github.io/lua/rnet/

### `rnet.sendphysics` → void

*Non-standard · Unsafe*

Tells the server to place your character at a given CFrame by emitting a physics packet.

```lua
rnet.sendphysics(value: CFrame): ()
```

| Parameter | Type | Description |
|---|---|---|
| `value` | `CFrame` | The target position. |

**Returns:** Nothing.

> **CAUTION:** **Position only.** The documentation states rotation compression is unfinished, so orientation is not reliably transmitted.

> **WARNING:** Non-standard; `rnet` is available on very few executors.

```lua
if rnet and rnet.sendphysics then
    rnet.sendphysics(CFrame.new(0, 500, 0))
end
```

**See also:** `rnet.sendraw`

Source: https://celeryrblx.github.io/lua/rnet/

### `rnet.startcapture` → void

*Non-standard*

Begins printing outgoing packets to the debug console.

```lua
rnet.startcapture(): ()
```

**Returns:** Nothing.

> **NOTE:** For programmatic logging, connect to `rnet.Capture` instead of reading the console.

```lua
rnet.startcapture()
task.wait(5)
rnet.stopcapture()
```

**See also:** `rnet.stopcapture`, `rnet.Capture`

Source: https://celeryrblx.github.io/lua/rnet/

### `rnet.stopcapture` → void

*Non-standard*

Stops printing outgoing packets to the debug console.

```lua
rnet.stopcapture(): ()
```

**Returns:** Nothing.

```lua
rnet.stopcapture()
```

**See also:** `rnet.startcapture`

Source: https://celeryrblx.github.io/lua/rnet/

### `rnet.setfilter` → void

*Non-standard · Unsafe*

Blocks outgoing packets whose leading bytes match any entry in the table.

```lua
rnet.setfilter(t: table): ()
```

| Parameter | Type | Description |
|---|---|---|
| `t` | `table` | A list of leading byte values to block. An empty table clears the filter. |

**Returns:** Nothing.

> **CAUTION:** Blocking core packet types can freeze your character or drop your connection. `rnet.setfilter({})` clears the filter.

```lua
rnet.setfilter({0x1B})   -- block packets starting with 0x1B
task.wait(3)
rnet.setfilter({})       -- clear
```

**See also:** `rnet.sendraw`, `rnet.Capture`

Source: https://celeryrblx.github.io/lua/rnet/

### `rnet.Capture` → Signal

*Non-standard*

A signal fired for each captured packet, so you can log or inspect traffic yourself.

```lua
rnet.Capture: Signal
```

**Returns:** A signal object you connect to.

> **NOTE:** The `rnet` documentation also ships an opcode table mapping `0x00`–`0x97` to packet names such as `ID_PHYSICS`, `ID_DATA` and `ID_CHAT_ALL`.

```lua
rnet.Capture:Connect(function(packet)
    print("outgoing packet:", packet)
end)
rnet.startcapture()
```

**See also:** `rnet.startcapture`, `rnet.setfilter`

Source: https://celeryrblx.github.io/lua/rnet/

## Actors & Parallel Luau

Reach into the separate Lua VMs that Actor instances create. Vendor extensions — neither UNC nor sUNC covers any of this.

### `getactors` → table

*Non-standard*

Returns every live `Actor` in the game. Each Actor runs its own Lua VM, which your main-thread hooks do not reach.

**Aliases:** `get_actors`

```lua
getactors(): { Actor }
```

**Returns:** A list of Actor instances, excluding deleted ones.

> **CAUTION:** **Not part of any standard.** The entire actor API is a vendor extension — verified in Potassium, Wave and Seliware. Always feature-detect.

> **NOTE:** Some games delete their actors while running. `getdeletedactors` catches those, where supported.

```lua
if not getactors then return warn("no actor support") end

for _, actor in getactors() do
    print(actor:GetFullName())
end
```

**See also:** `run_on_actor`, `getdeletedactors`, `is_parallel`

Source: https://seliware.com/docs/actors/getactors/

### `run_on_actor` → void

*Non-standard*

Compiles and runs a source string inside an Actor's separate Lua VM. This is the only way to install hooks that apply inside that VM.

```lua
run_on_actor(actor: Actor, script: string, ...: any): ()
```

| Parameter | Type | Description |
|---|---|---|
| `actor` | `Actor` | The target actor. Some executors also accept a lightuserdata handle from `getdeletedactors`. |
| `script` | `string` | Luau source to execute inside the actor. |
| `...` | `any` | Values forwarded to the script, received there as `...`. |

**Returns:** Nothing — it is fire-and-forget and does **not** return the script's results.

> **WARNING:** **`_G`, `shared` and your metatable hooks do not cross into the actor's VM.** Each side has its own environment. Everything the actor code needs must arrive through the varargs.

> **CAUTION:** Because it returns nothing, a communication channel is the only way to get data back out.

> **TIP:** It can fail transiently on some executors when an actor is not yet initialised. Production code wraps it in a `pcall` retry loop.

```lua
local id, channel = create_comm_channel()
channel.Event:Connect(function(data)
    print("from actor:", data)
end)

run_on_actor(getactors()[1], [[
    local channelId = ...
    local channel = get_comm_channel(channelId)
    channel:Fire("hello from inside the actor")
]], id)
```

**See also:** `getactors`, `create_comm_channel`, `get_comm_channel`, `run_on_thread`

Source: https://seliware.com/docs/actors/run_on_actor/

### `create_comm_channel` → (number, BindableEvent)

*Non-standard*

Creates a communication channel that bridges the main VM and an actor's VM.

```lua
create_comm_channel(): (number, BindableEvent)
```

**Returns:** **Two values** — a numeric id, and a `BindableEvent`.

> **TIP:** Only the **numeric id** can cross the VM boundary as a vararg. Pass the id to `run_on_actor`, then resolve it back into the event with `get_comm_channel(id)` on the other side.

> **NOTE:** Despite some docs calling it one-way, production code uses the same channel in **both** directions — it is a shared bus, not a pipe.

```lua
local id, channel = create_comm_channel()

-- main VM listens
channel.Event:Connect(function(msg)
    print("actor said:", msg)
end)

-- and can also send
channel:Fire("main says hello")
```

**See also:** `get_comm_channel`, `run_on_actor`

Source: https://seliware.com/docs/actors/create_comm_channel/

### `get_comm_channel` → BindableEvent

*Non-standard*

Resolves a channel id back into the shared `BindableEvent`, from inside an actor's VM.

```lua
get_comm_channel(id: number): BindableEvent
```

| Parameter | Type | Description |
|---|---|---|
| `id` | `number` | The id returned by `create_comm_channel`. |

**Returns:** The same underlying BindableEvent, bridged across the VM boundary.

```lua
-- this runs inside run_on_actor
local channelId = ...
local channel = get_comm_channel(channelId)

channel.Event:Connect(function(msg)
    print("main sent:", msg)
end)
channel:Fire("actor is ready")
```

**See also:** `create_comm_channel`, `run_on_actor`

Source: https://seliware.com/docs/actors/get_comm_channel/

### `is_parallel` → boolean

*Non-standard*

Returns whether the calling code is currently executing in parallel.

**Aliases:** `isparallel`

```lua
is_parallel(): boolean
```

**Returns:** `true` when running in a parallel context.

> **CAUTION:** **The name varies by executor.** Potassium, Wave and Seliware use `is_parallel`; Seliware also accepts `isparallel`; Delta uses `checkparallel`. Check for all three.

> **NOTE:** Inside an Actor, code starts serial and only becomes parallel after `task.desynchronize()`.

```lua
local parallel = is_parallel or isparallel or checkparallel
if not parallel then return end

print(parallel())      --> false: serial by default
task.desynchronize()
print(parallel())      --> true
task.synchronize()
print(parallel())      --> false again
```

**See also:** `run_on_actor`, `getactors`

Source: https://seliware.com/docs/actors/is_parallel/

### `getactorthreads` → table

*Non-standard*

Returns every thread attached to every actor.

**Aliases:** `get_actor_threads`

```lua
getactorthreads(): { userdata }
```

**Returns:** A list of thread handles — typed as **userdata**, not Lua `thread` values. These are engine-side Luau state handles, not coroutines.

> **CAUTION:** Verified in Potassium and named in Delta's changelog. **Not available in Wave or Seliware.**

```lua
if getactorthreads then
    for _, t in getactorthreads() do
        print(typeof(t))   --> userdata
    end
end
```

**See also:** `run_on_thread`, `getactors`

Source: https://docs.potassium.pro/llms-full.txt

### `run_on_thread` → void

*Non-standard*

Runs a source string on a specific actor thread rather than on the actor as a whole.

```lua
run_on_thread(thread: userdata, script: string, ...: any): ()
```

| Parameter | Type | Description |
|---|---|---|
| `thread` | `userdata` | A handle from `getactorthreads`. |
| `script` | `string` | Luau source to execute. |
| `...` | `any` | Values forwarded as `...`. |

**Returns:** Nothing.

> **CAUTION:** Verified only in Potassium. Absent from Wave, Seliware and Delta — the least portable function in this category.

```lua
if run_on_thread and getactorthreads then
    run_on_thread(getactorthreads()[1], [[ print("hello") ]])
end
```

**See also:** `getactorthreads`, `run_on_actor`

Source: https://docs.potassium.pro/llms-full.txt

### `getdeletedactors` → table

*Non-standard*

Returns actors the game has deleted but whose VMs may still be reachable.

**Aliases:** `get_deleted_actors`

```lua
getdeletedactors(): { Actor }
```

**Returns:** A list of deleted actors.

> **NOTE:** Wave documents that this returns **lightuserdata**, not Actor instances — but the values can still be passed to `run_on_actor`.

> **CAUTION:** Verified in Potassium and Wave; absent from Seliware and Delta.

```lua
local all = { getactors() }
if getdeletedactors then
    table.insert(all, getdeletedactors())
end

for _, group in all do
    for _, actor in group do
        pcall(run_on_actor, actor, [[ print("hooked") ]])
    end
end
```

**See also:** `getactors`, `run_on_actor`

Source: https://duckys-playground.gitbook.io/wave/libraries/actors

### `get_actor_from_thread` → Actor

*Non-standard*

Returns the actor associated with a given thread.

**Aliases:** `getactorfromthread`, `getthreadactor`, `get_thread_actor`

```lua
get_actor_from_thread(thrd: thread): Actor
```

| Parameter | Type | Description |
|---|---|---|
| `thrd` | `thread` | The thread to resolve. |

**Returns:** The owning actor.

> **CAUTION:** Verified in Wave and named in Delta's changelog. Absent from Potassium and Seliware.

```lua
local resolve = get_actor_from_thread or getactorfromthread
if resolve then
    print(resolve(coroutine.running()))
end
```

**See also:** `getactors`, `get_current_actor`

Source: https://duckys-playground.gitbook.io/wave/libraries/actors

### `get_current_actor` → Actor

*Non-standard*

Returns the actor the calling code is running inside.

**Aliases:** `getcurrentactor`

```lua
get_current_actor(): Actor
```

**Returns:** The current actor.

> **CAUTION:** Verified only in Wave.

```lua
run_on_actor(getactors()[1], [[
    if get_current_actor then
        print(get_current_actor())
    end
]])
```

**See also:** `get_actor_from_thread`, `is_parallel`

Source: https://duckys-playground.gitbook.io/wave/libraries/actors

## Miscellaneous

Clipboard, teleport queues, FPS control and other utilities that resist categorisation.

### `setclipboard` → void

*UNC*

Copies text to the operating system clipboard.

**Aliases:** `toclipboard`

```lua
setclipboard(text: string): ()
```

| Parameter | Type | Description |
|---|---|---|
| `text` | `string` | The text to copy. |

**Returns:** Nothing.

> **CAUTION:** **Dropped by sUNC.** Also note this is the OS clipboard — `setrbxclipboard` targets the Studio model clipboard instead, which is a different thing entirely.

```lua
setclipboard(game.PlaceId .. " | " .. game.JobId)
print("job id copied")
```

**See also:** `setrbxclipboard`, `request`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/misc.md

### `setrbxclipboard` → boolean

*UNC*

Sets the Roblox Studio clipboard to `rbxm` or `rbxmx` model data, letting you paste game content straight into Studio.

```lua
setrbxclipboard(data: string): boolean
```

| Parameter | Type | Description |
|---|---|---|
| `data` | `string` | Serialised `rbxm` or `rbxmx` model data. |

**Returns:** `true` on success.

> **CAUTION:** Dropped by sUNC. Distinct from `setclipboard`, which writes plain text to the OS clipboard.

```lua
if setrbxclipboard then
    setrbxclipboard(readfile("model.rbxm"))
end
```

**See also:** `setclipboard`, `readfile`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/misc.md

### `setfpscap` → void

*UNC*

Sets the client's frame rate cap.

```lua
setfpscap(fps: number): ()
```

| Parameter | Type | Description |
|---|---|---|
| `fps` | `number` | The cap in frames per second. **`0` removes the cap entirely.** |

**Returns:** Nothing.

> **CAUTION:** Dropped by sUNC.

> **NOTE:** `setfpscap(0)` means uncapped, not zero frames.

```lua
setfpscap(240)
task.wait(5)
setfpscap(0)   -- uncapped
```

**See also:** `identifyexecutor`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/misc.md

### `queue_on_teleport` → void

*UNC*

Queues source code to run automatically after the player teleports to another place. Without this, your script dies on teleport.

**Aliases:** `queueonteleport`

```lua
queue_on_teleport(code: string): ()
```

| Parameter | Type | Description |
|---|---|---|
| `code` | `string` | Luau source to execute after the teleport completes. |

**Returns:** Nothing.

> **CAUTION:** Dropped by sUNC.

> **NOTE:** UNC notes the alias `queueonteleport` is intended to supersede the underscored name.

```lua
queue_on_teleport([[
    loadstring(game:HttpGet("https://example.com/script.lua"))()
]])

game:GetService("TeleportService"):Teleport(123456789)
```

**See also:** `loadstring`, `request`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/misc.md

### `messagebox` → number

*UNC · Yields*

Opens a native Win32 message box and yields until the user dismisses it.

```lua
messagebox(text: string, caption: string, flags: number): number
```

| Parameter | Type | Description |
|---|---|---|
| `text` | `string` | Body text. |
| `caption` | `string` | Window title. |
| `flags` | `number` | Win32 `MessageBox` flags, combined with `bit32.bor`. |

**Returns:** The Win32 result code identifying which button was pressed.

> **CAUTION:** **Yields until the box is closed** — the rest of your script stops until the user responds.

> **NOTE:** Flags and return codes follow the Microsoft Win32 `MessageBox` API. Dropped by sUNC.

```lua
local result = messagebox(
    "Continue loading the script?",
    "Confirm",
    bit32.bor(0x4, 0x20)   -- MB_YESNO | MB_ICONQUESTION
)
print(result)   --> 6 = Yes, 7 = No
```

**See also:** `rconsoleinput`

Source: https://raw.githubusercontent.com/unified-naming-convention/NamingStandard/main/api/misc.md

### `getfflag` → any

*Non-standard*

Reads a Roblox Fast Flag value.

```lua
getfflag(fflag: string): any
```

| Parameter | Type | Description |
|---|---|---|
| `fflag` | `string` | The flag name. |

**Returns:** The flag's current value.

> **CAUTION:** **Non-standard.** Verified in Potassium and Fluxus. Not in UNC or sUNC.

```lua
if getfflag then
    print(getfflag("DebugDisplayFPS"))
end
```

**See also:** `setfflag`

Source: https://potassium.gitbook.io/api

### `setfflag` → void

*Non-standard · Unsafe*

Writes a Roblox Fast Flag value, changing engine behaviour at runtime.

```lua
setfflag(fflag: string, value: any): ()
```

| Parameter | Type | Description |
|---|---|---|
| `fflag` | `string` | The flag name. |
| `value` | `any` | The new value, usually a string. |

**Returns:** Nothing.

> **CAUTION:** **Non-standard.** Verified in Potassium, Fluxus, Script-Ware and Electron.

> **TIP:** One practical use: setting `DebugRunParallelLuaOnMainThread` to `"true"` forces parallel code onto the main VM, so ordinary hooks apply — a workaround when an executor lacks `run_on_actor`. It requires a rejoin to take effect.

```lua
if setfflag then
    setfflag("DebugRunParallelLuaOnMainThread", "true")
    -- rejoin required for this to take effect
end
```

**See also:** `getfflag`, `run_on_actor`

Source: https://potassium.gitbook.io/api

### `getinternalparent` → Instance

*Non-standard*

Returns an instance's real internal parent, including when the visible `Parent` property has been hidden.

```lua
getinternalparent(instance: Instance): Instance
```

| Parameter | Type | Description |
|---|---|---|
| `instance` | `Instance` | The instance to inspect. |

**Returns:** The internal parent.

> **CAUTION:** **Non-standard** — verified only in Potassium's documentation.

```lua
if getinternalparent then
    print(getinternalparent(workspace.Part))
end
```

**See also:** `setinternalparent`, `getnilinstances`

Source: https://potassium.gitbook.io/api

### `setinternalparent` → void

*Non-standard*

Reparents an instance internally, without the change being visible through the normal `Parent` property.

```lua
setinternalparent(instance: Instance, newparent: Instance): ()
```

| Parameter | Type | Description |
|---|---|---|
| `instance` | `Instance` | The instance to move. |
| `newparent` | `Instance` | The new internal parent. |

**Returns:** Nothing.

> **CAUTION:** **Non-standard** — verified only in Potassium.

```lua
if setinternalparent then
    setinternalparent(myGui, gethui())
end
```

**See also:** `getinternalparent`, `gethui`

Source: https://potassium.gitbook.io/api

### `getrendersteppedlist` → table

*Non-standard*

Returns the list of callbacks bound to the RenderStepped pipeline.

```lua
getrendersteppedlist(): table
```

**Returns:** A list of bound render callbacks.

> **CAUTION:** **Non-standard** — verified only in Potassium.

```lua
if getrendersteppedlist then
    for _, cb in pairs(getrendersteppedlist()) do
        print(cb)
    end
end
```

**See also:** `getconnections`

Source: https://potassium.gitbook.io/api

### `setsimulationradius` → void

*Non-standard · Unsafe*

Sets how far from your character the client simulates physics. Historically abused to take network ownership of distant parts.

```lua
setsimulationradius(radius: number, maxRadius: number?): ()
```

| Parameter | Type | Description |
|---|---|---|
| `radius` | `number` | The simulation radius. |
| `maxRadius` | `number?` | The maximum simulation radius, where supported. |

**Returns:** Nothing.

> **CAUTION:** **Non-standard.** In neither UNC nor sUNC, but genuinely documented by Potassium, Fluxus and Electron. The portable equivalent is `sethiddenproperty(player, "SimulationRadius", n)`.

> **WARNING:** Roblox capped the effective radius at roughly 1000 back in 2021, and **removed `MaxSimulationRadius` from the engine entirely** in API version 726. Old fling scripts targeting that property no longer work.

```lua
local player = game.Players.LocalPlayer

if setsimulationradius then
    setsimulationradius(1000)
else
    sethiddenproperty(player, "SimulationRadius", 1000)   -- portable
end
```

**See also:** `sethiddenproperty`, `gethiddenproperty`

Source: https://potassium.gitbook.io/api

## Vendor Namespaces

Executor-prefixed APIs. Most of today's standard globals were standardized out of these — worth knowing because old scripts still call them.

### `syn.request` → table

*Non-standard · Yields*

Synapse's HTTP function, and the direct ancestor of the modern `request`. The `Syn-Fingerprint` header it introduced is why the standard now describes a `PREFIX-Fingerprint` convention.

```lua
syn.request(options: table): table
```

| Parameter | Type | Description |
|---|---|---|
| `options` | `table` | Same shape as the standard `request` — `Url`, `Method`, `Headers`, `Body`. |

**Returns:** A response table with `Success`, `Body`, `StatusCode`, `StatusMessage`, `Headers`.

> **NOTE:** **Lineage:** `syn.request` → `request` / `http_request` / `http.request`. Headers `Syn-Fingerprint` and `Syn-User-Identifier` → the generic `PREFIX-Fingerprint` and `PREFIX-User-Identifier`.

> **TIP:** Write `request` in new code. Keep a fallback chain when running old scripts.

```lua
local send = request or http_request or (syn and syn.request)
local res = send({ Url = "https://httpbin.org/get", Method = "GET" })
print(res.StatusCode)
```

**See also:** `request`, `identifyexecutor`

Source: https://synapsexdocs.github.io/libraries/syn/

### `syn.crypt.custom.encrypt` → string

*Non-standard*

Synapse's cipher-selecting encryption. Notable because its argument order is the **reverse** of the standard's.

```lua
syn.crypt.custom.encrypt(cipher: string, data: string, key: string, iv: string): string
```

| Parameter | Type | Description |
|---|---|---|
| `cipher` | `string` | **First** argument — e.g. `aes-gcm`, `aes-cbc`, `bf-ofb`. Both `-` and `_` are accepted, and `bf` may be spelled `blowfish`. |
| `data` | `string` | The plaintext. |
| `key` | `string` | The encryption key. |
| `iv` | `string` | The initialization vector. |

**Returns:** The ciphertext.

**Supported ciphers**

| Name | Type | Description |
|---|---|---|
| `AES` | `6` | `aes-cbc`, `aes-cfb`, `aes-ctr`, `aes-ofb`, `aes-gcm`, `aes-eax` |
| `Blowfish` | `3` | `bf-cbc`, `bf-cfb`, `bf-ofb` |

> **WARNING:** **Argument order differs from the standard.** `crypt.hash(data, algorithm)` puts data first; `syn.crypt.custom.hash(algorithm, data)` puts the algorithm first. Same for encrypt/decrypt. Getting this backwards silently produces garbage.

> **NOTE:** This is the only namespace documenting Blowfish and `aes-eax`. It also has `syn.crypt.derive(value, len)`, a key-derivation function with no equivalent in the standard.

```lua
local enc = syn.crypt.custom.encrypt(
    "aes-gcm",                             -- cipher FIRST
    "hi gamers!",
    "$nLliCMdi7gcynsFCK9u0aVNdtkNIiZG",
    "Agd13KuKIL2$"
)
print(syn.crypt.custom.decrypt("aes-gcm", enc, key, iv))
```

**See also:** `crypt.encrypt`, `crypt.hash`

Source: https://synapsexdocs.github.io/libraries/crypt/

### `Xeno.SetGlobal` → void

*Non-standard*

Stores a value in a store that persists across clients. Part of the `Xeno.*` namespace — the only genuine vendor namespace among current executors.

```lua
Xeno.SetGlobal(name: string, value: any): ()
```

| Parameter | Type | Description |
|---|---|---|
| `name` | `string` | The key. |
| `value` | `any` | A table, number or string. |

**Returns:** Nothing.

> **CAUTION:** **Xeno only.** Read it back with `Xeno.GetGlobal(name)`.

```lua
if Xeno then
    Xeno.SetGlobal("config", { farm = true })
    print(Xeno.GetGlobal("config").farm)   --> true
end
```

**See also:** `Xeno.get_real_address`, `getgenv`

Source: https://github.com/lvplay2/Xeno

### `Xeno.get_real_address` → any

*Non-standard · Unsafe*

Returns the raw memory address of an Instance.

```lua
Xeno.get_real_address(instance: Instance): any
```

| Parameter | Type | Description |
|---|---|---|
| `instance` | `Instance` | The instance to locate. |

**Returns:** The memory address.

**Rest of the Xeno namespace**

| Name | Type | Description |
|---|---|---|
| `Xeno.spoof_instance(inst, value)` | `function` | Overwrites an Instance's address. |
| `Xeno.HttpSpy(enabled?)` | `function` | `Xeno.HttpSpy()` enables HTTP spying; `Xeno.HttpSpy(false)` disables it. |
| `Xeno.GetGlobal(name)` | `function` | Reads a cross-client global. |
| `Xeno.PID` | `number` | Property — the Roblox process id. |
| `Xeno.GUID` | `string` | Property — the executor-to-client communication id. |

> **CAUTION:** **Xeno only**, and inherently unsafe — bad addresses crash the client.

> **NOTE:** Xeno also injects `HttpGet` onto the `game` object, which is known to break some scripts (Dex among them).

```lua
if Xeno then
    print(Xeno.PID, Xeno.GUID)
    print(Xeno.get_real_address(workspace))
end
```

**See also:** `Xeno.SetGlobal`, `gethiddenproperty`

Source: https://github.com/lvplay2/Xeno

### `MouseButton1Click` → void

*Non-standard*

WeAreDevs/JJSploit input functions, written in PascalCase. This is the pre-UNC convention and predates the whole naming standard.

**Aliases:** `MouseMoveRel`, `MouseScroll`

```lua
MouseButton1Click(): ()
```

**Returns:** Nothing.

**The WeAreDevs input set**

| Name | Type | Description |
|---|---|---|
| `MouseButton1Click / Press / Release` | `function` | Left mouse button, PascalCase. |
| `MouseButton2Click / Press / Release` | `function` | Right mouse button. |
| `MouseMoveRel(x, y)` | `function` | Relative move. Aliases: `mousemoverel`, `MouseMoveRelative`, `mousemoverelative`. |
| `MouseScroll(y)` | `function` | Scroll wheel. |
| `Drawing.clear()` | `function` | Clears drawings — **not** the same function as `cleardrawcache()`. |

> **CAUTION:** **Non-standard casing.** Modern executors use lowercase `mouse1click`, `mousemoverel` and so on. Old JJSploit scripts calling the PascalCase names will not run on a UNC-compliant executor without a shim.

```lua
local click = mouse1click or MouseButton1Click
if click then click() end
```

**See also:** `mouse1click`, `mousemoverel`, `Drawing.clear`

Source: https://wearedevs.net/d/Exploit%20API

## Luau Runtime

The language itself — what Roblox's Luau removed from Lua 5.1, and the libraries you actually write scripts with.

### `task` → library

*Class*

Roblox's scheduler library. Use it instead of the deprecated `wait`, `spawn` and `delay` globals — it is more precise and does not throttle.

```lua
task.spawn(fn, ...) · task.defer(fn, ...) · task.delay(t, fn, ...) · task.wait(t?) · task.cancel(thread)
```

**Returns:** The scheduling functions return the `thread` they created, which is what makes `task.cancel` possible.

**Functions**

| Name | Type | Description |
|---|---|---|
| `task.spawn(fn, ...)` | `thread` | Runs immediately and synchronously on the calling stack until the first yield, then returns. |
| `task.defer(fn, ...)` | `thread` | Runs at the end of the current resumption cycle. |
| `task.delay(t, fn, ...)` | `thread` | Runs on the next Heartbeat after `t` seconds, without throttling. |
| `task.wait(t?)` | `number` | Yields the current thread. Returns **one** number — the elapsed time. Default `0` resumes next frame. |
| `task.cancel(thread)` | `()` | Cancels a thread so it can never be resumed. |
| `task.desynchronize()` | `()` | Switches into parallel execution. Requires an Actor ancestor. |
| `task.synchronize()` | `()` | Switches back to serial execution. |

> **CAUTION:** **`spawn` is not `task.spawn`.** Legacy `spawn(f)` defers `f` to the scheduler with a delay; `task.spawn(f)` runs it immediately. Swapping one for the other changes execution order.

> **NOTE:** `wait()` returns two numbers and defaults to `0.03`s. `task.wait()` returns one number and defaults to `0`. Legacy `spawn`/`delay` also cannot forward your arguments — `task.*` can.

> **CAUTION:** `task.desynchronize` and `task.synchronize` need the script to descend from an `Actor`. Injected executor threads usually are not, so treat them as unavailable in normal executor scripts.

```lua
task.spawn(function()
    print("runs right now")
end)

local handle = task.delay(5, function()
    print("never prints")
end)
task.cancel(handle)

local elapsed = task.wait(0.5)
print(elapsed)   -- one return value, not two
```

**See also:** `is_parallel`, `run_on_actor`

Source: https://create.roblox.com/docs/reference/engine/libraries/task

### `buffer` → library

*Class*

Luau's fixed-size mutable byte array. The right tool for binary protocols and packet work — and a distinct primitive type, so `type(b) == "buffer"`.

```lua
buffer.create(size) · buffer.fromstring(s) · buffer.tostring(b) · buffer.readu8(b, offset) · buffer.writeu8(b, offset, v)
```

**Returns:** Buffers are zero-initialised by `buffer.create` and use **0-based** offsets, unlike strings.

**Functions**

| Name | Type | Description |
|---|---|---|
| `create / fromstring / tostring / len` | `function` | Construction and conversion. |
| `readi8 / readu8 / readi16 / readu16 / readi32 / readu32` | `function` | Integer reads. Signature: `(b, offset)`. |
| `readf32 / readf64` | `function` | Float reads. |
| `writei8 … writeu32 / writef32 / writef64` | `function` | Matching writes. Signature: `(b, offset, value)`. |
| `readstring(b, offset, count)` | `function` | Reads a fixed number of bytes as a string. |
| `writestring(b, offset, value, count?)` | `function` | Writes a string. |
| `readbits / writebits` | `function` | Bit-level access. Frequently missing from third-party lists, but real. |
| `copy(target, tOffset, source, sOffset?, count?)` | `function` | Copies between buffers. |
| `fill(b, offset, value, count?)` | `function` | Fills a range with a byte value. |

> **WARNING:** **There is no `readi64`, `writei64`, `readu64` or `writeu64`.** Luau has no 64-bit integers; 32 bits is the maximum width.

> **CAUTION:** There is also no `buffer.slice`, `buffer.resize`, `buffer.concat` or `buffer.byte`. Buffers are fixed-size once created.

> **NOTE:** Offsets start at **0**, not 1. This trips up people used to Lua string indexing.

```lua
local b = buffer.create(8)
buffer.writeu32(b, 0, 1234)      -- offset 0, not 1
buffer.writef32(b, 4, 3.5)

print(buffer.readu32(b, 0))      --> 1234
print(buffer.len(b))             --> 8
print(type(b))                   --> buffer
```

**See also:** `bit32`, `lz4compress`

Source: https://create.roblox.com/docs/reference/engine/libraries/buffer

### `bit32` → library

*Class*

32-bit bitwise operations. Luau has no `&`, `|` or `>>` operators, so this library is the only way to do bit manipulation.

```lua
bit32.band(...) · bit32.bor(...) · bit32.bxor(...) · bit32.lshift(n, i) · bit32.rshift(n, i)
```

**Returns:** All functions operate on 32-bit unsigned values.

**Functions**

| Name | Type | Description |
|---|---|---|
| `band / bor / bxor / bnot` | `function` | The basic logical operations. |
| `btest(...)` | `boolean` | True when the bitwise AND of all arguments is non-zero. |
| `lshift / rshift / arshift` | `function` | Left, logical right, and arithmetic right shifts. |
| `lrotate / rrotate` | `function` | Bit rotations. |
| `extract(n, field, width?) / replace(n, v, field, width?)` | `function` | Read and write bit fields. |
| `countlz / countrz` | `number` | Count leading / trailing zeros. **Luau additions** — not in Lua 5.2. |
| `byteswap(n)` | `number` | Reverses byte order. Also a Luau addition. |

> **NOTE:** Luau deliberately did not adopt Lua 5.3's bitwise operators or 64-bit integers. `bit32` is the replacement, and it is 32-bit only.

```lua
local flags = bit32.bor(0x4, 0x20)
print(flags)                         --> 36
print(bit32.btest(flags, 0x4))       --> true
print(bit32.lshift(1, 8))            --> 256
print(bit32.countlz(1))              --> 31
```

**See also:** `buffer`, `messagebox`

Source: https://create.roblox.com/docs/reference/engine/libraries/bit32

### `__namecall` → metamethod

*Class*

A Luau-specific metamethod fired by the dedicated VM opcode for `obj:Method(args)` calls. The single most important hook target in executor scripting.

```lua
getrawmetatable(game).__namecall
```

**Returns:** The method name is not passed as an argument — retrieve it with `getnamecallmethod()`.

> **WARNING:** **`__namecall` does not work on plain Lua tables.** Setting it on a table is a silent no-op. It fires only for **userdata** with a C/C++-backed metatable — which is exactly what every Roblox `Instance` is, and why hooking `game` intercepts them all.

> **WARNING:** **Dot-syntax calls bypass it.** `remote.FireServer(remote, args)` routes through `__index`, not `__namecall`. This is both a standard evasion technique and a standard gap in naive hooks.

> **NOTE:** Other Luau-specific metamethods: `__iter` for generalized iteration, `__len` on tables (unlike Lua 5.1), and `__idiv` for `//`. **`__gc`, `__pairs` and `__ipairs` do not exist in Luau.**

```lua
local mt = getrawmetatable(game)
setreadonly(mt, false)

local oldNamecall = mt.__namecall
mt.__namecall = newcclosure(function(self, ...)
    local method = getnamecallmethod()
    if not checkcaller() and method == "FireServer" then
        print("blocked:", self:GetFullName())
        return
    end
    return oldNamecall(self, ...)
end)

setreadonly(mt, true)
```

**See also:** `hookmetamethod`, `getnamecallmethod`, `getrawmetatable`

Source: https://github.com/luau-lang/luau/discussions/230

### `getfenv` → table

*Deprecated*

Returns a function's environment table. Still supported by Luau, but deprecated by Roblox and costly.

```lua
getfenv(target: (function | number)?): table
```

| Parameter | Type | Description |
|---|---|---|
| `target` | `function \| number?` | A function or stack level. Defaults to the caller. |

**Returns:** The environment table.

> **CAUTION:** **Using `getfenv` or `setfenv` anywhere in a function deoptimizes that function** — globals can no longer be cached or constant-folded. It also defeats `--!native` compilation.

> **NOTE:** Roblox recommends `debug.info()` instead. Note that Luau marks all standard library tables and the global table **read-only**, which is why executors provide `getgenv()` rather than letting you write to the game's globals.

```lua
local function f() end
print(getfenv(f) == getfenv(0))

-- executors give you a writable table instead:
getgenv().myGlobal = true
```

**See also:** `getgenv`, `getrenv`, `getsenv`, `setreadonly`

Source: https://luau.org/compatibility

## Roblox API for Executors

Engine APIs executor scripts lean on — including one that almost everyone misidentifies.

### `game:HttpGet` → string

*Non-standard · Yields*

The single most-used line in executor scripting — and it is **not a Roblox API**. The engine removed `DataModel:HttpGet` in 2018. What you call in an executor is a function the executor synthesised.

**Aliases:** `game:HttpGetAsync`

```lua
game:HttpGet(url: string): string
```

| Parameter | Type | Description |
|---|---|---|
| `url` | `string` | The URL to fetch. |

**Returns:** The response body as a string.

> **WARNING:** **`game:HttpGet` was removed from the Roblox engine in version 0.331 (March 2018).** It does not exist in the current API dump. In an executor it is provided by the executor itself, usually via an `__index` or `__namecall` hook on the Instance metatable.

> **CAUTION:** **`game:HttpGetAsync` is different** — it is a real engine method, but gated behind `RobloxScriptSecurity`. A normal LocalScript cannot call it. It works under an executor only because the executor raises the thread identity to 7 or 8.

> **TIP:** For anything beyond a plain GET, prefer `request` — it gives you methods, headers, status codes and the response body, and it is actually specified.

```lua
-- ubiquitous, but executor-provided rather than a Roblox API
loadstring(game:HttpGet("https://example.com/script.lua"))()

-- specified alternative with real error handling
local res = request({ Url = "https://example.com/script.lua", Method = "GET" })
if res.Success then
    loadstring(res.Body)()
else
    warn("failed:", res.StatusCode)
end
```

**See also:** `request`, `loadstring`, `setthreadidentity`

Source: https://robloxapi.github.io/ref/class/DataModel.html

### `game:GetService` → Instance

*Class*

Returns a service, creating it when it does not yet exist. Defined on `ServiceProvider`.

```lua
game:GetService(className: string): Instance
```

| Parameter | Type | Description |
|---|---|---|
| `className` | `string` | The service class name. |

**Returns:** The service instance.

> **TIP:** This is a prime hook target for anticheats. Wrap results in `cloneref` when you want a handle the game's identity checks will not recognise.

> **NOTE:** `game:FindService(name)` returns `nil` instead of creating the service.

```lua
local Players = cloneref(game:GetService("Players"))
local RunService = cloneref(game:GetService("RunService"))

print(Players.LocalPlayer.Name)
```

**See also:** `cloneref`, `gethui`

Source: https://create.roblox.com/docs/reference/engine/classes/ServiceProvider

### `Instance:WaitForChild` → Instance

*Yields*

Returns a child by name, yielding until it exists.

```lua
Instance:WaitForChild(childName: string, timeOut: number?): Instance
```

| Parameter | Type | Description |
|---|---|---|
| `childName` | `string` | The child's name. |
| `timeOut` | `number?` | Seconds to wait before giving up. |

**Returns:** The child, or `nil` when a timeout was given and elapsed.

> **WARNING:** **Without `timeOut` it yields forever.** This is one of the most common ways an injected script silently hangs. Always pass a timeout in executor code.

```lua
local gui = game.Players.LocalPlayer:WaitForChild("PlayerGui", 10)
if not gui then
    return warn("PlayerGui never appeared")
end
```

**See also:** `game:GetService`

Source: https://create.roblox.com/docs/reference/engine/classes/Instance

### `RemoteEvent:FireServer` → void

*Class*

Sends data from client to server. The main thing remote spies intercept, and the reason `__namecall` hooking exists.

```lua
RemoteEvent:FireServer(...: any): ()
```

| Parameter | Type | Description |
|---|---|---|
| `...` | `any` | Arguments sent to the server handler. |

**Returns:** Nothing.

> **NOTE:** From the client, only `FireServer` and `InvokeServer` are callable. `FireClient`, `FireAllClients` and `InvokeClient` error client-side.

> **WARNING:** **`RemoteFunction:InvokeServer` yields and can hang forever** if the server's `OnServerInvoke` never returns. Wrap it in `task.spawn` or add your own timeout.

> **CAUTION:** `OnServerInvoke` and `OnClientInvoke` are **callback properties**, not signals — assigned with `=`, only one handler each, and assignment overwrites the previous one. Read them with `getcallbackvalue`.

```lua
local remote = game.ReplicatedStorage.MyRemote
remote:FireServer("data")            -- goes through __namecall
remote.FireServer(remote, "data")    -- goes through __index, bypasses namecall hooks
```

**See also:** `getnamecallmethod`, `hookmetamethod`, `getcallbackvalue`, `getconnections`

Source: https://create.roblox.com/docs/reference/engine/classes/RemoteEvent

## Myths & Non-Existent Functions

Names that circulate widely in scripts and tutorials but are not real. Each entry says what to use instead.

### `raknet`

*Does not exist*

There is no global named `raknet`. Any script calling `raknet.something` is fabricated. Roblox genuinely uses a modified RakNet fork as its transport, which is what makes the name plausible — but the executor library that actually exposes packet access is called **`rnet`**, and it exists on very few executors.

> **WARNING:** Scripts advertising RakNet desync, FE bypass, or invisibility through a `raknet` global are a well-known scam category. Do not run them.

```lua
-- wrong: no such global
-- raknet.send(...)

-- the real thing, where available:
if rnet then
    rnet.sendraw("1B00FF")
end
```

**See also:** `rnet.sendraw`

Source: https://celeryrblx.github.io/lua/rnet/

### `getnetworkping`

*Does not exist*

Not an executor function. Ping is available through the ordinary Roblox API and needs no executor at all.

> **NOTE:** The real method is `Player:GetNetworkPing()`, plain engine API, unchanged since 2023. Any docs listing `getnetworkping` as an executor global are wrong.

```lua
local ping = game.Players.LocalPlayer:GetNetworkPing()
print(ping)
```

**See also:** `identifyexecutor`

Source: https://create.roblox.com/docs/reference/engine/classes/Player

### `MaxSimulationRadius`

*Does not exist · Deprecated*

**Removed from the Roblox engine** in API version 726. Every old fling and part-stealing script that targets this property is dead code.

> **WARNING:** The property was split into `SimulationRadius` and `MaximumSimulationRadius`, and Roblox capped the effective radius at roughly 1000 back in 2021.

> **NOTE:** `SimulationRadius` is a **hidden Player property**, not an executor global — reach it with `sethiddenproperty`.

```lua
-- dead: MaxSimulationRadius no longer exists
-- player.MaxSimulationRadius = math.huge

-- current approach
sethiddenproperty(game.Players.LocalPlayer, "SimulationRadius", 1000)
```

**See also:** `sethiddenproperty`, `setsimulationradius`

Source: https://robloxapi.github.io/ref/class/Player.html

### `getscriptthread`

*Does not exist*

Does not exist. The documentation page 404s and it appears in no specification. The function people mean is **`getscriptfromthread`**.

```lua
-- wrong
-- local s = getscriptthread(thread)

-- correct
local s = getscriptfromthread(coroutine.running())
```

**See also:** `getscriptfromthread`

Source: https://docs.sunc.su/Scripts/getscriptfromthread/

### `getpcdvalue`

*Does not exist*

Neither `getpcdvalue` nor `setpcdvalue` exists. Both documentation URLs return 404, and neither appears in sUNC's sitemap, its metadata API, or any executor's documentation.

> **NOTE:** For hidden or non-scriptable properties, the real functions are `gethiddenproperty` and `sethiddenproperty`.

```lua
-- neither of these exists
-- getpcdvalue(inst, prop)
-- setpcdvalue(inst, prop, value)

local value, wasHidden = gethiddenproperty(workspace.Part, "size_xml")
```

**See also:** `gethiddenproperty`, `sethiddenproperty`

Source: https://docs.sunc.su/Reflection/gethiddenproperty/

### `WebSocket.OnError`

*Does not exist*

`OnError` and `OnOpen` are not WebSocket events. No specification and no executor documentation contains either. The connection object has exactly two events.

> **NOTE:** Only `OnMessage` and `OnClose` exist. To handle a failed connection, wrap `WebSocket.connect` in `pcall` — it throws rather than firing an error event.

```lua
local ok, ws = pcall(WebSocket.connect, "wss://example.com")
if not ok then
    return warn("connection failed")
end

ws.OnMessage:Connect(print)
ws.OnClose:Connect(function() print("closed") end)
```

**See also:** `WebSocket.connect`

Source: https://docs.sunc.su/WebSocket/

### `fireserver (executor helper)`

*Does not exist*

There is no executor global for firing remotes. `RemoteEvent:FireServer` is ordinary Roblox API; executors intercept it, they do not replace it.

> **NOTE:** Interception is done with `hookmetamethod(game, "__namecall", ...)` plus `getnamecallmethod()`, not a dedicated global.

```lua
local oldNamecall
oldNamecall = hookmetamethod(game, "__namecall", function(self, ...)
    if getnamecallmethod() == "FireServer" and not checkcaller() then
        print("remote:", self:GetFullName(), ...)
    end
    return oldNamecall(self, ...)
end)
```

**See also:** `hookmetamethod`, `getnamecallmethod`, `replicatesignal`

Source: https://docs.sunc.su/Metatable/getnamecallmethod/

### `Hydroxide / SimpleSpy / BitBuffer`

*Does not exist*

These are **userland Lua libraries**, not executor globals. They are built on top of executor functions like `getgc`, `hookmetamethod` and `getconnections` — they are not provided by the executor itself.

> **TIP:** **The rule:** if a name only becomes available after `loadstring(game:HttpGet(...))()`, it is userland. Executor globals are present the moment your script starts.

> **NOTE:** BitBuffer libraries in particular are ordinary Roblox development modules for bit-level packing, with no relation to exploiting at all.

```lua
-- userland: loaded, not built in
local Hydroxide = loadstring(game:HttpGet("https://.../Hydroxide/init.lua"))()

-- executor global: available immediately
print(type(getgc))   --> function
```

**See also:** `getgc`, `hookmetamethod`, `getconnections`

Source: https://github.com/Upbolt/Hydroxide
