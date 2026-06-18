'use strict';

/**
 * @file Additional edge-case tests across the pure helpers.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { decodeEntities, extractParagraphs, looksBlocked } = require('../lib/extract');
const { parseFeed } = require('../lib/rss');
const { unwrapDuckLink } = require('../lib/search');
const { summarize, tokenize } = require('../lib/summarize');
const { parseArgs } = require('../lib/cli');
const { renderMarkdown } = require('../lib/output');

// --- extract -----------------------------------------------------------------

test('decodeEntities: handles apostrophe and smart quotes', () => {
  assert.equal(decodeEntities('it&apos;s &ldquo;quoted&rdquo;'), 'it\'s “quoted”');
});

test('extractParagraphs: falls back to full strip when no <p> tags', () => {
  const html = '<div>This div has more than six words but no paragraph tags at all.</div>';
  const text = extractParagraphs(html);
  assert.ok(text.includes('no paragraph tags'));
});

test('extractParagraphs: strips style blocks and their contents', () => {
  const html = '<style>.x{color:red} body{font-size:10px to ignore here please}</style>' +
    '<p>Real content that should clearly survive the extraction step here.</p>';
  const text = extractParagraphs(html);
  assert.ok(text.includes('Real content'));
  assert.ok(!text.includes('color:red'));
});

test('looksBlocked: captcha and press-and-hold walls', () => {
  assert.equal(looksBlocked('Please complete the captcha to continue to the site now'), true);
  assert.equal(looksBlocked('Press & Hold to confirm you are a human (and not a bot)'), true);
});

// --- rss ----------------------------------------------------------------------

test('parseFeed: item with no link still parses title/summary', () => {
  const xml = '<rss><channel><item><title>No Link</title>' +
    '<description>Body text here.</description></item></channel></rss>';
  const items = parseFeed(xml);
  assert.equal(items[0].link, '');
  assert.equal(items[0].title, 'No Link');
});

test('parseFeed: content tag used when description/summary absent', () => {
  const xml = '<feed><entry><title>T</title><content>From content tag.</content></entry></feed>';
  assert.equal(parseFeed(xml)[0].summary, 'From content tag.');
});

// --- search -------------------------------------------------------------------

test('unwrapDuckLink: returns href unchanged when no uddg and not protocol-relative', () => {
  assert.equal(unwrapDuckLink('https://example.com/a?b=c'), 'https://example.com/a?b=c');
});

// --- summarize ----------------------------------------------------------------

test('tokenize: empty and punctuation-only strings yield no tokens', () => {
  assert.deepEqual(tokenize(''), []);
  assert.deepEqual(tokenize('!!! ... ???'), []);
});

test('summarize: fewer sentences than requested bullets is handled', () => {
  const text = 'Only one real sentence exists in this short body of text here.';
  const { tldr, bullets } = summarize(text, { bullets: 5 });
  assert.ok(tldr.length > 0);
  assert.ok(bullets.length <= 1);
});

test('summarize: default bullets is 5 when unspecified', () => {
  const text = Array.from({ length: 12 }, (_, i) =>
    `Sentence number ${i} talks about solar energy growth and storage costs today.`).join(' ');
  const { bullets } = summarize(text);
  assert.equal(bullets.length, 5);
});

// --- cli ----------------------------------------------------------------------

test('parseArgs: multiple positional inputs are all collected', () => {
  const { inputs } = parseArgs(['https://a.com', 'https://b.com', 'search term'], '.');
  assert.deepEqual(inputs, ['https://a.com', 'https://b.com', 'search term']);
});

test('parseArgs: --out with no following value leaves out as null', () => {
  const { flags } = parseArgs(['x', '--out'], '.');
  assert.equal(flags.out, null);
});

// --- output -------------------------------------------------------------------

test('renderMarkdown: multiple results each get a heading', () => {
  const md = renderMarkdown([
    { title: 'A', link: 'https://a.com', tldr: 'ta', bullets: [] },
    { title: 'B', link: 'https://b.com', tldr: 'tb', bullets: [] },
  ]);
  assert.match(md, /## A/);
  assert.match(md, /## B/);
});
