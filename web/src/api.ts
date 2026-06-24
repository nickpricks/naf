/**
 * Transport adapter — the one place that knows *how* to reach the feeder
 * backend. The UI calls `feed()` and stays identical across hosts:
 *
 *   - Browser / dev : HTTP POST to node/server.js (Vite proxies /api -> :8787)
 *   - Electron      : (future) IPC bridge on window.feeder
 *   - Wails         : (future) Go binding on window.go
 *
 * See /API.md for the contract.
 */

import type { FeedRequest, ResultRecord } from './types';

/** Optional host bridges injected by desktop shells. */
declare global {
  interface Window {
    /** Electron/Wails may expose a native feed() to skip HTTP. */
    feeder?: { feed(req: FeedRequest): Promise<ResultRecord[]> };
  }
}

/**
 * Run a feed request and resolve to result records.
 * Throws on transport/HTTP errors; per-item failures arrive as records with
 * an `error` field (the backend is a safe boundary).
 */
export async function feed(req: FeedRequest): Promise<ResultRecord[]> {
  // Prefer a native bridge when a desktop shell provides one.
  if (window.feeder?.feed) return window.feeder.feed(req);

  const res = await fetch('/api/feed', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = data && typeof data.error === 'string' ? data.error : `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return Array.isArray(data) ? (data as ResultRecord[]) : [];
}
