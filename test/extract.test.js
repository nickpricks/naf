'use strict';

/**
 * @file Unit tests for lib/extract — pure HTML -> text helpers.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  decodeEntities, clean, extractTitle, extractParagraphs, extractArticle, looksBlocked,
} = require('../lib/extract');

test('decodeEntities: named, numeric, and hex escapes', () => {
  assert.equal(decodeEntities('Tom &amp; Jerry'), 'Tom & Jerry');
  assert.equal(decodeEntities('5 &lt; 6 &gt; 4'), '5 < 6 > 4');
  assert.equal(decodeEntities('caf&#233;'), 'café');
  assert.equal(decodeEntities('&#x2014;'), '—');
  assert.equal(decodeEntities('&unknownentity;'), '&unknownentity;'); // left intact
});

test('clean: collapses whitespace and trims', () => {
  assert.equal(clean('  a\n\t  b   c '), 'a b c');
  assert.equal(clean(''), '');
});

test('extractTitle: prefers <title>, falls back to <h1>', () => {
  assert.equal(extractTitle('<title>Hello &amp; Hi</title>'), 'Hello & Hi');
  assert.equal(extractTitle('<body><h1>Fallback <b>Heading</b></h1></body>'), 'Fallback Heading');
  assert.equal(extractTitle('<p>no title here</p>'), '');
});

test('extractParagraphs: keeps long <p>, drops short ones and noise', () => {
  const html = `<nav>menu home about us</nav>
    <p>Short one.</p>
    <p>This paragraph has clearly more than six words in it.</p>
    <script>var x = "ignore me entirely please";</script>`;
  const text = extractParagraphs(html);
  assert.ok(text.includes('more than six words'));
  assert.ok(!text.includes('Short one'));
  assert.ok(!text.includes('ignore me'));
  assert.ok(!text.includes('menu home about'));
});

test('extractArticle: returns title and body', () => {
  const art = extractArticle('<title>T</title><p>One two three four five six seven.</p>');
  assert.equal(art.title, 'T');
  assert.ok(art.text.includes('seven'));
});

test('looksBlocked: detects walls and thin content', () => {
  assert.equal(looksBlocked(''), true);
  assert.equal(looksBlocked('too short'), true);
  assert.equal(looksBlocked('Please enable JavaScript and disable any ad blocker to continue reading this'), true);
  assert.equal(looksBlocked('Subscribe to continue reading the rest of this very important article right now'), true);
  const real = ('This is a sufficiently long body of genuine article text that should pass the ' +
    'minimum-length gate cleanly because it comfortably exceeds two hundred characters of real ' +
    'prose without tripping any of the paywall or bot-wall phrase patterns at all.');
  assert.ok(real.length >= 200);
  assert.equal(looksBlocked(real), false);
});
