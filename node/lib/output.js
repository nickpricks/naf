'use strict';

/**
 * @file Rendering + persistence of feeder results.
 * @module lib/output
 */

const fs = require('fs');
const path = require('path');

/**
 * A single summarized result (or an error record). Shared across the app.
 * @typedef {object} ResultRecord
 * @property {string} [title] - Article/feed-item title.
 * @property {string} [link] - Source URL.
 * @property {string} [tldr] - One-line summary.
 * @property {string[]} [bullets] - Key supporting points.
 * @property {string} [error] - Error message if processing failed.
 */

/**
 * Width (in characters) of the divider line drawn between console results.
 * @constant {number}
 */
const DIVIDER_WIDTH = 60;

/**
 * Render one result as a plain-text block for the console.
 * @param {ResultRecord} r - The result to render.
 * @returns {string} A multi-line block (no trailing newline).
 */
function renderConsole(r) {
  const lines = [];
  lines.push('━'.repeat(DIVIDER_WIDTH));
  if (r.title) lines.push(`📰 ${r.title}`);
  if (r.link) lines.push(`🔗 ${r.link}`);
  lines.push('');
  if (r.tldr) lines.push(`TLDR: ${r.tldr}`);
  if (r.bullets && r.bullets.length) {
    lines.push('');
    for (const b of r.bullets) lines.push(`  • ${b}`);
  }
  if (r.error) lines.push(`⚠️  ${r.error}`);
  return lines.join('\n');
}

/**
 * Render all results as a single Markdown digest document.
 * @param {ResultRecord[]} results - The results to render.
 * @returns {string} Markdown source.
 */
function renderMarkdown(results) {
  const out = [`# Feeder digest`, '', `_Generated ${new Date().toISOString()}_`, ''];
  for (const r of results) {
    out.push(`## ${r.title || r.link || 'Untitled'}`);
    if (r.link) out.push(`<${r.link}>`);
    out.push('');
    if (r.error) {
      out.push(`> ⚠️ ${r.error}`);
    } else {
      out.push(`**TLDR:** ${r.tldr}`);
      out.push('');
      for (const b of r.bullets) out.push(`- ${b}`);
    }
    out.push('');
  }
  return out.join('\n');
}

/**
 * Write results to a timestamped file in the chosen format.
 * @param {ResultRecord[]} results - The results to persist.
 * @param {('md'|'json')} format - Output format; anything but `'json'` is Markdown.
 * @param {string} [dir=process.cwd()] - Destination directory.
 * @returns {string} The absolute path of the written file.
 */
function saveResults(results, format, dir = process.cwd()) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  if (format === 'json') {
    const file = path.join(dir, `feeder-${stamp}.json`);
    fs.writeFileSync(file, JSON.stringify(results, null, 2));
    return file;
  }
  const file = path.join(dir, `feeder-${stamp}.md`);
  fs.writeFileSync(file, renderMarkdown(results));
  return file;
}

module.exports = { renderConsole, renderMarkdown, saveResults };
