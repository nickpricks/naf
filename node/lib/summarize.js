'use strict';

/**
 * @file Heuristic extractive summarizer (no API, no libs).
 * Ranks sentences by term-frequency of significant words, with position and
 * length boosts, then returns a TLDR + key bullets.
 * @module lib/summarize
 */

/**
 * The summarizer output.
 * @typedef {object} Summary
 * @property {string} tldr - The single highest-scoring sentence.
 * @property {string[]} bullets - Next-best sentences, in reading order.
 */

/**
 * A sentence paired with its rank metadata (internal to {@link summarize}).
 * @typedef {object} ScoredSentence
 * @property {string} s - The sentence text.
 * @property {number} i - Original index in the document.
 * @property {number} score - Computed importance score.
 */

/**
 * Very common words ignored when scoring (a small English stop-word list).
 * @constant {Set<string>}
 */
const STOP = new Set(
  ('a an the and or but if then else for of to in on at by with from as is are was were ' +
   'be been being this that these those it its he she they them his her their our your my ' +
   'we you i not no do does did has have had will would can could should may might must ' +
   'about into over under than too very just also more most some such only own same so ' +
   'up out off down out s t re ve ll d m').split(/\s+/)
);

/**
 * Minimum significant-word count for a sentence to be eligible for scoring.
 * @constant {number}
 */
const MIN_WORDS = 4;

/**
 * Maximum significant-word count before a sentence is rejected as too long.
 * @constant {number}
 */
const MAX_WORDS = 60;

/**
 * Fraction of the document treated as "early"; sentences in this leading
 * portion get a score boost since intros often carry the gist.
 * @constant {number}
 */
const EARLY_FRACTION = 0.2;

/**
 * Multiplier applied to the score of early sentences.
 * @constant {number}
 */
const EARLY_BOOST = 1.25;

/**
 * Split text into sentences (naive but robust enough for prose).
 * @param {string} text - The body text.
 * @returns {string[]} Sentence strings (may include surrounding whitespace).
 */
function splitSentences(text) {
  return text
    .replace(/\s+/g, ' ')
    .match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g) || [];
}

/**
 * Tokenize a string into lowercase significant words (len > 2, non stop-word).
 * @param {string} s - Text to tokenize.
 * @returns {string[]} The significant tokens.
 */
function tokenize(s) {
  return (s.toLowerCase().match(/[a-z0-9]+/g) || []).filter(
    (w) => w.length > 2 && !STOP.has(w)
  );
}

/**
 * Build a word-frequency map over the whole document.
 * @param {string[]} sentences - All sentences in the document.
 * @returns {Map<string, number>} Token -> occurrence count.
 */
function buildFrequencies(sentences) {
  const freq = new Map();
  for (const s of sentences) {
    for (const w of tokenize(s)) freq.set(w, (freq.get(w) || 0) + 1);
  }
  return freq;
}

/**
 * Score one sentence using normalized term frequency plus a position boost.
 * Sentences that are too short or too long score 0.
 * @param {string} sentence - The sentence to score.
 * @param {Map<string,number>} freq - Document-wide token frequencies.
 * @param {number} index - The sentence's position in the document.
 * @param {number} total - Total number of sentences.
 * @returns {number} The importance score (higher is more important).
 */
function scoreSentence(sentence, freq, index, total) {
  const words = tokenize(sentence);
  if (words.length < MIN_WORDS || words.length > MAX_WORDS) return 0;
  let score = 0;
  for (const w of words) score += freq.get(w) || 0;
  score /= words.length; // normalize by length (avoid long-sentence bias)
  if (index < total * EARLY_FRACTION) score *= EARLY_BOOST;
  return score;
}

/**
 * Summarize text into a TLDR line and key bullet points using extractive
 * ranking (selects existing sentences; does not rephrase).
 * @param {string} text - Article body.
 * @param {object} [opts={}] - Options.
 * @param {number} [opts.bullets=5] - Number of key bullets to return.
 * @returns {Summary} The TLDR and supporting bullets.
 */
function summarize(text, opts = {}) {
  const { bullets = 5 } = opts;
  const sentences = splitSentences(text).map((s) => s.trim()).filter(Boolean);
  if (!sentences.length) return { tldr: '', bullets: [] };

  const freq = buildFrequencies(sentences);
  /** @type {ScoredSentence[]} */
  const ranked = sentences
    .map((s, i) => ({ s, i, score: scoreSentence(s, freq, i, sentences.length) }))
    .sort((a, b) => b.score - a.score);

  const tldr = ranked[0] ? ranked[0].s : '';

  // Pick top-N (excluding the TLDR sentence) and restore reading order.
  const picked = ranked
    .filter((r) => r.s !== tldr)
    .slice(0, bullets)
    .sort((a, b) => a.i - b.i)
    .map((r) => r.s);

  return { tldr, bullets: picked };
}

module.exports = { summarize, splitSentences, tokenize, scoreSentence, buildFrequencies };
