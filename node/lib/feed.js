'use strict';

/**
 * @file Orchestration core — turns one input (URL / feed / search term) into
 * summarized result records. Shared by the CLI, the web server, and (later)
 * the Electron shell. No console/fs side effects: diagnostics go through an
 * optional `onDebug` callback so the caller decides how to surface them.
 * @module lib/feed
 */

const { fetchText, looksLikeFeed } = require('./fetch');
const { extractArticle } = require('./extract');
const { parseFeed } = require('./rss');
const { searchWeb } = require('./search');
const { summarize } = require('./summarize');
const { isUrl, blockReason } = require('./cli');

/** @typedef {import('./output').ResultRecord} ResultRecord */

/**
 * Options controlling a feed run.
 * @typedef {object} FeedOptions
 * @property {('auto'|'search'|'rss')} [mode='auto'] - How to treat the input.
 * @property {number} [bullets=5] - Key bullets per article.
 * @property {number} [limit=5] - Max items/results per input.
 * @property {(info:DebugInfo)=>void} [onDebug] - Optional diagnostics sink.
 */

/**
 * Diagnostics passed to `onDebug` for one fetched page.
 * @typedef {object} DebugInfo
 * @property {number} status - HTTP status.
 * @property {string} contentType - Response content type.
 * @property {number} bytes - Response body length.
 * @property {string} title - Extracted title.
 * @property {string} text - Extracted body text.
 */

/**
 * Normalize caller options to a complete, defaulted object.
 * @param {FeedOptions} [opts]
 * @returns {Required<Pick<FeedOptions,'mode'|'bullets'|'limit'>> & {onDebug:?Function}}
 */
function withDefaults(opts = {}) {
  return {
    mode: opts.mode || 'auto',
    bullets: opts.bullets || 5,
    limit: opts.limit || 5,
    onDebug: typeof opts.onDebug === 'function' ? opts.onDebug : null,
  };
}

/**
 * Emit diagnostics for a fetched page if a sink is provided.
 * @param {?Function} onDebug - The diagnostics callback (or null).
 * @param {{status:number, contentType:string, body:string}} res - Fetch result.
 * @param {{title:string, text:string}} art - Extracted article.
 * @returns {void}
 */
function emitDebug(onDebug, res, art) {
  if (!onDebug) return;
  onDebug({
    status: res.status, contentType: res.contentType, bytes: res.body.length,
    title: art.title, text: art.text,
  });
}

/**
 * Fetch a single article URL and summarize it.
 * @param {string} url - The article URL.
 * @param {object} o - Normalized options.
 * @returns {Promise<ResultRecord>} A summarized result (or error record).
 */
async function processArticle(url, o) {
  try {
    const res = await fetchText(url);
    const art = extractArticle(res.body);
    emitDebug(o.onDebug, res, art);
    const blocked = blockReason(res.status, art.text);
    if (blocked) return { link: res.url, title: art.title, error: blocked };
    const { tldr, bullets } = summarize(art.text, { bullets: o.bullets });
    return { link: res.url, title: art.title, tldr, bullets };
  } catch (e) {
    return { link: url, error: `Fetch failed: ${e.message}` };
  }
}

/**
 * Fetch a feed URL and summarize its top items. Prefers each item's full
 * article, falling back to the feed's own summary text on failure.
 * @param {string} url - The feed URL.
 * @param {object} o - Normalized options.
 * @returns {Promise<ResultRecord[]>} One result per processed item.
 */
async function processFeed(url, o) {
  const { body } = await fetchText(url);
  const items = parseFeed(body).slice(0, o.limit);
  const out = [];
  for (const it of items) {
    let result;
    if (it.link && isUrl(it.link)) {
      result = await processArticle(it.link, o);
      if (result.error && it.summary) {
        const s = summarize(it.summary, { bullets: o.bullets });
        result = { link: it.link, title: it.title, ...s };
      }
    } else {
      const s = summarize(it.summary || it.title, { bullets: o.bullets });
      result = { link: it.link, title: it.title, ...s };
    }
    if (it.title && !result.title) result.title = it.title;
    out.push(result);
  }
  return out;
}

/**
 * Run a web search and summarize the top results.
 * @param {string} term - The search query.
 * @param {object} o - Normalized options.
 * @returns {Promise<ResultRecord[]>} One result per search hit.
 */
async function processSearch(term, o) {
  const hits = await searchWeb(term, { limit: o.limit });
  const out = [];
  for (const h of hits) {
    const r = await processArticle(h.link, o);
    if (!r.title) r.title = h.title;
    out.push(r);
  }
  return out;
}

/**
 * Heuristic: does this string look like HTML rather than plain text?
 * @param {string} s - Content to test.
 * @returns {boolean} `true` if common block tags are present.
 */
function looksLikeHtml(s) {
  return /<(?:html|body|article|main|div|p|h1|section)[\s>]/i.test(s);
}

/**
 * Summarize already-obtained content (paste / `--file` / stdin) — no network.
 * Auto-detects HTML (runs it through extraction first) vs. plain text.
 * @param {string} content - Raw article text or saved HTML.
 * @param {FeedOptions} [opts] - Options (uses `bullets`).
 * @returns {ResultRecord} A single summarized result.
 */
function feedContent(content, opts = {}) {
  const o = withDefaults(opts);
  if (looksLikeHtml(content)) {
    const art = extractArticle(content);
    const s = summarize(art.text, { bullets: o.bullets });
    return { title: art.title, tldr: s.tldr, bullets: s.bullets };
  }
  const s = summarize(content, { bullets: o.bullets });
  return { title: '', tldr: s.tldr, bullets: s.bullets };
}

/**
 * Process one input (search / feed / article) into result records. URLs are
 * auto-detected as feed vs. article unless `mode` forces it.
 * @param {string} input - A URL, feed URL, or search term.
 * @param {FeedOptions} [opts] - Run options.
 * @returns {Promise<ResultRecord[]>} The result records for this input.
 */
async function feed(input, opts = {}) {
  const o = withDefaults(opts);
  try {
    if (o.mode === 'search' || !isUrl(input)) return await processSearch(input, o);
    if (o.mode === 'rss') return await processFeed(input, o);
    // Auto-detect feed vs. article.
    const res = await fetchText(input);
    if (looksLikeFeed(res.contentType, res.body)) return await processFeed(input, o);
    const art = extractArticle(res.body);
    emitDebug(o.onDebug, res, art);
    const blocked = blockReason(res.status, art.text);
    if (blocked) return [{ link: input, title: art.title, error: blocked }];
    const s = summarize(art.text, { bullets: o.bullets });
    return [{ link: input, title: art.title, ...s }];
  } catch (e) {
    return [{ link: input, error: `Fetch failed: ${e.message}` }];
  }
}

module.exports = { feed, feedContent, looksLikeHtml, processArticle, processFeed, processSearch };
