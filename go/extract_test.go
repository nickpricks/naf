package main

import (
	"strings"
	"testing"
)

func TestClean(t *testing.T) {
	if got := clean("  a\n\t  b   c "); got != "a b c" {
		t.Errorf("clean = %q, want %q", got, "a b c")
	}
	if got := clean(""); got != "" {
		t.Errorf("clean empty = %q", got)
	}
}

func TestExtractTitle(t *testing.T) {
	if got := extractTitle("<title>Hello &amp; Hi</title>"); got != "Hello & Hi" {
		t.Errorf("title = %q, want %q", got, "Hello & Hi")
	}
	if got := extractTitle("<body><h1>Fallback <b>Heading</b></h1></body>"); got != "Fallback Heading" {
		t.Errorf("h1 fallback = %q", got)
	}
	if got := extractTitle("<p>no title here</p>"); got != "" {
		t.Errorf("missing title = %q, want empty", got)
	}
}

func TestExtractParagraphs(t *testing.T) {
	html := `<nav>menu home about us today</nav>
		<p>Short one.</p>
		<p>This paragraph has clearly more than six words in it.</p>
		<script>var x = "ignore me entirely please now";</script>`
	text := extractParagraphs(html)
	if !strings.Contains(text, "more than six words") {
		t.Error("should keep the long paragraph")
	}
	if strings.Contains(text, "Short one") {
		t.Error("should drop the short paragraph")
	}
	if strings.Contains(text, "ignore me") {
		t.Error("should strip <script> content")
	}
	if strings.Contains(text, "menu home about") {
		t.Error("should strip <nav> content")
	}
}

func TestExtractParagraphsFallback(t *testing.T) {
	html := "<div>This div has more than six words but no paragraph tags at all.</div>"
	if text := extractParagraphs(html); !strings.Contains(text, "no paragraph tags") {
		t.Errorf("fallback failed: %q", text)
	}
}

func TestExtractArticle(t *testing.T) {
	art := extractArticle("<title>T</title><p>One two three four five six seven.</p>")
	if art.Title != "T" {
		t.Errorf("title = %q", art.Title)
	}
	if !strings.Contains(art.Text, "seven") {
		t.Errorf("text = %q", art.Text)
	}
}
