'use strict';

/**
 * @file Unit tests for lib/output — pure rendering helpers (renderConsole,
 * renderMarkdown). saveResults is I/O and is exercised separately/manually.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderConsole, renderMarkdown } = require('../lib/output');

test('renderConsole: includes title, link, TLDR and bullets', () => {
  const out = renderConsole({
    title: 'My Title', link: 'https://a.com', tldr: 'The gist.', bullets: ['One', 'Two'],
  });
  assert.match(out, /My Title/);
  assert.match(out, /https:\/\/a\.com/);
  assert.match(out, /TLDR: The gist\./);
  assert.match(out, /• One/);
  assert.match(out, /• Two/);
});

test('renderConsole: shows the error when present', () => {
  const out = renderConsole({ link: 'https://a.com', error: 'Paywalled.' });
  assert.match(out, /Paywalled\./);
});

test('renderMarkdown: produces headings, link, TLDR and bullet list', () => {
  const md = renderMarkdown([
    { title: 'Story A', link: 'https://a.com', tldr: 'Gist A.', bullets: ['p1', 'p2'] },
  ]);
  assert.match(md, /^# Feeder digest/m);
  assert.match(md, /## Story A/);
  assert.match(md, /<https:\/\/a\.com>/);
  assert.match(md, /\*\*TLDR:\*\* Gist A\./);
  assert.match(md, /- p1/);
});

test('renderMarkdown: renders error entries as blockquotes', () => {
  const md = renderMarkdown([{ link: 'https://a.com', error: 'Blocked.' }]);
  assert.match(md, /> .*Blocked\./);
});

test('renderMarkdown: falls back to link or Untitled for the heading', () => {
  assert.match(renderMarkdown([{ link: 'https://a.com', tldr: 't', bullets: [] }]), /## https:\/\/a\.com/);
  assert.match(renderMarkdown([{ tldr: 't', bullets: [] }]), /## Untitled/);
});
