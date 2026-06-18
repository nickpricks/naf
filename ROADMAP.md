# feeder — Roadmap

A learn-and-build plan. The scraping/summarizing logic is the single source of
truth; every UI is a thin shell around it. We have **two cores** and build UI
shells on top of each, learning the trade-offs hands-on.

## The two cores

| Core | Location | Language | Status | Powers |
|------|----------|----------|--------|--------|
| **JS core** | `lib/` + `feeder.js` | Node ≥18, zero deps | ✅ built + tested | CLI, Local web, Electron |
| **Go core** | `go/` | Go, stdlib only | ✅ built | CLI, Wails, Tauri sidecar |

Both cores implement the same pipeline (`fetch → extract → rss/search →
summarize → output`) and the same CLI flags. Each desktop framework binds to
whichever core fits it best.

## Guiding principles

- **One pipeline, many shells.** UIs (web, Wails, Tauri, Electron) are
  interchangeable front-ends over a core.
- **Zero/minimal third-party deps**, matching project preference. Node built-ins
  (`http`, `test`) and Go stdlib first.
- **Test the pure parts.** Anything without I/O gets a unit test.
- **Keep the cores at parity.** A fix in one core gets mirrored to the other.

## Status legend

✅ done · 🚧 in progress · ⬜ planned

---

## Phase 0 — Cores + CLI ✅

- ✅ **JS core** (`lib/`): `fetch`, `extract`, `rss`, `search`, `summarize`,
  `output`, `cli`.
- ✅ **Go core** (`go/`): same pipeline, single static binary via `go build`,
  stdlib only (`net/http`, `regexp`, `encoding/json`).
- ✅ CLI (both cores) with interactive output menu, `--out`, `--debug`, etc.
- ✅ Paywall / bot-wall / JS-gate detection (`looksBlocked`, `blockReason`).
- ✅ Pure helpers extracted to `lib/cli.js`; private helpers exported for tests.
- ✅ `node:test` suite (47 tests) — `npm test`; JS benchmarks — `npm run bench`.
- ✅ Go tests (`go test ./...`) + benchmarks (`go test -bench=. ./...`),
  mirroring the JS suite and using the same fixture dimensions.
- ⬜ **Go core parity gaps to close** (the JS core is still ahead):
  - ⬜ Port `looksBlocked` + `blockReason` (paywall/JS-gate detection).
  - ⬜ Port the `--debug` diagnostics.

## Phase 1 — `--file` / stdin input ⬜ (both cores)

Sidesteps paywalls by summarizing text the user already has.

- ⬜ `--file <path>` reads local text and summarizes it.
- ⬜ `--stdin` mode: `pbpaste | node feeder.js --stdin` (and the Go equivalent).
- ⬜ Reuse `summarize()` directly; no fetch path.
- ⬜ Tests for a pure `readInput()` helper (bytes -> text).

---

## Desktop tracks

Two parallel tracks. **JS track** reuses the Node core; **Go track** reuses the
Go binary. Build order goes lightest → heaviest within each.

### JS track (Node core)

#### Phase 2 — Local web app (zero deps) ⬜  ← recommended first UI overall

Node built-in `http` server serving one static page that POSTs to a JSON API.
No framework, no bundler.

- ⬜ `server.js` using `node:http` — routes: `GET /`, `POST /api/feed`.
- ⬜ `public/index.html` — input box, options, results (vanilla JS `fetch`).
- ⬜ `npm run serve` → `http://localhost:8787`.
- **Pros:** lightest; reuses core verbatim; runs anywhere with Node.
- **Cons:** browser tab, not a native window.

#### Phase 4 — Electron desktop ⬜

Native window that runs the Node core directly — zero porting.

- ⬜ Scaffold `desktop-electron/` (main + preload + renderer).
- ⬜ `require('../lib/...')` in the main process; IPC to the renderer UI.
- **Pros:** runs Node core as-is; easiest IPC for us; richest ecosystem.
- **Cons:** heavy (~150 MB, bundles Chromium + Node); largest dependency.

### Go track (Go core)

#### Phase 3 — Wails desktop ⬜  ← recommended Go-native path

Wails is the Go-native desktop framework: Go backend + web frontend rendered in
the **system webview** (no bundled Chromium), small binaries. The natural Go
analog to Electron/Tauri.

- ⬜ Scaffold `desktop-wails/`; reuse the Phase-2 web UI as the frontend.
- ⬜ Bind Go core functions (extract/summarize/feed/search) as Wails methods
  callable straight from JS — no separate process, no IPC plumbing.
- ⬜ `wails build` → single native app.
- **Pros:** Go all the way down; small binary; system webview; tight JS↔Go
  binding (no sidecar/IPC dance).
- **Cons:** adds the Wails CLI + a C toolchain for the webview; newer ecosystem.
- **Learn:** Wails bindings/events, embedding the web UI, cross-compiling.

#### Phase 3b — Tauri + Go sidecar ⬜ (alternative to Wails)

Tauri's shell is Rust (no pure-Go Tauri), so the Go path here is to ship the Go
`feeder` binary as a Tauri **sidecar** and call it from the web UI.

- ⬜ Scaffold `desktop-tauri/` (Rust shell + Phase-2 web UI).
- ⬜ Bundle the Go binary as a sidecar; UI → invoke sidecar → JSON back.
- **Pros:** tiny binary; reuses the Go core unchanged.
- **Cons:** two toolchains (Rust + Go); sidecar packaging; more moving parts
  than Wails for a Go core. Build this mainly to compare against Wails.

---

## Phase 5 — Polish & compare ⬜

- ⬜ Saved feed list + `--digest` that runs a set of sources at once.
- ⬜ Optional scheduled daily digest (cron-style).
- ⬜ Side-by-side write-up across all shells (below), pick a default.

## Decision matrix (revisit after building each)

| Option | Core | Binary size | Native window | Porting cost | Extra toolchain |
|--------|------|-------------|---------------|--------------|-----------------|
| CLI | JS or Go | n/a | no | none | none |
| Local web | JS | none | no | none | none |
| Wails | Go | ~small | yes | low (bind Go core) | Wails CLI + C |
| Tauri + sidecar | Go | ~5 MB | yes | low (Go binary as sidecar) | Rust + Go |
| Electron | JS | ~150 MB | yes | none (uses Node core) | Node bundler |

We build the lot, then choose the default based on what we want: "just works in
a browser" (Web), "tiny native, Go-native" (Wails), "tiny native, web-first"
(Tauri), or "least effort native, JS-only" (Electron).

> Note: framework version/feature details (Wails, Tauri, Electron) move fast —
> confirm current capabilities at build time before committing to a phase.
