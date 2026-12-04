import type { Connect, Plugin } from 'vite';
import type { BrsQuote } from '../src/types/brsQuote.ts';

const endpoint = 'https://api.brsapi.ir/Tsetmc/Symbol.php';
const numericFields = ['pc', 'mv', 'z', 'eps', 'pe', 'pmin_1y', 'pmax_1y', 'pcp'] as const;
const normalizeTicker = (value: string) => value.replaceAll('ي', 'ی').replaceAll('ك', 'ک').replace(/[\s\u200c]/g, '');

export function localBrsApi(key: string | undefined): Plugin {
  function install(middlewares: Connect.Server) {
    middlewares.use('/api/brsapi/quote', async (req, res) => {
      const ticker = new URL(req.url ?? '/', 'http://localhost').searchParams.get('symbol')?.trim() ?? '';
      const finish = (status: number) => { res.statusCode = status; res.end(); };
      if (req.method !== 'GET') return finish(405);
      if (!key) return finish(204);
      if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')) return finish(403);
      if (!ticker || ticker.length > 40 || !/^[\p{L}\p{N}\s\u200c-]+$/u.test(ticker)) return finish(400);

      try {
        const url = new URL(endpoint);
        url.search = new URLSearchParams({ key, l18: ticker }).toString();
        const upstream = await fetch(url, {
          redirect: 'error',
          signal: AbortSignal.timeout(5_000),
          headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0' },
        });
        if (upstream.status === 402 || upstream.status === 429) return finish(upstream.status);
        if (upstream.status === 401) return finish(401);
        if (!upstream.ok) return finish(502);
        const row = await upstream.json() as Record<string, unknown> | null;
        if (typeof row?.l18 !== 'string' || normalizeTicker(row.l18) !== normalizeTicker(ticker)) return finish(502);
        const quote: BrsQuote = {};
        for (const field of numericFields) {
          const raw = row[field];
          const value = typeof raw === 'number' ? raw
            : typeof raw === 'string' && raw.trim() ? Number(raw.trim().replace(/^(\d+(?:\.\d+)?)-$/, '-$1')) : NaN;
          if (Number.isFinite(value)) quote[field] = value;
        }
        if (typeof row.date === 'string') quote.date = row.date;
        if (typeof row.m_board === 'string') quote.m_board = row.m_board;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'private, max-age=60');
        res.end(JSON.stringify(quote));
      } catch {
        finish(502);
      }
    });
  }
  return {
    name: 'local-brsapi',
    configureServer: server => install(server.middlewares),
    configurePreviewServer: server => install(server.middlewares),
  };
}
