import { demoMatches, demoSearchSource, demoSnapshot } from './demo.ts';
import { openingOptions, renderMemo } from './memo.ts';
import type { Lookup, Report, Snapshot } from './model.ts';
import { polish } from './polish.ts';
import { assess } from './risk.ts';
import { fetchSnapshot, isMint, LookupError, searchLive, settings } from './providers.ts';

export function makeReport(snapshot: Snapshot, summary?: string): Report {
  const risk = assess(snapshot);
  const opening = summary ?? openingOptions(risk)[0];
  return { snapshot, risk, summary: opening, memo: renderMemo(snapshot, risk, opening) };
}

export async function lookup(input: string, useDemo = false): Promise<Lookup> {
  const query = input.trim();
  if (!query || query.length > 80 || /[\u0000-\u001f\u007f]/.test(query)) {
    throw new LookupError('Enter a Solana mint address, ticker, or token name.', 400);
  }
  const config = settings();
  if (useDemo || config.mode === 'demo') {
    if (!demoMatches(query.replace(/^\$/, '')).length) {
      throw new LookupError('The bundled demo covers Jupiter (JUP). Enter JUP or load the demo. Configure a CoinGecko key for other tokens.', 404);
    }
    const snapshot = demoSnapshot();
    if (!isMint(query)) snapshot.sources.search = {
      ...demoSearchSource,
      endpoint: `${demoSearchSource.endpoint}&query=${encodeURIComponent(query)}`,
    };
    return { kind: 'report', report: makeReport(snapshot) };
  }
  let mint = query;
  let search;
  if (!isMint(mint)) {
    if (query.length >= 32 && !/\s/.test(query)) throw new LookupError('Enter a valid Solana mint address or a shorter ticker.', 400);
    const result = await searchLive(query.replace(/^\$/, ''), config);
    if (!result.matches.length) throw new LookupError('No exact Solana ticker or name matched. Try the mint address.', 404);
    if (result.matches.length > 1) return { kind: 'matches', ...result, mode: 'live' };
    mint = result.matches[0].mint;
    search = result.source;
  }
  const snapshot = await fetchSnapshot(mint, config);
  if (search) snapshot.sources.search = search;
  const risk = assess(snapshot);
  const summary = await polish(risk);
  return { kind: 'report', report: { snapshot, risk, summary, memo: renderMemo(snapshot, risk, summary) } };
}
