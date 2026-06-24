'use strict';

/**
 * @file Lightweight HTML -> readable text extraction (a tiny "readability").
 * Regex-based, no third-party libs. Good enough for TLDR summarization.
 * @module lib/extract
 */

/**
 * An extracted article.
 * @typedef {object} Article
 * @property {string} title - Document title (or '' if none found).
 * @property {string} text - Main body text, paragraphs joined by blank lines.
 */

/**
 * Tags whose entire content (open tag .. close tag) is discarded before
 * extraction, because they hold chrome/boilerplate rather than article text.
 * @constant {string[]}
 */
const STRIP_BLOCKS = [
  'script', 'style', 'noscript', 'svg', 'head', 'nav',
  'header', 'footer', 'aside', 'form', 'button', 'iframe',
];

/**
 * Minimum number of words a `<p>` must contain to be treated as real prose
 * (filters out captions, bylines, and UI labels).
 * @constant {number}
 */
const MIN_PARAGRAPH_WORDS = 6;

/**
 * Phrases that signal a paywall, bot-wall, or JS-gated stub rather than real
 * article content. Matched case-insensitively against the extracted text.
 * @constant {RegExp}
 */
const BLOCK_RE =
  /(enable\s+javascript|enable\s+js|disable\s+(?:any\s+)?ad\s*-?\s*blocker|verify\s+you\s+are\s+human|are\s+you\s+a\s+robot|access\s+to\s+this\s+page\s+has\s+been\s+denied|subscribe\s+to\s+(?:continue|read)|complete\s+the\s+captcha|press\s+&\s+hold)/i;

/**
 * Below this character count, extracted text is treated as too thin to be a
 * real article (likely a paywall/JS stub).
 * @constant {number}
 */
const MIN_ARTICLE_CHARS = 200;

/**
 * Named HTML entities we decode (beyond numeric `&#...;` escapes).
 * @constant {Object<string,string>}
 */
const NAMED_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
  nbsp: ' ', mdash: '—', ndash: '–', hellip: '…',
  rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“',
};

/**
 * Decode the most common HTML entities (numeric, hex, and named).
 * @param {string} s - Raw text possibly containing entities.
 * @returns {string} The decoded text.
 */
function decodeEntities(s) {
  return s
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => (n in NAMED_ENTITIES ? NAMED_ENTITIES[n] : m));
}

/**
 * Collapse runs of whitespace to single spaces and trim the ends.
 * @param {string} s - Text to normalize.
 * @returns {string} The cleaned text.
 */
function clean(s) {
  return s.replace(/\s+/g, ' ').trim();
}

/**
 * Pull the document `<title>`, falling back to the first `<h1>`.
 * @param {string} html - Raw HTML source.
 * @returns {string} The decoded, cleaned title (or '' if none).
 */
function extractTitle(html) {
  const t = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (t) return clean(decodeEntities(t[1].replace(/<[^>]+>/g, '')));
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  return h1 ? clean(decodeEntities(h1[1].replace(/<[^>]+>/g, ''))) : '';
}

/**
 * Remove non-content blocks ({@link STRIP_BLOCKS}) and comments from HTML.
 * @param {string} html - Raw HTML source.
 * @returns {string} HTML with boilerplate blocks blanked out.
 */
function stripNoise(html) {
  let out = html;
  for (const tag of STRIP_BLOCKS) {
    out = out.replace(new RegExp(`<${tag}[^>]*>[\\s\\S]*?<\\/${tag}>`, 'gi'), ' ');
  }
  out = out.replace(/<!--[\s\S]*?-->/g, ' ');
  return out;
}

/**
 * Extract readable body text by collecting sufficiently long `<p>` blocks,
 * preserving their document order. Falls back to stripping all tags from the
 * de-noised HTML when no qualifying paragraphs are found.
 * @param {string} html - Raw HTML source.
 * @returns {string} The main body text.
 */
function extractParagraphs(html) {
  const cleaned = stripNoise(html);
  const paras = [];
  const re = /<p[^>]*>([\s\S]*?)<\/p>/gi;
  let m;
  while ((m = re.exec(cleaned)) !== null) {
    const text = clean(decodeEntities(m[1].replace(/<[^>]+>/g, ' ')));
    if (text.split(/\s+/).length >= MIN_PARAGRAPH_WORDS) paras.push(text);
  }
  if (paras.length) return paras.join('\n\n');
  return clean(decodeEntities(cleaned.replace(/<[^>]+>/g, ' ')));
}

/**
 * Detect whether extracted content is actually a paywall / bot-wall / JS stub
 * rather than a real article.
 * @param {string} text - The extracted body text.
 * @returns {boolean} `true` if the page looks blocked or unextractable.
 */
function looksBlocked(text) {
  if (!text || text.length < MIN_ARTICLE_CHARS) return true;
  return BLOCK_RE.test(text);
}

/**
 * Extract an article (title + main text) from an HTML page.
 * @param {string} html - Raw HTML source.
 * @returns {Article} The extracted title and body text.
 */
function extractArticle(html) {
  return { title: extractTitle(html), text: extractParagraphs(html) };
}

module.exports = { extractArticle, extractTitle, extractParagraphs, decodeEntities, clean, looksBlocked };
