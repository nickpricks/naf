#!/usr/bin/env node
'use strict';

/**
 * @file Local web server for feeder — zero third-party dependencies.
 *
 * Hosts the JSON API the frontend (and Electron) call, and (in production)
 * serves the built `/web` frontend if present. In development the Vite dev
 * server runs the UI and proxies `/api` here.
 *
 * Run: `npm run serve` (or `node server.js`). Override port with PORT env.
 *
 * API:
 *   GET  /api/health           -> { ok: true }
 *   POST /api/feed             -> ResultRecord[]   (body: FeedRequest)
 *   GET  /                     -> built web UI, or a placeholder page
 *
 * @module server
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { feed, feedContent } = require('./lib/feed');

/**
 * Port to listen on. `API_PORT` is preferred; `PORT` is accepted as a fallback
 * (common hosting convention). Defaults to 8787.
 * @constant {number}
 */
const PORT = Number(process.env.API_PORT || process.env.PORT) || 8787;

/** Max accepted request body size, to avoid unbounded memory use. @constant {number} */
const MAX_BODY_BYTES = 1 << 20; // 1 MB

/** Directory of the built frontend, served in production if it exists. @constant {string} */
const WEB_DIST = path.join(__dirname, '..', 'web', 'dist');

/** Minimal file-extension -> content-type map for static serving. @constant {Object<string,string>} */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

/**
 * Write a JSON response with the given status code.
 * @param {http.ServerResponse} res
 * @param {number} status
 * @param {*} payload - JSON-serializable value.
 * @returns {void}
 */
function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

/**
 * Read and JSON-parse a request body, enforcing the size cap.
 * @param {http.IncomingMessage} req
 * @returns {Promise<object>} The parsed body (empty object if none).
 */
function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (e) {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

/**
 * Handle `POST /api/feed`. Body: `{ input?, text?, mode?, bullets?, limit? }`.
 * If `text` is provided, summarizes it directly (paste path); otherwise runs
 * the full feed pipeline on `input`.
 * @param {http.IncomingMessage} req
 * @param {http.ServerResponse} res
 * @returns {Promise<void>}
 */
async function handleFeed(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (e) {
    return sendJson(res, 400, { error: e.message });
  }
  const opts = {
    mode: body.mode || 'auto',
    bullets: Number(body.bullets) || 5,
    limit: Number(body.limit) || 5,
  };
  if (typeof body.text === 'string' && body.text.trim()) {
    return sendJson(res, 200, [feedContent(body.text, opts)]);
  }
  if (typeof body.input !== 'string' || !body.input.trim()) {
    return sendJson(res, 400, { error: 'Provide "input" (url/feed/term) or "text".' });
  }
  const results = await feed(body.input.trim(), opts);
  sendJson(res, 200, results);
}

/**
 * Serve a static file from the built frontend, or the placeholder page.
 * @param {string} urlPath - The request path.
 * @param {http.ServerResponse} res
 * @returns {void}
 */
function serveStatic(urlPath, res) {
  const rel = urlPath === '/' ? '/index.html' : urlPath;
  const file = path.join(WEB_DIST, path.normalize(rel));
  // Prevent path traversal outside WEB_DIST.
  if (!file.startsWith(WEB_DIST)) {
    res.writeHead(403).end('Forbidden');
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      if (urlPath === '/') return res.writeHead(200, { 'Content-Type': MIME['.html'] }).end(placeholderPage());
      res.writeHead(404).end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
}

/**
 * A minimal placeholder page shown until the `/web` frontend is built.
 * @returns {string} HTML.
 */
function placeholderPage() {
  return `<!doctype html><html><head><meta charset="utf-8"><title>feeder</title></head>
<body style="font-family:system-ui;max-width:40rem;margin:4rem auto;padding:0 1rem">
<h1>feeder</h1>
<p>API is running. The web UI lives in <code>/web</code> (build it, output to
<code>web/dist</code>). Meanwhile try the API:</p>
<pre>curl -s localhost:${PORT}/api/feed -H 'content-type: application/json' \\
  -d '{"input":"https://example.com/article","mode":"auto"}'</pre>
</body></html>`;
}

/**
 * The HTTP request router.
 * @param {http.IncomingMessage} req
 * @param {http.ServerResponse} res
 * @returns {void}
 */
function router(req, res) {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (req.method === 'GET' && url.pathname === '/api/health') {
    return sendJson(res, 200, { ok: true });
  }
  if (req.method === 'POST' && url.pathname === '/api/feed') {
    handleFeed(req, res).catch((e) => sendJson(res, 500, { error: e.message }));
    return;
  }
  if (req.method === 'GET') return serveStatic(url.pathname, res);
  sendJson(res, 405, { error: 'Method not allowed' });
}

/**
 * Start the server (skipped when this module is required, e.g. by tests).
 * @returns {http.Server} The listening server.
 */
function start() {
  const server = http.createServer(router);
  server.listen(PORT, () => {
    console.log(`feeder server on http://localhost:${PORT}  (Ctrl+C to stop)`);
  });
  return server;
}

if (require.main === module) start();

module.exports = { router, start, handleFeed };
