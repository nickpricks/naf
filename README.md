# feeder

A zero-dependency **news/article TLDR feeder**. Feed it a URL, an RSS/Atom feed, or a search term — it scrapes the content and squeezes out a **TLDR + key bullets**.

Two implementations are included:

- **`feeder.js`** — Node.js (>=18), no third-party libs.
- **`go/`** — single compiled Go binary, stdlib only.

## How it works

1. **Input** — a URL, a feed URL, or free-text search term.
2. **Fetch** — built-in HTTP client (follows redirects, sets a browser User-Agent).
3. **Extract** — strips scripts/nav/footer, pulls the title and main `<p>` text (a tiny "readability").
4. **Summarize** — extractive: splits sentences, scores them by term-frequency of significant words (with position/length boosts), then returns the top sentence as the TLDR + N key bullets. **No API key, fully offline.**
5. **Output** — interactive menu (TLDR+bullets / save Markdown / save JSON / TLDR-only), or driven by flags.

## Node usage

```bash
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
| `--quiet` | Suppress console output |
| `--no-prompt` | Skip the interactive output menu |
| `-h, --help` | Show help |

Run with no output flag in a terminal and it asks how you want the output.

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
npm test          # node --test  — 47 unit tests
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
- Search uses the DuckDuckGo HTML endpoint (no API key); it can rate-limit if hammered.
- Summarization is **extractive** (it selects existing sentences), not generative — accurate but not rephrased. Swap in an LLM call inside `summarize()` later if you want abstractive TLDRs.
