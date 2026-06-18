package main

import (
	"fmt"
	"strings"
	"testing"
)

// Benchmark input dimensions — kept in sync with bench/fixtures.js so the JS
// and Go cores can be compared on a like-for-like workload.
const (
	benchParagraphs = 200
	benchFeedItems  = 100
)

// benchWords is the word pool used to vary synthetic sentence content.
var benchWords = strings.Fields(
	"solar energy storage grid policy market growth costs panels battery demand " +
		"analysts government incentives capacity intermittency record industry investment " +
		"prices renewable adoption technology forecast supply utilities emissions transition")

// benchSentence builds a deterministic sentence of n words seeded by i.
func benchSentence(i, n int) string {
	words := make([]string, n)
	for k := 0; k < n; k++ {
		words[k] = benchWords[(i*7+k*3)%len(benchWords)]
	}
	s := strings.Join(words, " ")
	return strings.ToUpper(s[:1]) + s[1:] + "."
}

// benchArticleHTML builds a noisy HTML document with benchParagraphs paragraphs.
func benchArticleHTML() string {
	var b strings.Builder
	b.WriteString("<html><head><title>Benchmark Article</title><style>.x{color:red}</style></head><body>")
	b.WriteString("<nav>home about contact subscribe login menu</nav>")
	b.WriteString(`<script>var tracker = "ignore this entirely";</script>`)
	for i := 0; i < benchParagraphs; i++ {
		fmt.Fprintf(&b, "<p>%s</p>", benchSentence(i, 18))
	}
	b.WriteString("<footer>copyright 2026 all rights reserved</footer></body></html>")
	return b.String()
}

// benchFeedXML builds an RSS feed with benchFeedItems items.
func benchFeedXML() string {
	var b strings.Builder
	b.WriteString(`<?xml version="1.0"?><rss version="2.0"><channel>`)
	for i := 0; i < benchFeedItems; i++ {
		fmt.Fprintf(&b,
			"<item><title><![CDATA[Story %d]]></title><link>https://example.com/story/%d</link>"+
				"<description>%s</description><pubDate>Wed, 17 Jun 2026 10:%02d:00 GMT</pubDate></item>",
			i, i, benchSentence(i, 20), i%60)
	}
	b.WriteString("</channel></rss>")
	return b.String()
}

// benchArticleText builds a plain-text body of benchParagraphs sentences.
func benchArticleText() string {
	parts := make([]string, benchParagraphs)
	for i := range parts {
		parts[i] = benchSentence(i, 18)
	}
	return strings.Join(parts, " ")
}

func BenchmarkExtractArticle(b *testing.B) {
	html := benchArticleHTML()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		extractArticle(html)
	}
}

func BenchmarkParseFeed(b *testing.B) {
	xml := benchFeedXML()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		parseFeed(xml)
	}
}

func BenchmarkSummarize(b *testing.B) {
	text := benchArticleText()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		summarize(text, 5)
	}
}
