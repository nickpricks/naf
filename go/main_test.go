package main

import "testing"

func TestParseArgs(t *testing.T) {
	inputs, o, help := parseArgs([]string{
		"https://a.com", "--search", "--rss", "--quiet", "--no-prompt", "--bullets", "3", "--limit", "8",
	})
	if help {
		t.Error("help should be false")
	}
	if len(inputs) != 1 || inputs[0] != "https://a.com" {
		t.Errorf("inputs = %v", inputs)
	}
	if !o.search || !o.rss || !o.quiet || !o.noPrompt {
		t.Errorf("flags = %+v", o)
	}
	if o.bullets != 3 || o.limit != 8 {
		t.Errorf("bullets=%d limit=%d", o.bullets, o.limit)
	}
}

func TestParseArgsDefaults(t *testing.T) {
	_, o, _ := parseArgs([]string{"search term"})
	if o.bullets != 5 || o.limit != 5 {
		t.Errorf("defaults bullets=%d limit=%d", o.bullets, o.limit)
	}
}

func TestParseArgsHelp(t *testing.T) {
	if _, _, help := parseArgs([]string{"-h"}); !help {
		t.Error("-h should set help")
	}
	if _, _, help := parseArgs([]string{"--help"}); !help {
		t.Error("--help should set help")
	}
}

func TestAtoiDefault(t *testing.T) {
	if got := atoiDefault([]string{"x", "5"}, 1, 9); got != 5 {
		t.Errorf("valid = %d, want 5", got)
	}
	if got := atoiDefault([]string{"x", "bad"}, 1, 9); got != 9 {
		t.Errorf("invalid = %d, want 9", got)
	}
	if got := atoiDefault([]string{"x"}, 1, 9); got != 9 {
		t.Errorf("out of range = %d, want 9", got)
	}
}

func TestIsURL(t *testing.T) {
	cases := map[string]bool{
		"http://a.com":         true,
		"https://a.com":        true,
		"ftp://a.com":          false,
		"just a search term":   false,
	}
	for in, want := range cases {
		if got := isURL(in); got != want {
			t.Errorf("isURL(%q) = %v, want %v", in, got, want)
		}
	}
}
