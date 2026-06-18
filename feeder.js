#!/usr/bin/env node
'use strict';

/**
 * @file feeder — news/article TLDR feeder (CLI entry point).
 *
 * Feed it a URL, an RSS/Atom feed, or a search term and it scrapes the
 * content and squeezes out a TLDR + key bullets. No third-party libraries.
 *
 * Usage:
 *   node feeder.js <url|feed|search term> [more...] [flags]
 *
 * Flags:
 *   --search        Treat all inputs as search terms (not URLs).
 *   --rss           Treat URLs as feeds (summarize each item).
 *   --bullets N     Number of key bullets per article (default 5).
 *   --limit N       Max items/results to process per input (default 5).
 *   --out md|json   Save results to a file in this format.
 *   --dir PATH      Directory for saved files (default: current dir).
 *   --quiet         Don't print to console (use with --out).
 *   --no-prompt     Skip the interactive output menu (use defaults/flags).
 *   -h, --help      Show help.
 *
 * @module feeder
 */

const readline = require('readline');
const { fetchText, looksLikeFeed } = require('./lib/fetch');
const { extractArticle } = require('./lib/extract');
const { parseFeed } = require('./lib/rss');
const { searchWeb } = require('./lib/search');
const { summarize } = require('./lib/summarize');
const { renderConsole, saveResults } = require('./lib/output');
const { parseArgs, isUrl, blockReason } = require('./lib/cli');

/** @typedef {import('./lib/output').ResultRecord} ResultRecord */
/** @typedef {import('./lib/cli').Flags} Flags */

/**
 * Print fetch/extraction diagnostics to stderr (only when `--debug` is set).
 * @param {Flags} flags - Parsed flags.
 * @param {{status:number, contentType:string, body:string}} res - Fetch result.
 * @param {{title:string, text:string}} art - Extracted article.
 * @returns {void}
 */
function logDebug(flags, res, art) {
  if (!flags.debug) return;
  console.error('  [debug] status=%d type=%s bytes=%d', res.status, res.contentType || '?', res.body.length);
  console.error('  [debug] title=%j textLen=%d', art.title, art.text.length);
  console.error('  [debug] textHead=%j', art.text.slice(0, 300));
}

/**
 * Fetch a single article URL and summarize it.
 * @param {string} url - The article URL.
 * @param {Flags} flags - Parsed flags (uses `bullets`).
 * @returns {Promise<ResultRecord>} A summarized result (or error record).
 */
async function processArticle(url, flags) {
  try {
    const res = await fetchText(url);
    const { body, url: finalUrl } = res;
    const art = extractArticle(body);
    const { title, text } = art;
    logDebug(flags, res, art);
    const blocked = blockReason(res.status, text);
    if (blocked) return { link: finalUrl, title, error: blocked };
    const { tldr, bullets } = summarize(text, { bullets: flags.bullets });
    return { link: finalUrl, title, tldr, bullets };
  } catch (e) {
    return { link: url, error: `Fetch failed: ${e.message}` };
  }
}

/**
 * Fetch a feed URL and summarize its top items. Prefers fetching each item's
 * full article, falling back to the feed's own summary text on failure.
 * @param {string} url - The feed URL.
 * @param {Flags} flags - Parsed flags (uses `bullets`, `limit`).
 * @returns {Promise<ResultRecord[]>} One result per processed item.
 */
