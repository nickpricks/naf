'use strict';

/**
 * @file HTTP fetching helpers built on Node's global `fetch` (Node 18+).
 * No third-party dependencies.
 * @module lib/fetch
 */

/**
 * The result of {@link fetchText}.
 * @typedef {object} FetchResult
 * @property {string} url - Final URL after any redirects.
 * @property {number} status - HTTP status code.
 * @property {string} body - Response body decoded as text.
 * @property {string} contentType - Value of the `Content-Type` header ('' if absent).
 */

/**
 * Options accepted by {@link fetchText}.
 * @typedef {object} FetchOptions
 * @property {number} [timeoutMs=15000] - Abort the request after this many ms.
 * @property {Object<string,string>} [headers] - Extra request headers (merged over defaults).
 */

/**
 * Desktop-browser User-Agent string. Many sites gate or trim content for
 * unknown agents, so we present a common Chrome UA by default.
 * @constant {string}
 */
const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ' +
  'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

/**
 * Matches the opening tag of an RSS or Atom document near the top of a payload.
 * Used as a fallback when the `Content-Type` header is unhelpful.
 * @constant {RegExp}
 */
const FEED_HEAD_RE = /<(rss|feed)[\s>]/i;

/**
 * Fetch a URL as text, following redirects, with an abort timeout.
 * @param {string} url - Absolute URL to fetch.
 * @param {FetchOptions} [opts={}] - Optional timeout and headers.
 * @returns {Promise<FetchResult>} The decoded body plus response metadata.
 * @throws {Error} If the request fails or is aborted by the timeout.
 */
async function fetchText(url, opts = {}) {
  const { timeoutMs = 15000, headers = {} } = opts;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: ctrl.signal,
      headers: { 'User-Agent': UA, Accept: '*/*', ...headers },
    });
    const body = await res.text();
    return {
      url: res.url || url,
      status: res.status,
      body,
      contentType: res.headers.get('content-type') || '',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Decide whether a fetched payload looks like an RSS/Atom feed.
 * Checks the content type first, then sniffs the start of the body.
 * @param {string} contentType - The response `Content-Type` header.
 * @param {string} body - The response body.
 * @returns {boolean} `true` if the payload appears to be a feed.
 */
function looksLikeFeed(contentType, body) {
  if (/(rss|atom|xml)/i.test(contentType)) return true;
  return FEED_HEAD_RE.test(body.slice(0, 1000));
}

module.exports = { fetchText, looksLikeFeed, UA };
