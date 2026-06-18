// Command feeder is a news/article TLDR feeder.
//
// Feed it a URL, an RSS/Atom feed, or a search term and it scrapes the
// content and squeezes out a TLDR + key bullets. Standard library only.
//
// Usage:
//
//	feeder <url|feed|search term> [more...] [flags]
package main

import (
	"bufio"
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"
)

// options holds parsed CLI flags.
type options struct {
	search   bool
	rss      bool
	quiet    bool
	noPrompt bool
	tldrOnly bool
	bullets  int
	limit    int
	out      string // "", "md", "json"
	dir      string
}

// parseArgs splits argv into positional inputs and flags.
func parseArgs(argv []string) (inputs []string, o options, help bool) {
	o = options{bullets: 5, limit: 5}
	o.dir, _ = os.Getwd()
	for i := 0; i < len(argv); i++ {
		switch argv[i] {
		case "--search":
			o.search = true
		case "--rss":
			o.rss = true
		case "--quiet":
			o.quiet = true
		case "--no-prompt":
			o.noPrompt = true
		case "-h", "--help":
			help = true
		case "--bullets":
			i++
			o.bullets = atoiDefault(argv, i, 5)
		case "--limit":
			i++
			o.limit = atoiDefault(argv, i, 5)
		case "--out":
			i++
			if i < len(argv) {
				o.out = argv[i]
			}
		case "--dir":
			i++
			if i < len(argv) {
				o.dir = argv[i]
			}
		default:
			inputs = append(inputs, argv[i])
		}
	}
	return
}

// atoiDefault parses argv[i] as an int, returning def on failure.
func atoiDefault(argv []string, i, def int) int {
	if i >= len(argv) {
		return def
	}
	if n, err := strconv.Atoi(argv[i]); err == nil {
		return n
	}
	return def
}

// isURL reports whether s looks like an http(s) URL.
func isURL(s string) bool {
	return strings.HasPrefix(s, "http://") || strings.HasPrefix(s, "https://")
}

// processArticle fetches one article URL and summarizes it.
func processArticle(url string, o options) result {
	res, err := fetchText(url, 15*time.Second)
	if err != nil {
		return result{Link: url, Error: "Fetch failed: " + err.Error()}
	}
	art := extractArticle(res.Body)
	if art.Text == "" {
		return result{Link: res.URL, Title: art.Title, Error: "No readable text found."}
	}
	s := summarize(art.Text, o.bullets)
	return result{Link: res.URL, Title: art.Title, TLDR: s.TLDR, Bullets: s.Bullets}
}

// processFeed fetches a feed and summarizes its top items.
func processFeed(url string, o options) []result {
	res, err := fetchText(url, 15*time.Second)
	if err != nil {
		return []result{{Link: url, Error: "Fetch failed: " + err.Error()}}
	}
	items := parseFeed(res.Body)
	if len(items) > o.limit {
		items = items[:o.limit]
	}
	var out []result
	for _, it := range items {
		var r result
		if isURL(it.Link) {
			r = processArticle(it.Link, o)
			if r.Error != "" && it.Summary != "" { // fall back to feed text
				s := summarize(it.Summary, o.bullets)
				r = result{Link: it.Link, Title: it.Title, TLDR: s.TLDR, Bullets: s.Bullets}
			}
		} else {
			s := summarize(firstNonEmpty(it.Summary, it.Title), o.bullets)
			r = result{Link: it.Link, Title: it.Title, TLDR: s.TLDR, Bullets: s.Bullets}
		}
		if r.Title == "" {
			r.Title = it.Title
		}
		out = append(out, r)
	}
	return out
}

// processSearch runs a web search and summarizes the top results.
func processSearch(term string, o options) []result {
	hits, err := searchWeb(term, o.limit)
	if err != nil {
		return []result{{Error: "Search failed: " + err.Error()}}
	}
	var out []result
	for _, h := range hits {
		r := processArticle(h.Link, o)
		if r.Title == "" {
			r.Title = h.Title
		}
		out = append(out, r)
	}
	return out
}

// processInput dispatches one input to the right handler.
func processInput(input string, o options) []result {
	if o.search || !isURL(input) {
		return processSearch(input, o)
	}
	if o.rss {
		return processFeed(input, o)
	}
	// Auto-detect feed vs article.
	res, err := fetchText(input, 15*time.Second)
	if err != nil {
		return []result{{Link: input, Error: "Fetch failed: " + err.Error()}}
	}
	if looksLikeFeed(res.ContentType, res.Body) {
		return processFeed(input, o)
	}
	art := extractArticle(res.Body)
	if art.Text == "" {
		return []result{{Link: input, Title: art.Title, Error: "No readable text found."}}
	}
	s := summarize(art.Text, o.bullets)
	return []result{{Link: input, Title: art.Title, TLDR: s.TLDR, Bullets: s.Bullets}}
}

// promptOutput asks how the user wants results, mutating o.
func promptOutput(o *options) {
	if o.noPrompt || o.out != "" {
		return
	}
	if fi, _ := os.Stdin.Stat(); fi == nil || (fi.Mode()&os.ModeCharDevice) == 0 {
		return // not an interactive terminal
	}
	fmt.Println("\nOutput options:")
	fmt.Println("  1) TLDR + bullets to console        (default)")
	fmt.Println("  2) Console + save Markdown (.md)")
	fmt.Println("  3) Console + save JSON (.json)")
	fmt.Println("  4) TLDR only (one line each)")
	fmt.Print("Choose [1-4] (Enter = 1): ")
	line, _ := bufio.NewReader(os.Stdin).ReadString('\n')
	switch strings.TrimSpace(line) {
	case "2":
		o.out = "md"
	case "3":
		o.out = "json"
	case "4":
		o.tldrOnly = true
	}
}

// printHelp prints usage text.
func printHelp() {
	fmt.Println(`feeder — news/article TLDR feeder

Usage:
  feeder <url|feed|search term> [more...] [flags]

Flags:
  --search        Treat inputs as search terms
  --rss           Treat URLs as feeds
  --bullets N     Bullets per article (default 5)
  --limit N       Max items/results per input (default 5)
  --out md|json   Save results to a file
  --dir PATH      Output directory for saved files
  --quiet         Suppress console output
  --no-prompt     Skip the interactive output menu
  -h, --help      Show this help

Examples:
  feeder https://example.com/article
  feeder "climate policy 2026" --search --limit 3
  feeder https://feeds.bbci.co.uk/news/rss.xml --rss`)
}

func main() {
	inputs, o, help := parseArgs(os.Args[1:])
	if help || len(inputs) == 0 {
		printHelp()
		return
	}

	promptOutput(&o)

	var results []result
	for _, in := range inputs {
		if !o.quiet {
			fmt.Fprintf(os.Stderr, "... processing: %s\n", in)
		}
		results = append(results, processInput(in, o)...)
	}

	if !o.quiet {
		for _, r := range results {
			if o.tldrOnly {
				link := ""
				if r.Link != "" {
					link = " (" + r.Link + ")"
				}
				fmt.Printf("- %s%s\n", firstNonEmpty(r.TLDR, r.Error), link)
			} else {
				fmt.Println("\n" + renderConsole(r))
			}
		}
	}

	if o.out != "" {
		file, err := saveResults(results, o.out, o.dir)
		if err != nil {
			fmt.Fprintln(os.Stderr, "save error:", err)
			os.Exit(1)
		}
		fmt.Printf("\nSaved %d result(s) -> %s\n", len(results), file)
	}
}
