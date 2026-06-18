'use strict';

/**
 * @file Minimal RSS 2.0 / Atom feed parser. Regex-based, no third-party libs.
 * @module lib/rss
 */

const { decodeEntities, clean } = require('./extract');

/**
 * A single entry parsed from a feed.
 * @typedef {object} FeedItem
 * @property {string} title - Item title.
 * @property {string} link - Canonical link to the full article.
 * @property {string} summary - Description/summary/content text (first available).
 * @property {string} published - Publication date string (first available field).
 */

/**
 * Matches one `<item>` (RSS) or `<entry>` (Atom) block. Capture group 1 is the
 * tag name, group 2 is the inner XML; the backreference closes the same tag.
 * @constant {RegExp}
 */
const ITEM_RE = /<(item|entry)[\s>]([\s\S]*?)<\/\1>/gi;

/**
 * Grab the inner text of the first matching tag inside a chunk, unwrapping any
 * CDATA section and stripping nested markup.
 * @param {string} chunk - The XML for a single feed item.
 * @param {string} tag - Tag name to extract (e.g. `'title'`, `'description'`).
 * @returns {string} The decoded, cleaned text (or '' if the tag is absent).
 */
function tagText(chunk, tag) {
  const m = chunk.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  if (!m) return '';
  let v = m[1];
  v = v.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1'); // unwrap CDATA
  v = v.replace(/<[^>]+>/g, ' ');                      // strip nested tags
  return clean(decodeEntities(v));
}

/**
 * Extract the item link, handling both RSS (`<link>text</link>`) and Atom
 * (`<link href="...">`) forms.
 * @param {string} chunk - The XML for a single feed item.
 * @returns {string} The link URL (or '' if none).
 */
function tagLink(chunk) {
  const rss = chunk.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
  if (rss && rss[1].trim()) return clean(rss[1]);
  const atom = chunk.match(/<link[^>]*href=["']([^"']+)["'][^>]*>/i);
  return atom ? atom[1] : '';
}

/**
 * Parse a feed's XML into a list of items.
 * @param {string} xml - The full RSS/Atom document.
 * @returns {FeedItem[]} The parsed items, in document order.
 */
function parseFeed(xml) {
  const items = [];
  let m;
  while ((m = ITEM_RE.exec(xml)) !== null) {
    const chunk = m[2];
    items.push({
      title: tagText(chunk, 'title'),
      link: tagLink(chunk),
      summary: tagText(chunk, 'description') || tagText(chunk, 'summary') || tagText(chunk, 'content'),
      published: tagText(chunk, 'pubDate') || tagText(chunk, 'updated') || tagText(chunk, 'published'),
    });
  }
  ITEM_RE.lastIndex = 0; // reset shared global regex for reuse
  return items;
}

module.exports = { parseFeed };
