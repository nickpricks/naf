'use strict';

/**
 * @file Unit tests for lib/search — the pure link-unwrapping helper.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { unwrapDuckLink } = require('../lib/search');

test('unwrapDuckLink: decodes the uddg redirect parameter', () => {
  const wrapped = '//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Fpost&rut=abc';
  assert.equal(unwrapDuckLink(wrapped), 'https://example.com/post');
});

test('unwrapDuckLink: prefixes protocol-relative URLs', () => {
  assert.equal(unwrapDuckLink('//example.com/x'), 'https://example.com/x');
});

test('unwrapDuckLink: leaves already-absolute URLs untouched', () => {
  assert.equal(unwrapDuckLink('https://example.com/y'), 'https://example.com/y');
});