async function processFeed(url, flags) {
  const { body } = await fetchText(url);
  const items = parseFeed(body).slice(0, flags.limit);
  const out = [];
  for (const it of items) {
    let result;
    if (it.link && isUrl(it.link)) {
      result = await processArticle(it.link, flags);
      if (result.error && it.summary) {
        const s = summarize(it.summary, { bullets: flags.bullets });
        result = { link: it.link, title: it.title, ...s };
      }
    } else {
      const s = summarize(it.summary || it.title, { bullets: flags.bullets });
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
 * @param {Flags} flags - Parsed flags (uses `bullets`, `limit`).
 * @returns {Promise<ResultRecord[]>} One result per search hit.
 */
async function processSearch(term, flags) {
  const hits = await searchWeb(term, { limit: flags.limit });
  const out = [];
  for (const h of hits) {
    const r = await processArticle(h.link, flags);
    if (!r.title) r.title = h.title;
    out.push(r);
  }
  return out;
}

/**
 * Decide how to handle one input (search / feed / article) and produce
 * result records. URLs are auto-detected as feed vs. article unless forced.
 * @param {string} input - A URL, feed URL, or search term.
 * @param {Flags} flags - Parsed flags.
 * @returns {Promise<ResultRecord[]>} The result records for this input.
 */
async function processInput(input, flags) {
  if (flags.search || !isUrl(input)) return processSearch(input, flags);
  if (flags.rss) return processFeed(input, flags);
  try {
    const res = await fetchText(input);
    const { body, contentType } = res;
    if (looksLikeFeed(contentType, body)) return processFeed(input, flags);
    const art = extractArticle(body);
    const { title, text } = art;
    logDebug(flags, res, art);
    const blocked = blockReason(res.status, text);
    if (blocked) return [{ link: input, title, error: blocked }];
    const s = summarize(text, { bullets: flags.bullets });
    return [{ link: input, title, ...s }];
  } catch (e) {
    return [{ link: input, error: `Fetch failed: ${e.message}` }];
  }
}

/**
 * Ask a single question on the terminal and resolve with the trimmed answer.
 * @param {readline.Interface} rl - An open readline interface.
 * @param {string} q - The prompt text.
 * @returns {Promise<string>} The user's trimmed input.
 */
function ask(rl, q) {
  return new Promise((res) => rl.question(q, (a) => res(a.trim())));
}

/**
 * Show the interactive output menu and apply the choice to `flags`.
 * No-op when output is non-interactive or already determined by flags.
 * @param {Flags} flags - Flags to mutate based on the user's choice.
 * @returns {Promise<void>}
 */
async function promptOutput(flags) {
  if (flags.noPrompt || flags.out || !process.stdin.isTTY) return;
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  console.log('\nOutput options:');
  console.log('  1) TLDR + bullets to console        (default)');
  console.log('  2) Console + save Markdown (.md)');
  console.log('  3) Console + save JSON (.json)');
  console.log('  4) TLDR only (one line each)');
  const choice = (await ask(rl, 'Choose [1-4] (Enter = 1): ')) || '1';
  rl.close();
  if (choice === '2') flags.out = 'md';
  else if (choice === '3') flags.out = 'json';
  else if (choice === '4') flags.tldrOnly = true;
}

/**
 * Print built-in help text to stdout.
 * @returns {void}
 */
function printHelp() {
  console.log(`feeder — news/article TLDR feeder

Usage:
  node feeder.js <url|feed|search term> [more...] [flags]

Flags:
  --search        Treat inputs as search terms
  --rss           Treat URLs as feeds
  --bullets N     Bullets per article (default 5)
  --limit N       Max items/results per input (default 5)
  --out md|json   Save results to a file
  --dir PATH      Output directory for saved files
  --quiet         Suppress console output
  --debug         Print fetch/extraction diagnostics to stderr
  --no-prompt     Skip the interactive output menu
  -h, --help      Show this help

Examples:
  node feeder.js https://example.com/article
  node feeder.js "climate policy 2026" --search --limit 3
  node feeder.js https://feeds.bbci.co.uk/news/rss.xml --rss`);
}

/**
 * CLI entry point: parse args, optionally prompt, process every input, then
 * print and/or save the collected results.
 * @returns {Promise<void>}
 */
async function main() {
  const { inputs, flags } = parseArgs(process.argv.slice(2), process.cwd());
  if (flags.help || !inputs.length) return printHelp();

  await promptOutput(flags);

  const results = [];
  for (const input of inputs) {
    if (!flags.quiet) console.error(`… processing: ${input}`);
    const recs = await processInput(input, flags);
    results.push(...recs);
  }

  if (!flags.quiet) {
    for (const r of results) {
      if (flags.tldrOnly) console.log(`• ${r.tldr || r.error || ''} ${r.link ? `(${r.link})` : ''}`);
      else console.log('\n' + renderConsole(r));
    }
  }

  if (flags.out) {
    const file = saveResults(results, flags.out, flags.dir);
    console.log(`\n💾 Saved ${results.length} result(s) → ${file}`);
  }
}

main().catch((e) => {
  console.error('Error:', e.message);
  process.exit(1);
});
