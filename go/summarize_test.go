package main

import (
	"reflect"
	"strings"
	"testing"
)

func TestSplitSentences(t *testing.T) {
	if got := splitSentences("First sentence. Second one! A third?"); len(got) != 3 {
		t.Errorf("len = %d, want 3 (%v)", len(got), got)
	}
}

func TestTokenize(t *testing.T) {
	got := tokenize("The Quick brown FOX is a go")
	want := []string{"quick", "brown", "fox"}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("tokenize = %v, want %v", got, want)
	}
	if got := tokenize("!!! ... ???"); len(got) != 0 {
		t.Errorf("punctuation tokens = %v, want none", got)
	}
}

func TestBuildFrequencies(t *testing.T) {
	freq := buildFrequencies([]string{"solar power rising", "solar power again"})
	if freq["solar"] != 2 || freq["power"] != 2 || freq["rising"] != 1 {
		t.Errorf("freq = %v", freq)
	}
}

func TestScoreSentence(t *testing.T) {
	freq := map[string]int{"alpha": 3, "beta": 2}
	if s := scoreSentence("alpha beta", freq, 5, 10); s != 0 {
		t.Errorf("too-short score = %v, want 0", s)
	}
	long := make([]string, 70)
	for i := range long {
		long[i] = "wordx"
	}
	if s := scoreSentence(strings.Join(long, " "), freq, 5, 10); s != 0 {
		t.Errorf("too-long score = %v, want 0", s)
	}
}

func TestScoreSentenceEarlyBoost(t *testing.T) {
	freq := buildFrequencies([]string{"alpha beta gamma delta epsilon"})
	early := scoreSentence("alpha beta gamma delta", freq, 0, 100)
	late := scoreSentence("alpha beta gamma delta", freq, 90, 100)
	if !(early > late) {
		t.Errorf("early %v should exceed late %v", early, late)
	}
}

func TestSummarize(t *testing.T) {
	text := "Solar energy reached a record high this year, supplying a large share of global electricity. " +
		"Analysts say falling panel costs and government incentives drove the rapid growth. " +
		"Critics warn that grid storage and intermittency remain serious bottlenecks. " +
		"The industry added more capacity this year than in the prior three years combined."
	s := summarize(text, 2)
	if s.TLDR == "" {
		t.Error("TLDR is empty")
	}
	if len(s.Bullets) != 2 {
		t.Errorf("bullets = %d, want 2", len(s.Bullets))
	}
	for _, b := range s.Bullets {
		if b == s.TLDR {
			t.Error("TLDR duplicated in bullets")
		}
	}
}

func TestSummarizeEmpty(t *testing.T) {
	s := summarize("", 5)
	if s.TLDR != "" || len(s.Bullets) != 0 {
		t.Errorf("empty input = %+v", s)
	}
}
