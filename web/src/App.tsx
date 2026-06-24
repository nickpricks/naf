import { useState, type FormEvent } from 'react';
import type { FeedRequest, Mode, ResultRecord } from './types';
import { feed } from './api';
import './App.css';

/** A single result, or an error, rendered as a card. */
function ResultCard({ r }: { r: ResultRecord }) {
  return (
    <article className={`card${r.error ? ' card--error' : ''}`}>
      {r.title && <h3 className="card__title">{r.title}</h3>}
      {r.link && (
        <a className="card__link" href={r.link} target="_blank" rel="noreferrer">
          {r.link}
        </a>
      )}
      {r.error ? (
        <p className="card__error">⚠ {r.error}</p>
      ) : (
        <>
          {r.tldr && <p className="card__tldr"><strong>TLDR:</strong> {r.tldr}</p>}
          {r.bullets && r.bullets.length > 0 && (
            <ul className="card__bullets">
              {r.bullets.map((b, i) => <li key={i}>{b}</li>)}
            </ul>
          )}
        </>
      )}
    </article>
  );
}

/** The feeder web UI: build a FeedRequest, call the API, render results. */
export default function App() {
  const [mode, setMode] = useState<Mode>('auto');
  const [input, setInput] = useState('');
  const [text, setText] = useState('');
  const [pasteMode, setPasteMode] = useState(false);
  const [bullets, setBullets] = useState(5);
  const [limit, setLimit] = useState(5);
  const [results, setResults] = useState<ResultRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  /** Build the request from current form state. */
  function buildRequest(): FeedRequest {
    if (pasteMode) return { text, bullets };
    return { input: input.trim(), mode, bullets, limit };
  }

  /** Submit handler: validates, calls the API, manages loading/error state. */
  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const req = buildRequest();
    if (pasteMode ? !req.text?.trim() : !req.input) {
      setError(pasteMode ? 'Paste some text first.' : 'Enter a URL, feed, or search term.');
      return;
    }
    setError('');
    setLoading(true);
    setResults([]);
    try {
      setResults(await feed(req));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="app">
      <header className="app__header">
        <h1>feeder</h1>
        <p className="app__tag">URL · RSS · search term → TLDR + key bullets</p>
      </header>

      <form className="form" onSubmit={onSubmit}>
        <div className="form__row">
          <label className="toggle">
            <input
              type="checkbox"
              checked={pasteMode}
              onChange={(e) => setPasteMode(e.target.checked)}
            />
            Paste text / HTML (no network — bypasses paywalls)
          </label>
        </div>

        {pasteMode ? (
          <textarea
            className="form__textarea"
            placeholder="Paste article text or saved HTML here…"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={8}
          />
        ) : (
          <div className="form__row">
            <input
              className="form__input"
              type="text"
              placeholder="https://example.com/article  |  feed URL  |  search term"
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <select
              className="form__select"
              value={mode}
              onChange={(e) => setMode(e.target.value as Mode)}
              aria-label="Mode"
            >
              <option value="auto">auto</option>
              <option value="search">search</option>
              <option value="rss">rss</option>
            </select>
          </div>
        )}

        <div className="form__row form__row--opts">
          <label>
            bullets
            <input
              type="number" min={1} max={10} value={bullets}
              onChange={(e) => setBullets(Number(e.target.value) || 5)}
            />
          </label>
          {!pasteMode && (
            <label>
              limit
              <input
                type="number" min={1} max={20} value={limit}
                onChange={(e) => setLimit(Number(e.target.value) || 5)}
              />
            </label>
          )}
          <button className="form__submit" type="submit" disabled={loading}>
            {loading ? 'Summarizing…' : 'Summarize'}
          </button>
        </div>
      </form>

      {error && <p className="banner banner--error">{error}</p>}

      <section className="results" aria-live="polite">
        {results.map((r, i) => <ResultCard key={i} r={r} />)}
      </section>
    </main>
  );
}
