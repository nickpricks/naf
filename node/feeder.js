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
 *   --file PATH     Summarize a local text/HTML file (no network; repeatable).
 *   --stdin         Summarize content piped via stdin (no network).
 *   --quiet         Don't print to console (use with --out).
 *   --no-prompt     Skip the interactive output menu (use defaults/flags).
 *   -h, --help      Show help.
 *
 * @module feeder
 */

const readline = require('readline');
const fs = require('fs');
const path = require('path');
const { renderConsole, saveResults } = require('./lib/output');
const { parseArgs } = require('./lib/cli');
const { feed, feedContent } = require('./lib/feed');

/** @typedef {import('./lib/output').ResultRecord} ResultRecord */
/** @typedef {import('./lib/cli').Flags} Flags */

/**
 * Map CLI flags to the lib/feed `mode` string.
 * @param {Flags} flags - Parsed flags.
 * @returns {('auto'|'search'|'rss')} The resolved mode.
 */
function modeFromFlags(flags) {
  if (flags.search) return 'search';
  if (flags.rss) return 'rss';
  return 'auto';
}

/**
 * Build an `onDebug` sink that prints to stderr when `--debug` is set.
 * @param {Flags} flags - Parsed flags.
 * @returns {?(info:object)=>void} A logger, or null when debug is off.
 */
function debugSink(flags) {
  if (!flags.debug) return null;
  return (info) => {
    console.error('  [debug] status=%d type=%s bytes=%d', info.status, info.contentType || '?', info.bytes);
    console.error('  [debug] title=%j textLen=%d', info.title, info.text.length);
    console.error('  [debug] textHead=%j', info.text.slice(0, 300));
  };
}

/**
 * Read all of stdin as a UTF-8 string.
 * @returns {Promise<string>} The piped content.
 */
function readStdin() {
  return new Promise((resolve, reject) => {
    const chunks = [];
    process.stdin.on('data', (c) => chunks.push(c));
    process.stdin.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    process.stdin.on('error', reject);
  });
}

/**
 * Summarize local content (files + stdin) without any network access.
 * @param {Flags} flags - Parsed flags (uses `files`, `stdin`, `bullets`).
 * @returns {Promise<ResultRecord[]>} One result per file, plus one for stdin.
 */
async function processLocal(flags) {
  const out = [];
  for (const file of flags.files) {
    try {
      const content = fs.readFileSync(file, 'utf8');
      const r = feedContent(content, { bullets: flags.bullets });
      if (!r.title) r.title = path.basename(file);
      out.push({ link: file, ...r });
    } catch (e) {
      out.push({ link: file, error: `Read failed: ${e.message}` });
    }
  }
  if (flags.stdin) {
    const content = await readStdin();
    const r = feedContent(content, { bullets: flags.bullets });
    if (!r.title) r.title = '(stdin)';
    out.push(r);
  }
  return out;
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
  --file PATH     Summarize a local text/HTML file (no network; repeatable)
  --stdin         Summarize content piped via stdin (no network)
  --debug         Print fetch/extraction diagnostics to stderr
  --no-prompt     Skip the interactive output menu
  -h, --help      Show this help

Examples:
  node feeder.js https://example.com/article
  node feeder.js "climate policy 2026" --search --limit 3
  node feeder.js https://feeds.bbci.co.uk/news/rss.xml --rss
  node feeder.js --file article.html --bullets 3
  pbpaste | node feeder.js --stdin`);
}

/**
 * CLI entry point: parse args, optionally prompt, process every input, then
 * print and/or save the collected results.
 * @returns {Promise<void>}
 */
async function main() {
  const { inputs, flags } = parseArgs(process.argv.slice(2), process.cwd());
  const hasLocal = flags.files.length > 0 || flags.stdin;
  if (flags.help || (!inputs.length && !hasLocal)) return printHelp();

  await promptOutput(flags);

  const mode = modeFromFlags(flags);
  const onDebug = debugSink(flags);
  const results = [];

  // Local content first (no network): --file and --stdin.
  if (hasLocal) {
    if (!flags.quiet && flags.files.length) console.error(`… reading ${flags.files.length} file(s)`);
    results.push(...await processLocal(flags));
  }

  for (const input of inputs) {
    if (!flags.quiet) console.error(`… processing: ${input}`);
    const recs = await feed(input, { mode, bullets: flags.bullets, limit: flags.limit, onDebug });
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
