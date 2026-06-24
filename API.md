# feeder — API contract

One contract, implemented by every backend (JS core today; Go core can expose
the same), consumed by every frontend/shell (browser, Electron, Wails). Keeping
this stable is what lets the shells share a single UI.

## Core call

```
feed(input: string, opts?: FeedOptions) -> Promise<ResultRecord[]>
feedContent(content: string, opts?: FeedOptions) -> ResultRecord   // no network
```

`feedContent` auto-detects HTML (runs it through extraction) vs. plain text, so
the same call handles pasted prose and saved `.html` pages.

### FeedOptions

| Field | Type | Default | Meaning |
|-------|------|---------|---------|
| `mode` | `"auto" \| "search" \| "rss"` | `"auto"` | How to treat `input`. `auto` detects feed vs. article for URLs; non-URLs are always treated as search terms. |
| `bullets` | number | `5` | Key bullets per article. |
| `limit` | number | `5` | Max items/results per input. |
| `onDebug` | function | — | (JS lib only) diagnostics sink; not part of the wire API. |

### ResultRecord

```jsonc
{
  "title":   "string",          // may be ""
  "link":    "string",          // source URL (omitted for paste-text)
  "tldr":    "string",          // one-line summary
  "bullets": ["string", ...],   // key points
  "error":   "string"           // present only on failure; tldr/bullets absent
}
```

`feed()` is a **safe boundary**: it always resolves to an array and never
throws — failures come back as records with an `error` field.

## HTTP API (node/server.js)

Base URL `http://localhost:8787` (override with `PORT`).

### `GET /api/health`
→ `200 { "ok": true }`

### `POST /api/feed`

Request body (`FeedRequest`):

```jsonc
{
  "input":   "string",   // url | feed url | search term   (required unless "text")
  "text":    "string",   // article text OR saved HTML to summarize (paste path; skips network)
  "mode":    "auto",     // optional, see FeedOptions
  "bullets": 5,          // optional
  "limit":   5           // optional
}
```

Responses:

- `200` → `ResultRecord[]`
- `400` → `{ "error": "..." }` (missing input, bad JSON, body too large)
- `500` → `{ "error": "..." }` (unexpected)

Examples:

```bash
# Summarize a URL (auto-detect article vs feed)
curl -s localhost:8787/api/feed -H 'content-type: application/json' \
  -d '{"input":"https://example.com/article","mode":"auto"}'

# Paste text (bypasses paywalls)
curl -s localhost:8787/api/feed -H 'content-type: application/json' \
  -d '{"text":"Full article text here...","bullets":3}'
```

### `GET /*`
Serves the built frontend from `web/dist` if present, else a placeholder page.

## Shell transports (same contract, different wire)

| Shell | How the UI calls the contract |
|-------|------------------------------|
| Browser / dev | `fetch('/api/feed', …)` to `node/server.js` |
| Electron | IPC to the Node `feed()` in the main process (or the local server) |
| Wails | Wails JS binding to the Go core's `Feed(...)` method |

A thin frontend adapter (`web/src/api.js`) detects the host and routes the call,
so the UI code itself stays identical across all three.
