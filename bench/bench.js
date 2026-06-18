#!/usr/bin/env node
'use strict';

/**
 * @file Zero-dependency micro-benchmarks for the JS core. Times the hot pure
 * functions on representative inputs and reports ops/sec + ms/op.
 *
 * Run: `node bench/bench.js` (or `npm run bench`).
 *
 * Input sizes are kept in sync with the Go benchmarks (go/*_test.go) so the
 * two cores can be compared on a like-for-like workload.
 */

const { extractArticle } = require('../lib/extract');
const { parseFeed } = require('../lib/rss');
const { summarize } = require('../lib/summarize');
const { buildArticleHtml, buildFeedXml, buildArticleText, ARTICLE_PARAGRAPHS, FEED_ITEMS } =
  require('./fixtures');

/**
 * Time a function over many iterations and return throughput stats.
 * @param {string} name - Label for the benchmark.
 * @param {() => void} fn - The work to measure (one operation per call).
 * @param {number} [iters=2000] - Iterations to run.
 * @returns {{name:string, iters:number, msTotal:number, msPerOp:number, opsPerSec:number}}
 */
function bench(name, fn, iters = 2000) {
  fn(); // warm up (JIT, caches)
  const start = process.hrtime.bigint();
  for (let i = 0; i < iters; i++) fn();
  const ns = Number(process.hrtime.bigint() - start);
  const msTotal = ns / 1e6;
  const msPerOp = msTotal / iters;
  return { name, iters, msTotal, msPerOp, opsPerSec: 1000 / msPerOp };
}

/**
 * Print one benchmark row in an aligned, readable format.
 * @param {{name:string, iters:number, msPerOp:number, opsPerSec:number}} r
 * @returns {void}
 */
function report(r) {
  console.log(
    `${r.name.padEnd(22)} ${String(r.iters).padStart(6)} iters  ` +
    `${r.msPerOp.toFixed(4)} ms/op  ${Math.round(r.opsPerSec).toLocaleString().padStart(12)} ops/sec`
  );
}

/** Run all benchmarks and print a small report. */
function main() {
  const html = buildArticleHtml();
  const xml = buildFeedXml();
  const text = buildArticleText();

  console.log('feeder JS core benchmarks (Node %s)', process.version);
  console.log('inputs: article=%d paragraphs, feed=%d items, text=%d chars\n',
    ARTICLE_PARAGRAPHS, FEED_ITEMS, text.length);

  report(bench('extractArticle', () => extractArticle(html)));
  report(bench('parseFeed', () => parseFeed(xml)));
  report(bench('summarize(b=5)', () => summarize(text, { bullets: 5 })));
}

main();
