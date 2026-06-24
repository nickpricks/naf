# feeder

A zero-dependency **news/article TLDR feeder**. Feed it a URL, an RSS/Atom feed, or a search term — it scrapes the content and squeezes out a **TLDR + key bullets**.

Two cores are included, plus a local web server. See [ROADMAP.md](ROADMAP.md)
for the desktop plans (local web, Wails, Tauri, Electron) and [API.md](API.md)
for the shared contract.

```
node/   JS core (>=18, no third-party libs): lib/, feeder.js CLI, server.js, tests, bench
go/     Go core (stdlib only): single compiled binary + tests/bench
web/    shared frontend — Vite + React + TS (calls the node API; deps isolated here)
```

## How it works

1. **Input** — a URL, a feed URL, or free-text search term.
2. **Fetch** — built-in HTTP client (follows redirects, sets a browser User-Agent).
3. **Extract** — strips scripts/nav/footer, pulls the title and main `<p>` text (a tiny "readability").
4. **Summarize** — extractive: splits sentences, scores them by term-frequency of significant words (with position/length boosts), then returns the top sentence as the TLDR + N key bullets. **No API key, fully offline.**
5. **Output** — CLI (interactive menu / flags), or the web API (`POST /api/feed`).

## Node usage

All Node commands run from the `node/` directory.

```bash
cd node
node feeder.js <url | feed | "search term"> [more...] [flags]
```

Examples:

```bash
# Single article (auto-detects feed vs article)
node feeder.js https://example.com/some-article

# Search term -> top results, each summarized
node feeder.js "ai chip export rules 2026" --search --limit 3

# RSS feed -> summarize latest items
node feeder.js https://feeds.bbci.co.uk/news/rss.xml --rss --bullets 4

# Save a digest file, no console spam
node feeder.js "fusion energy" --search --out md --quiet

# Local content — no network (bypasses paywalls). Handles .txt and saved .html
node feeder.js --file article.html --bullets 3
pbpaste | node feeder.js --stdin
```

### Flags

| Flag | Meaning |
|------|---------|
| `--search` | Treat inputs as search terms |
| `--rss` | Treat URLs as feeds |
| `--bullets N` | Bullets per article (default 5) |
| `--limit N` | Max items/results per input (default 5) |
| `--out md\|json` | Save results to a file |
| `--dir PATH` | Output directory for saved files |
| `--file PATH` | Summarize a local text/HTML file, no network (repeatable) |
| `--stdin` | Summarize content piped via stdin, no network |
| `--quiet` | Suppress console output |
| `--no-prompt` | Skip the interactive output menu |
| `-h, --help` | Show help |

Run with no output flag in a terminal and it asks how you want the output.

## Web server (local)

A zero-dependency `node:http` server exposes the same pipeline over HTTP — this
is the backend the `/web` frontend (and the Electron shell) will call. See
[API.md](API.md) for the full contract.

```bash
cd node
npm run serve        # http://localhost:8787  (override with API_PORT=...)

# summarize a URL
curl -s localhost:8787/api/feed -H 'content-type: application/json' \
  -d '{"input":"https://example.com/article","mode":"auto"}'

# summarize pasted text (bypasses paywalls)
curl -s localhost:8787/api/feed -H 'content-type: application/json' \
  -d '{"text":"Full article text here...","bullets":3}'
```

## Web UI (Vite + React)

The `web/` app is a Vite + React + TypeScript frontend that calls the node API.
In dev, Vite proxies `/api` → `:8787`, so run both:

```bash
# terminal 1 — backend
cd node && npm run serve

# terminal 2 — frontend (bun or npm)
cd web && bun install && bun run dev    # http://localhost:5173
```

### Ports (configurable)

Both ports are env-driven (see `.env.example`). Use the **same `API_PORT`** in
both terminals so Vite's proxy targets the right backend.

| Var | Used by | Default |
|-----|---------|---------|
| `API_PORT` | `node/server.js` (also accepts `PORT`) | `8787` |
| `WEB_PORT` | `web/` Vite dev server | `5173` |

```bash
# example: run both on custom ports
API_PORT=9000 npm run serve                 # backend
API_PORT=9000 WEB_PORT=5180 bun run dev      # frontend (proxy + dev port)

# or via a .env file (Node 20.6+ for the backend)
cp .env.example .env
node --env-file=../.env server.js            # from node/;  Vite reads web/.env automatically
```

UI features: URL / feed / search input with a mode toggle, a **paste text/HTML**
box (no network — bypasses paywalls), and adjustable bullets/limit. The same
build (`web/dist`) is what Electron and Wails will embed later.

## Go usage

```bash
cd go
go build -o feeder .      # produces a single binary
./feeder "search term" --search
./feeder https://example.com/article
./feeder https://feeds.bbci.co.uk/news/rss.xml --rss --out md
```

Same flags as the Node version.

## Tests & benchmarks

Both cores are unit-tested and benchmarked. Fixture sizes match across cores
(200-paragraph article, 100-item feed) so the numbers are comparable.

JS core (zero deps, Node built-ins):

```bash
npm test          # node --test  — 54 unit tests
npm run bench     # node bench/bench.js — ms/op + ops/sec for the hot paths
```

Go core (stdlib `testing`):

```bash
cd go
go test ./...                 # unit tests
go test -bench=. -benchmem ./...   # benchmarks (ns/op + allocs/op)
```

Only pure helpers are tested (no network/fs): extraction, RSS/Atom parsing,
search-link unwrapping, sentence scoring/summarization, arg parsing, and
rendering. The benchmarked hot paths are `extractArticle`, `parseFeed`, and
`summarize`.

## Notes & limitations

- Extraction is heuristic (regex-based), so paywalled or heavily JS-rendered pages may yield little text.
- Paywalled / bot-walled pages are **detected**, not bypassed — you'll see a clear reason (e.g. `Blocked by site (HTTP 401)`) instead of a junk summary. For those, open the page yourself and pipe the text in via `--file` / `--stdin` (or the web UI's paste box), which skips the network entirely.
- Search uses the DuckDuckGo HTML endpoint (no API key); it can rate-limit if hammered.
- Summarization is **extractive** (it selects existing sentences), not generative — accurate but not rephrased. Swap in an LLM call inside `summarize()` later if you want abstractive TLDRs.
