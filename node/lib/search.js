'use strict';

/**
 * @file Web search via the DuckDuckGo HTML endpoint (no API key, no libs).
 * Returns result links that can then be fetched + summarized.
 * @module lib/search
 */

const { fetchText } = require('./fetch');
const { decodeEntities, clean } = require('./extract');

/**
 * A single web-search result.
 * @typedef {object} SearchHit
 * @property {string} title - Result title text.
 * @property {string} link - Absolute http(s) URL of the result.
 * @property {string} snippet - Reserved for a result snippet (currently '').
 */

/**
 * Options accepted by {@link searchWeb}.
 * @typedef {object} SearchOptions
 * @property {number} [limit=5] - Maximum number of results to return.
 */

/**
 * The DuckDuckGo HTML search endpoint (no JS / no API key required).
 * @constant {string}
 */
const SEARCH_ENDPOINT = 'https://html.duckduckgo.com/html/?q=';

/**
 * Matches a DuckDuckGo result anchor: group 1 is the href, group 2 the label.
 * @constant {RegExp}
 */
const RESULT_RE = /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;

/**
 * Resolve DuckDuckGo's redirect wrapper (`/l/?uddg=<encoded>`) to the real URL.
 * @param {string} href - The raw href from a result anchor.
 * @returns {string} The unwrapped, absolute URL.
 */
function unwrapDuckLink(href) {
  const m = href.match(/[?&]uddg=([^&]+)/);
  if (m) return decodeURIComponent(m[1]);
  if (href.startsWith('//')) return 'https:' + href;
  return href;
}

/**
 * Search the web for a term and return the top result links.
 * @param {string} term - Free-text search query.
 * @param {SearchOptions} [opts={}] - Result limit.
 * @returns {Promise<SearchHit[]>} The top results (up to `limit`).
 */
async function searchWeb(term, opts = {}) {
  const { limit = 5 } = opts;
  const url = SEARCH_ENDPOINT + encodeURIComponent(term);
  const { body } = await fetchText(url, { headers: { Accept: 'text/html' } });

  const results = [];
  let m;
  while ((m = RESULT_RE.exec(body)) !== null && results.length < limit) {
    const link = unwrapDuckLink(decodeEntities(m[1]));
    const title = clean(decodeEntities(m[2].replace(/<[^>]+>/g, ' ')));
    if (/^https?:\/\//.test(link)) results.push({ title, link, snippet: '' });
  }
  RESULT_RE.lastIndex = 0; // reset shared global regex for reuse
  return results;
}

module.exports = { searchWeb, unwrapDuckLink };
