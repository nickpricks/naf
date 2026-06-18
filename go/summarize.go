package main

import (
	"regexp"
	"sort"
	"strings"
)

// stopWords are common words ignored when scoring sentences.
var stopWords = toSet(strings.Fields(
	"a an the and or but if then else for of to in on at by with from as is are was were " +
		"be been being this that these those it its he she they them his her their our your my " +
		"we you i not no do does did has have had will would can could should may might must " +
		"about into over under than too very just also more most some such only own same so " +
		"up out off down s t re ve ll d m"))

var (
	sentenceRe = regexp.MustCompile(`[^.!?]+[.!?]+|[^.!?]+$`)
	wordRe     = regexp.MustCompile(`[a-z0-9]+`)
)

// summary is the extractive result: a TLDR line plus key bullets.
type summary struct {
	TLDR    string
	Bullets []string
}

// toSet builds a set from a slice.
func toSet(words []string) map[string]bool {
	m := make(map[string]bool, len(words))
	for _, w := range words {
		m[w] = true
	}
	return m
}

// splitSentences breaks prose into sentences.
func splitSentences(text string) []string {
	text = wsRe.ReplaceAllString(text, " ")
	var out []string
	for _, s := range sentenceRe.FindAllString(text, -1) {
		if s = strings.TrimSpace(s); s != "" {
			out = append(out, s)
		}
	}
	return out
}

// tokenize returns lowercase significant words (no stop words, len > 2).
func tokenize(s string) []string {
	var out []string
	for _, w := range wordRe.FindAllString(strings.ToLower(s), -1) {
		if len(w) > 2 && !stopWords[w] {
			out = append(out, w)
		}
	}
	return out
}

// buildFrequencies counts significant words across all sentences.
func buildFrequencies(sentences []string) map[string]int {
	freq := make(map[string]int)
	for _, s := range sentences {
		for _, w := range tokenize(s) {
			freq[w]++
		}
	}
	return freq
}

// scoreSentence computes a normalized TF score with position/length heuristics.
func scoreSentence(sentence string, freq map[string]int, index, total int) float64 {
	words := tokenize(sentence)
	if len(words) < 4 || len(words) > 60 {
		return 0
	}
	var score float64
	for _, w := range words {
		score += float64(freq[w])
	}
	score /= float64(len(words))
	if float64(index) < float64(total)*0.2 {
		score *= 1.25
	}
	return score
}

// ranked pairs a sentence with its score and original position.
type ranked struct {
	sentence string
	index    int
	score    float64
}

// summarize produces a TLDR + N key bullets via extractive ranking.
func summarize(text string, bullets int) summary {
	sentences := splitSentences(text)
	if len(sentences) == 0 {
		return summary{}
	}
	freq := buildFrequencies(sentences)

	scored := make([]ranked, len(sentences))
	for i, s := range sentences {
		scored[i] = ranked{s, i, scoreSentence(s, freq, i, len(sentences))}
	}
	sort.SliceStable(scored, func(a, b int) bool { return scored[a].score > scored[b].score })

	tldr := scored[0].sentence

	var picked []ranked
	for _, r := range scored {
		if r.sentence == tldr {
			continue
		}
		picked = append(picked, r)
		if len(picked) >= bullets {
			break
		}
	}
	sort.SliceStable(picked, func(a, b int) bool { return picked[a].index < picked[b].index })

	out := make([]string, len(picked))
	for i, r := range picked {
		out[i] = r.sentence
	}
	return summary{TLDR: tldr, Bullets: out}
}
