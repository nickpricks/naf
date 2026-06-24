'use strict';

/**
 * @file Tests for lib/feed orchestration. The pure path (feedText) is tested
 * directly; the networked path is checked only for graceful error handling
 * against an unreachable host (no real fetch).
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { feed, feedContent, looksLikeHtml } = require('../lib/feed');

test('feedContent: summarizes raw text without network', () => {
  const text = 'Solar power set a record this year as panel costs fell sharply across markets. ' +
    'Analysts credit government incentives for the rapid growth in installed capacity. ' +
    'Critics warn that storage and grid intermittency remain unresolved bottlenecks today.';
  const r = feedContent(text, { bullets: 2 });
  assert.ok(r.tldr.length > 0);
  assert.equal(r.bullets.length, 2);
  assert.equal(r.title, ''); // plain text has no title
});

test('looksLikeHtml: distinguishes HTML from plain text', () => {
  assert.equal(looksLikeHtml('<html><body><p>hi there friend</p></body></html>'), true);
  assert.equal(looksLikeHtml('just a sentence with no tags at all'), false);
});

test('feedContent: extracts title + body when given HTML', () => {
  const html = '<title>Saved Article</title><body>' +
    '<p>This saved page has more than six words of real content to summarize.</p></body>';
  const r = feedContent(html, { bullets: 1 });
  assert.equal(r.title, 'Saved Article');
  assert.match(r.tldr, /real content/);
});

test('feed: returns a single error record for an unreachable URL', async () => {
  const recs = await feed('http://127.0.0.1:1/nope', { mode: 'auto' });
  assert.equal(Array.isArray(recs), true);
  assert.equal(recs.length, 1);
  assert.match(recs[0].error, /Fetch failed/);
});

test('feed: search mode on unreachable search endpoint degrades gracefully', async () => {
  // searchWeb will fail to connect; feed should still resolve to an array.
  const recs = await feed('some query', { mode: 'search' });
  assert.equal(Array.isArray(recs), true);
});
