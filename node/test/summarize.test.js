'use strict';

/**
 * @file Unit tests for lib/summarize — extractive summarization.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  summarize, splitSentences, tokenize, scoreSentence, buildFrequencies,
} = require('../lib/summarize');

test('splitSentences: splits on terminal punctuation', () => {
  const s = splitSentences('First sentence. Second one! A third?');
  assert.equal(s.length, 3);
});

test('tokenize: lowercases, drops stop words and short tokens', () => {
  const toks = tokenize('The Quick brown FOX is a go');
  assert.deepEqual(toks, ['quick', 'brown', 'fox']); // 'the','is','a','go'(2? no len3 but stop? 'go' len2) removed
});

test('buildFrequencies: counts significant words across sentences', () => {
  const freq = buildFrequencies(['solar power rising', 'solar power again']);
  assert.equal(freq.get('solar'), 2);
  assert.equal(freq.get('power'), 2);
  assert.equal(freq.get('rising'), 1);
});

test('scoreSentence: rejects too-short and too-long sentences', () => {
  const freq = new Map([['alpha', 3], ['beta', 2]]);
  assert.equal(scoreSentence('alpha beta', freq, 5, 10), 0); // < 4 significant words
  const longWords = Array.from({ length: 70 }, (_, i) => `word${i}`).join(' ');
  assert.equal(scoreSentence(longWords, freq, 5, 10), 0); // > 60 words
});

test('scoreSentence: early-position boost increases score', () => {
  const freq = buildFrequencies(['alpha beta gamma delta epsilon']);
  const early = scoreSentence('alpha beta gamma delta', freq, 0, 100);
  const late = scoreSentence('alpha beta gamma delta', freq, 90, 100);
  assert.ok(early > late);
});

test('summarize: returns the most salient sentence as TLDR + ordered bullets', () => {
  const text =
    'Solar energy reached a record high this year, supplying a large share of global electricity. ' +
    'Analysts say falling panel costs and government incentives drove the rapid growth. ' +
    'Critics warn that grid storage and intermittency remain serious bottlenecks. ' +
    'The industry added more capacity this year than in the prior three years combined.';
  const { tldr, bullets } = summarize(text, { bullets: 2 });
  assert.ok(tldr.length > 0);
  assert.equal(bullets.length, 2);
  assert.ok(!bullets.includes(tldr)); // TLDR is not duplicated in bullets
});

test('summarize: empty input yields empty result', () => {
  assert.deepEqual(summarize(''), { tldr: '', bullets: [] });
});

test('summarize: bullets preserve original reading order', () => {
  const text =
    'Apple announced strong quarterly revenue growth across every product category. ' +
    'The company highlighted services revenue as a key growth driver this period. ' +
    'Management guided cautiously on the next quarter citing supply constraints. ' +
    'Investors reacted positively to the services revenue growth figures overall.';
  const { bullets } = summarize(text, { bullets: 3 });
  const idx = bullets.map((b) => text.indexOf(b));
  const sorted = [...idx].sort((a, b) => a - b);
  assert.deepEqual(idx, sorted);
});
