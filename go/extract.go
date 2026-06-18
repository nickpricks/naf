package main

import (
	"html"
	"regexp"
	"strings"
)

// stripBlocks are tags whose entire contents are dropped before extraction.
var stripBlocks = []string{
	"script", "style", "noscript", "svg", "head", "nav",
	"header", "footer", "aside", "form", "button", "iframe",
}

var (
	tagRe       = regexp.MustCompile(`(?is)<[^>]+>`)
	wsRe        = regexp.MustCompile(`\s+`)
	commentRe   = regexp.MustCompile(`(?s)<!--.*?-->`)
	titleRe     = regexp.MustCompile(`(?is)<title[^>]*>(.*?)</title>`)
	h1Re        = regexp.MustCompile(`(?is)<h1[^>]*>(.*?)</h1>`)
	paragraphRe = regexp.MustCompile(`(?is)<p[^>]*>(.*?)</p>`)
)

// article is an extracted page: a title and its main body text.
type article struct {
	Title string
	Text  string
}

// clean collapses whitespace and trims.
func clean(s string) string {
	return strings.TrimSpace(wsRe.ReplaceAllString(s, " "))
}

// stripTags removes all HTML tags and decodes entities.
func stripTags(s string) string {
	return clean(html.UnescapeString(tagRe.ReplaceAllString(s, " ")))
}

// extractTitle returns the document title (falling back to the first <h1>).
func extractTitle(htmlStr string) string {
	if m := titleRe.FindStringSubmatch(htmlStr); m != nil {
		return stripTags(m[1])
	}
	if m := h1Re.FindStringSubmatch(htmlStr); m != nil {
		return stripTags(m[1])
	}
	return ""
}

// stripNoise removes non-content blocks (scripts, nav, comments, ...).
func stripNoise(htmlStr string) string {
	out := commentRe.ReplaceAllString(htmlStr, " ")
	for _, tag := range stripBlocks {
		re := regexp.MustCompile(`(?is)<` + tag + `[^>]*>.*?</` + tag + `>`)
		out = re.ReplaceAllString(out, " ")
	}
	return out
}

// extractParagraphs pulls readable paragraph text, keeping order.
func extractParagraphs(htmlStr string) string {
	cleaned := stripNoise(htmlStr)
	var paras []string
	for _, m := range paragraphRe.FindAllStringSubmatch(cleaned, -1) {
		t := stripTags(m[1])
		if len(strings.Fields(t)) >= 6 {
			paras = append(paras, t)
		}
	}
	if len(paras) > 0 {
		return strings.Join(paras, "\n\n")
	}
	return stripTags(cleaned) // fallback: whole de-noised page
}

// extractArticle returns the title and main text of an HTML page.
func extractArticle(htmlStr string) article {
	return article{Title: extractTitle(htmlStr), Text: extractParagraphs(htmlStr)}
}
