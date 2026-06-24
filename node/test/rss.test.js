'use strict';

/**
 * @file Unit tests for lib/rss — feed parsing.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseFeed } = require('../lib/rss');

test('parseFeed: RSS 2.0 with CDATA title and pubDate', () => {
  const xml = `<?xml version="1.0"?><rss><channel>
    <item>
      <title><![CDATA[Market rallies]]></title>
      <link>https://ex.com/a</link>
      <description>Stocks climbed sharply today.</description>
      <pubDate>Wed, 17 Jun 2026 10:00:00 GMT</pubDate>
    </item>
  </channel></rss>`;
  const items = parseFeed(xml);
  assert.equal(items.length, 1);
  assert.equal(items[0].title, 'Market rallies');
  assert.equal(items[0].link, 'https://ex.com/a');
  assert.equal(items[0].summary, 'Stocks climbed sharply today.');
  assert.match(items[0].published, /17 Jun 2026/);
});

test('parseFeed: Atom entry uses href link, summary, and published', () => {
  const xml = `<feed>
    <entry>
      <title>Atom Title</title>
      <link href="https://ex.com/b" rel="alternate"/>
      <summary>Atom summary text.</summary>
      <published>2026-06-17T10:00:00Z</published>
    </entry>
  </feed>`;
  const items = parseFeed(xml);
  assert.equal(items.length, 1);
  assert.equal(items[0].link, 'https://ex.com/b');
  assert.equal(items[0].summary, 'Atom summary text.');
  assert.equal(items[0].published, '2026-06-17T10:00:00Z');
});

test('parseFeed: multiple items and stable reuse (global regex reset)', () => {
  const xml = `<rss><channel>
    <item><title>One</title><link>https://ex.com/1</link></item>
    <item><title>Two</title><link>https://ex.com/2</link></item>
  </channel></rss>`;
  const first = parseFeed(xml);
  const second = parseFeed(xml); // must return the same count on reuse
  assert.equal(first.length, 2);
  assert.equal(second.length, 2);
  assert.deepEqual(first.map((i) => i.title), ['One', 'Two']);
});

test('parseFeed: empty feed yields no items', () => {
  assert.deepEqual(parseFeed('<rss><channel></channel></rss>'), []);
});
