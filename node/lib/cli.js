'use strict';

/**
 * @file Pure CLI helpers — argument parsing and classification logic with no
 * I/O side effects, so they can be unit-tested in isolation.
 * @module lib/cli
 */

const { looksBlocked } = require('./extract');

/**
 * Parsed command-line flags.
 * @typedef {object} Flags
 * @property {number} bullets - Bullets per article.
 * @property {number} limit - Max items/results per input.
 * @property {?('md'|'json')} out - File output format, or null for none.
 * @property {string} dir - Directory for saved files.
 * @property {string[]} files - Local files to summarize (no network).
 * @property {boolean} [stdin] - Read content from stdin and summarize it.
 * @property {boolean} [search] - Force inputs to be treated as search terms.
 * @property {boolean} [rss] - Force URLs to be treated as feeds.
 * @property {boolean} [quiet] - Suppress console output.
 * @property {boolean} [debug] - Print fetch/extraction diagnostics.
 * @property {boolean} [noPrompt] - Skip the interactive output menu.
 * @property {boolean} [tldrOnly] - Print one TLDR line per result.
 * @property {boolean} [help] - Show help and exit.
 */

/**
 * Parse argv into positional inputs + flags. Pure: depends only on its args
 * and an optional default directory (so tests need not touch `process.cwd()`).
 * @param {string[]} argv - Arguments after `node feeder.js`.
 * @param {string} [cwd='.'] - Default output directory.
 * @returns {{inputs:string[], flags:Flags}} Inputs and parsed flags.
 */
function parseArgs(argv, cwd = '.') {
  const inputs = [];
  /** @type {Flags} */
  const flags = { bullets: 5, limit: 5, out: null, dir: cwd, files: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    switch (a) {
      case '--search': flags.search = true; break;
      case '--rss': flags.rss = true; break;
      case '--quiet': flags.quiet = true; break;
      case '--debug': flags.debug = true; break;
      case '--stdin': flags.stdin = true; break;
      case '--no-prompt': flags.noPrompt = true; break;
      case '-h': case '--help': flags.help = true; break;
      case '--bullets': flags.bullets = parseInt(argv[++i], 10) || 5; break;
      case '--limit': flags.limit = parseInt(argv[++i], 10) || 5; break;
      case '--out': flags.out = argv[++i] || null; break;
      case '--dir': flags.dir = argv[++i] || cwd; break;
      case '--file': { const f = argv[++i]; if (f) flags.files.push(f); break; }
      default: inputs.push(a);
    }
  }
  return { inputs, flags };
}

/**
 * Test whether a string looks like an http(s) URL.
 * @param {string} s - Candidate input.
 * @returns {boolean} `true` if it starts with http:// or https://.
 */
function isUrl(s) {
  return /^https?:\/\//i.test(s);
}

/**
 * Determine why a page can't be summarized, based on HTTP status and the
 * extracted text. Returns a human-readable reason, or '' if the page is fine.
 * @param {number} status - HTTP status code from the fetch.
 * @param {string} text - The extracted body text.
 * @returns {string} The block reason, or '' when content is usable.
 */
function blockReason(status, text) {
  if (status === 401 || status === 403) {
    return `Blocked by site (HTTP ${status}) — login/subscription or bot protection.`;
  }
  if (status === 429) return 'Rate-limited by site (HTTP 429) — try again later.';
  if (looksBlocked(text)) return 'Paywalled or JS-gated — article text not accessible.';
  return '';
}

module.exports = { parseArgs, isUrl, blockReason };
