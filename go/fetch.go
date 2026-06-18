package main

import (
	"context"
	"io"
	"net/http"
	"regexp"
	"strings"
	"time"
)

// userAgent mimics a desktop browser so sites return full content.
const userAgent = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) " +
	"AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"

// fetchResult holds a fetched page's body and metadata.
type fetchResult struct {
	URL         string
	Status      int
	Body        string
	ContentType string
}

var feedHeadRe = regexp.MustCompile(`(?i)<(rss|feed)[\s>]`)

// fetchText GETs a URL (following redirects) and returns its body as a string.
// It applies a timeout and a browser User-Agent.
func fetchText(url string, timeout time.Duration) (fetchResult, error) {
	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return fetchResult{}, err
	}
	req.Header.Set("User-Agent", userAgent)
	req.Header.Set("Accept", "*/*")

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return fetchResult{}, err
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(io.LimitReader(resp.Body, 5<<20)) // cap at 5 MB
	if err != nil {
		return fetchResult{}, err
	}
	return fetchResult{
		URL:         resp.Request.URL.String(),
		Status:      resp.StatusCode,
		Body:        string(body),
		ContentType: resp.Header.Get("Content-Type"),
	}, nil
}

// looksLikeFeed reports whether a payload appears to be RSS/Atom.
func looksLikeFeed(contentType, body string) bool {
	ct := strings.ToLower(contentType)
	if strings.Contains(ct, "rss") || strings.Contains(ct, "atom") || strings.Contains(ct, "xml") {
		return true
	}
	head := body
	if len(head) > 1000 {
		head = head[:1000]
	}
	return feedHeadRe.MatchString(head)
}
