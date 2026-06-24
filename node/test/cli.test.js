'use strict';

/**
 * @file Unit tests for lib/cli — pure argument parsing and classification.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseArgs, isUrl, blockReason } = require('../lib/cli');

test('parseArgs: defaults when no flags given', () => {
  const { inputs, flags } = parseArgs(['hello world'], '/tmp');
  assert.deepEqual(inputs, ['hello world']);
  assert.equal(flags.bullets, 5);
  assert.equal(flags.limit, 5);
  assert.equal(flags.out, null);
  assert.equal(flags.dir, '/tmp');
});

test('parseArgs: boolean flags and numeric options', () => {
  const { inputs, flags } = parseArgs(
    ['https://a.com', '--search', '--rss', '--quiet', '--debug', '--no-prompt', '--bullets', '3', '--limit', '8'],
    '.'
  );
  assert.deepEqual(inputs, ['https://a.com']);
  assert.equal(flags.search, true);
  assert.equal(flags.rss, true);
  assert.equal(flags.quiet, true);
  assert.equal(flags.debug, true);
  assert.equal(flags.noPrompt, true);
  assert.equal(flags.bullets, 3);
  assert.equal(flags.limit, 8);
});

test('parseArgs: --out and --dir consume the next token', () => {
  const { flags } = parseArgs(['x', '--out', 'json', '--dir', '/data'], '.');
  assert.equal(flags.out, 'json');
  assert.equal(flags.dir, '/data');
});

test('parseArgs: invalid numbers fall back to defaults', () => {
  const { flags } = parseArgs(['x', '--bullets', 'abc'], '.');
  assert.equal(flags.bullets, 5);
});

test('parseArgs: -h sets help', () => {
  assert.equal(parseArgs(['-h'], '.').flags.help, true);
  assert.equal(parseArgs(['--help'], '.').flags.help, true);
});

test('parseArgs: --file is repeatable and --stdin is a boolean', () => {
  const { inputs, flags } = parseArgs(['--file', 'a.txt', '--file', 'b.html', '--stdin'], '.');
  assert.deepEqual(flags.files, ['a.txt', 'b.html']);
  assert.equal(flags.stdin, true);
  assert.deepEqual(inputs, []); // files are not positional inputs
});

test('parseArgs: files defaults to empty array', () => {
  assert.deepEqual(parseArgs(['x'], '.').flags.files, []);
});

test('isUrl: recognizes http and https only', () => {
  assert.equal(isUrl('http://a.com'), true);
  assert.equal(isUrl('https://a.com'), true);
  assert.equal(isUrl('ftp://a.com'), false);
  assert.equal(isUrl('just a search term'), false);
});

test('blockReason: status codes take priority', () => {
  assert.match(blockReason(401, 'plenty of real article text here and more and more'), /HTTP 401/);
  assert.match(blockReason(403, 'x'), /HTTP 403/);
  assert.match(blockReason(429, 'x'), /Rate-limited/);
});

test('blockReason: falls back to content sniffing on 200', () => {
  assert.match(blockReason(200, 'please enable javascript to read'), /Paywalled or JS-gated/);
  const ok = ('This is a long enough genuine article body that comfortably clears the minimum ' +
    'length gate, exceeding two hundred characters of ordinary prose with no paywall phrases ' +
    'anywhere in it, so the block reason should come back empty for this input.');
  assert.ok(ok.length >= 200);
  assert.equal(blockReason(200, ok), '');
});
