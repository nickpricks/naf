package main

import "testing"

func TestUnwrapDuckLink(t *testing.T) {
	cases := []struct{ in, want string }{
		{"//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Fpost&rut=abc", "https://example.com/post"},
		{"//example.com/x", "https://example.com/x"},
		{"https://example.com/y", "https://example.com/y"},
	}
	for _, c := range cases {
		if got := unwrapDuckLink(c.in); got != c.want {
			t.Errorf("unwrapDuckLink(%q) = %q, want %q", c.in, got, c.want)
		}
	}
}
