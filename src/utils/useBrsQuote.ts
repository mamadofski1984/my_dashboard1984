import { useEffect, useState } from 'react';
import type { BrsQuote } from '../types/brsQuote';
import recoveredQuotes from '../data/recoveredBrsQuotes.json';
import { jalaliKey } from './supplementalMarketData';

const recovered: Partial<Record<string, BrsQuote>> = recoveredQuotes;
const storageKey = (ticker: string) => 'olynx.brsapi.lastQuote.' + ticker;

function latestQuote(first?: BrsQuote, second?: BrsQuote) {
  if (!first) return second;
  if (!second) return first;
  return jalaliKey(first.date ?? '') > jalaliKey(second.date ?? '') ? first : second;
}

function readSavedQuote(ticker: string) {
  try {
    const saved: BrsQuote | null = JSON.parse(localStorage.getItem(storageKey(ticker)) ?? 'null');
    return latestQuote(recovered[ticker], saved && typeof saved.pc === 'number' && typeof saved.date === 'string' ? saved : undefined);
  } catch {
    return recovered[ticker];
  }
}

type QuoteStatus = 'saved' | 'loading' | 'ready' | 'quota' | 'missing_key' | 'invalid_key' | 'unavailable';

export function useBrsQuote(ticker: string, enabled: boolean, refreshVersion: number) {
  const [result, setResult] = useState<{ ticker: string; quote?: BrsQuote; status: QuoteStatus }>();
  useEffect(() => {
    if (!enabled) return;
    const saved = readSavedQuote(ticker);
    if (!['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
      setResult({ ticker, status: 'saved', quote: saved });
      return;
    }
    const controller = new AbortController();
    const url = new URL(import.meta.env.BASE_URL + 'api/brsapi/quote', document.baseURI);
    url.searchParams.set('symbol', ticker);
    function update(status: QuoteStatus, quote?: BrsQuote) {
      if (controller.signal.aborted) return;
      setResult(previous => ({ ticker, status, quote: quote ?? (previous?.ticker === ticker ? previous.quote : undefined) }));
    }
    update('loading', saved);
    void fetch(url, {
      signal: controller.signal,
      cache: refreshVersion > 0 ? 'reload' : 'default',
    }).then(async response => {
      if (response.status === 402 || response.status === 429) return update('quota');
      if (response.status === 204) return update('missing_key');
      if (response.status === 401) return update('invalid_key');
      if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) return update('unavailable');
      const quote: BrsQuote = await response.json();
      const chosen = latestQuote(saved, quote);
      if (!controller.signal.aborted && chosen === quote && quote.pc != null && quote.pc > 0 && jalaliKey(quote.date ?? '')) {
        try { localStorage.setItem(storageKey(ticker), JSON.stringify(quote)); } catch { /* Keep in-memory quote. */ }
      }
      update(chosen === quote ? 'ready' : 'unavailable', chosen);
    }).catch(() => update('unavailable'));
    return () => controller.abort();
  }, [ticker, enabled, refreshVersion]);
  return result?.ticker === ticker ? result : undefined;
}
