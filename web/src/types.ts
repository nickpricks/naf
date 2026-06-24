/**
 * Shared types mirroring the feeder API contract (see /API.md).
 */

/** How an input is treated by the pipeline. */
export type Mode = 'auto' | 'search' | 'rss';

/** Request payload for POST /api/feed. Provide `input` OR `text`. */
export interface FeedRequest {
  /** URL, feed URL, or search term. */
  input?: string;
  /** Raw article text or saved HTML to summarize (no network). */
  text?: string;
  mode?: Mode;
  bullets?: number;
  limit?: number;
}

/** One summarized result (or an error record). */
export interface ResultRecord {
  title?: string;
  link?: string;
  tldr?: string;
  bullets?: string[];
  error?: string;
}
