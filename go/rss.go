package main

import (
	"regexp"
	"strings"
)

// feedItem is one entry from an RSS/Atom feed.
type feedItem struct {
	Title     string
	Link      string
	Summary   string
	Published string
}

var (
	itemRe     = regexp.MustCompile(`(?is)<(item|entry)[\s>](.*?)</(?:item|entry)>`)
	cdataRe    = regexp.MustCompile(`(?is)<!\[CDATA\[(.*?)\]\]>`)
	rssLinkRe  = regexp.MustCompile(`(?is)<link[^>]*>(.*?)</link>`)
	atomLinkRe = regexp.MustCompile(`(?is)<link[^>]*href=["']([^"']+)["'][^>]*>`)
)

// tagText returns the cleaned inner text of the first <tag> in chunk.
func tagText(chunk, tag string) string {
	re := regexp.MustCompile(`(?is)<` + tag + `[^>]*>(.*?)</` + tag + `>`)
	m := re.FindStringSubmatch(chunk)
	if m == nil {
		return ""
	}
	v := cdataRe.ReplaceAllString(m[1], "$1")
	return stripTags(v)
}

// tagLink extracts a link (RSS <link>text or Atom href attribute).
func tagLink(chunk string) string {
	if m := rssLinkRe.FindStringSubmatch(chunk); m != nil && strings.TrimSpace(m[1]) != "" {
		return clean(m[1])
	}
	if m := atomLinkRe.FindStringSubmatch(chunk); m != nil {
		return m[1]
	}
	return ""
}

// firstNonEmpty returns the first non-empty string.
func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if v != "" {
			return v
		}
	}
	return ""
}

// parseFeed extracts items from an RSS/Atom feed's XML.
func parseFeed(xml string) []feedItem {
	var items []feedItem
	for _, m := range itemRe.FindAllStringSubmatch(xml, -1) {
		chunk := m[2]
		items = append(items, feedItem{
			Title:     tagText(chunk, "title"),
			Link:      tagLink(chunk),
			Summary:   firstNonEmpty(tagText(chunk, "description"), tagText(chunk, "summary"), tagText(chunk, "content")),
			Published: firstNonEmpty(tagText(chunk, "pubDate"), tagText(chunk, "updated"), tagText(chunk, "published")),
		})
	}
	return items
}
