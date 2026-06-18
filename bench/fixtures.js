'use strict';

/**
 * @file Deterministic benchmark fixtures. The Go benchmarks build inputs of the
 * same dimensions (see go/*_test.go) so results are comparable across cores.
 * @module bench/fixtures
 */

/** Number of paragraphs in the synthetic article. @constant {number} */
const ARTICLE_PARAGRAPHS = 200;

/** Number of items in the synthetic feed. @constant {number} */
const FEED_ITEMS = 100;

/** A pool of words to vary sentence content for the summarizer. @constant {string[]} */
const WORDS = (
  'solar energy storage grid policy market growth costs panels battery demand ' +
  'analysts government incentives capacity intermittency record industry investment ' +
  'prices renewable adoption technology forecast supply utilities emissions transition'
).split(/\s+/);

/**
 * Build a sentence of `n` pseudo-random-but-deterministic words seeded by `i`.
 * @param {number} i - Seed (paragraph index).
 * @param {number} n - Word count.
 * @returns {string} A sentence ending in a period.
 */
function sentence(i, n) {
  const words = [];
  for (let k = 0; k < n; k++) words.push(WORDS[(i * 7 + k * 3) % WORDS.length]);
  const s = words.join(' ');
  return s.charAt(0).toUpperCase() + s.slice(1) + '.';
}

/**
 * Build an HTML document with {@link ARTICLE_PARAGRAPHS} paragraphs plus noise
 * (nav/script/style) for the extractor to strip.
 * @returns {string} HTML source.
 */
function buildArticleHtml() {
  const parts = ['<html><head><title>Benchmark Article</title>',
    '<style>.x{color:red}</style></head><body>',
    '<nav>home about contact subscribe login menu</nav>',
    '<script>var tracker = "ignore this entirely";</script>'];
  for (let i = 0; i < ARTICLE_PARAGRAPHS; i++) parts.push(`<p>${sentence(i, 18)}</p>`);
  parts.push('<footer>copyright 2026 all rights reserved</footer></body></html>');
  return parts.join('\n');
}

/**
 * Build an RSS feed with {@link FEED_ITEMS} items.
 * @returns {string} RSS XML.
 */
function buildFeedXml() {
  const parts = ['<?xml version="1.0"?><rss version="2.0"><channel>'];
  for (let i = 0; i < FEED_ITEMS; i++) {
    parts.push(
      `<item><title><![CDATA[Story ${i}]]></title>` +
      `<link>https://example.com/story/${i}</link>` +
      `<description>${sentence(i, 20)}</description>` +
      `<pubDate>Wed, 17 Jun 2026 10:${String(i % 60).padStart(2, '0')}:00 GMT</pubDate></item>`
    );
  }
  parts.push('</channel></rss>');
  return parts.join('\n');
}

/**
 * Build a plain-text body of {@link ARTICLE_PARAGRAPHS} sentences for the
 * summarizer.
 * @returns {string} Article text.
 */
function buildArticleText() {
  const out = [];
  for (let i = 0; i < ARTICLE_PARAGRAPHS; i++) out.push(sentence(i, 18));
  return out.join(' ');
}

module.exports = {
  ARTICLE_PARAGRAPHS, FEED_ITEMS,
  buildArticleHtml, buildFeedXml, buildArticleText, sentence,
};
