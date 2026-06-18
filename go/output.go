package main

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"
)

// result is one summarized article (or an error record).
type result struct {
	Title   string   `json:"title,omitempty"`
	Link    string   `json:"link,omitempty"`
	TLDR    string   `json:"tldr,omitempty"`
	Bullets []string `json:"bullets,omitempty"`
	Error   string   `json:"error,omitempty"`
}

// renderConsole formats one result as a plain-text block.
func renderConsole(r result) string {
	var b strings.Builder
	b.WriteString(strings.Repeat("=", 60) + "\n")
	if r.Title != "" {
		fmt.Fprintf(&b, "[*] %s\n", r.Title)
	}
	if r.Link != "" {
		fmt.Fprintf(&b, "    %s\n", r.Link)
	}
	if r.Error != "" {
		fmt.Fprintf(&b, "!! %s\n", r.Error)
		return b.String()
	}
	fmt.Fprintf(&b, "\nTLDR: %s\n", r.TLDR)
	if len(r.Bullets) > 0 {
		b.WriteString("\n")
		for _, x := range r.Bullets {
			fmt.Fprintf(&b, "  - %s\n", x)
		}
	}
	return b.String()
}

// renderMarkdown formats all results as a Markdown digest.
func renderMarkdown(results []result) string {
	var b strings.Builder
	fmt.Fprintf(&b, "# Feeder digest\n\n_Generated %s_\n\n", time.Now().Format(time.RFC3339))
	for _, r := range results {
		title := firstNonEmpty(r.Title, r.Link, "Untitled")
		fmt.Fprintf(&b, "## %s\n", title)
		if r.Link != "" {
			fmt.Fprintf(&b, "<%s>\n\n", r.Link)
		}
		if r.Error != "" {
			fmt.Fprintf(&b, "> %s\n\n", r.Error)
			continue
		}
		fmt.Fprintf(&b, "**TLDR:** %s\n\n", r.TLDR)
		for _, x := range r.Bullets {
			fmt.Fprintf(&b, "- %s\n", x)
		}
		b.WriteString("\n")
	}
	return b.String()
}

// saveResults writes results to a timestamped file ("md" or "json").
func saveResults(results []result, format, dir string) (string, error) {
	stamp := strings.NewReplacer(":", "-", ".", "-").Replace(time.Now().Format(time.RFC3339))
	if format == "json" {
		file := filepath.Join(dir, "feeder-"+stamp+".json")
		data, _ := json.MarshalIndent(results, "", "  ")
		return file, os.WriteFile(file, data, 0o644)
	}
	file := filepath.Join(dir, "feeder-"+stamp+".md")
	return file, os.WriteFile(file, []byte(renderMarkdown(results)), 0o644)
}
