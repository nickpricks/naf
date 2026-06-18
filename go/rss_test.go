package main

import (
	"strings"
	"testing"
)

func TestParseFeedRSS(t *testing.T) {
	xml := `<?xml version="1.0"?><rss><channel>
		<item>
			<title><![CDATA[Market rallies]]></title>
			<link>https://ex.com/a</link>
			<description>Stocks climbed sharply today.</description>
			<pubDate>Wed, 17 Jun 2026 10:00:00 GMT</pubDate>
		</item>
	</channel></rss>`
	items := parseFeed(xml)
	if len(items) != 1 {
		t.Fatalf("len = %d, want 1", len(items))
	}
	if items[0].Title != "Market rallies" {
		t.Errorf("title = %q", items[0].Title)
	}
	if items[0].Link != "https://ex.com/a" {
		t.Errorf("link = %q", items[0].Link)
	}
	if items[0].Summary != "Stocks climbed sharply today." {
		t.Errorf("summary = %q", items[0].Summary)
	}
	if !strings.Contains(items[0].Published, "17 Jun 2026") {
		t.Errorf("published = %q", items[0].Published)
	}
}

func TestParseFeedAtom(t *testing.T) {
	xml := `<feed>
		<entry>
			<title>Atom Title</title>
			<link href="https://ex.com/b" rel="alternate"/>
			<summary>Atom summary text.</summary>
			<published>2026-06-17T10:00:00Z</published>
		</entry>
	</feed>`
	items := parseFeed(xml)
	if len(items) != 1 {
		t.Fatalf("len = %d, want 1", len(items))
	}
	if items[0].Link != "https://ex.com/b" {
		t.Errorf("link = %q", items[0].Link)
	}
	if items[0].Summary != "Atom summary text." {
		t.Errorf("summary = %q", items[0].Summary)
	}
	if items[0].Published != "2026-06-17T10:00:00Z" {
		t.Errorf("published = %q", items[0].Published)
	}
}

func TestParseFeedContentFallback(t *testing.T) {
	xml := `<feed><entry><title>T</title><content>From content tag.</content></entry></feed>`
	if got := parseFeed(xml)[0].Summary; got != "From content tag." {
		t.Errorf("summary = %q", got)
	}
}

func TestParseFeedEmpty(t *testing.T) {
	if items := parseFeed("<rss><channel></channel></rss>"); len(items) != 0 {
		t.Errorf("len = %d, want 0", len(items))
	}
}

func TestFirstNonEmpty(t *testing.T) {
	if got := firstNonEmpty("", "", "x", "y"); got != "x" {
		t.Errorf("got %q, want x", got)
	}
	if got := firstNonEmpty("", ""); got != "" {
		t.Errorf("got %q, want empty", got)
	}
}
