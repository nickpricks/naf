package main

import (
	"net/url"
	"regexp"
	"strings"
	"time"
)

// searchHit is one web-search result.
type searchHit struct {
	Title string
	Link  string
}

var resultLinkRe = regexp.MustCompile(`(?is)<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>(.*?)</a>`)

// unwrapDuckLink resolves DuckDuckGo's /l/?uddg= redirect wrapper.
func unwrapDuckLink(href string) string {
	if u, err := url.Parse(href); err == nil {
		if q := u.Query().Get("uddg"); q != "" {
			return q
		}
	}
	if strings.HasPrefix(href, "//") {
		return "https:" + href
	}
	return href
}

// searchWeb queries the DuckDuckGo HTML endpoint and returns top result links.
func searchWeb(term string, limit int) ([]searchHit, error) {
	q := "https://html.duckduckgo.com/html/?q=" + url.QueryEscape(term)
	res, err := fetchText(q, 15*time.Second)
	if err != nil {
		return nil, err
	}
	var hits []searchHit
	for _, m := range resultLinkRe.FindAllStringSubmatch(res.Body, -1) {
		if len(hits) >= limit {
			break
		}
		link := unwrapDuckLink(stripTags(m[1]))
		if strings.HasPrefix(link, "http") {
			hits = append(hits, searchHit{Title: stripTags(m[2]), Link: link})
		}
	}
	return hits, nil
}
