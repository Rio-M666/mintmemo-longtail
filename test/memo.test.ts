import assert from 'node:assert/strict';
import test from 'node:test';
import { GET } from '../app/api/report/route.ts';
import { EXAMPLE_MINT, demoSnapshot } from '../lib/demo.ts';
import { openingOptions } from '../lib/memo.ts';
import { polish } from '../lib/polish.ts';
import { makeReport } from '../lib/report.ts';

test('rendering includes fixture disclosure, market values, authorities, peers, and exact source citations', () => {
  const report = makeReport(demoSnapshot());
  assert.match(report.memo, /^# Jupiter \(JUP\) · MintMemo/);
  assert.match(report.memo, /DEMO DATA — not live/);
  assert.match(report.memo, /Tracked USD reserves \$14,820,400 \[S1\]\(https:\/\/docs.coingecko.com\/reference\/token-data-contract-address\)/);
  assert.match(report.memo, /getTokenLargestAccounts.*Fixture timestamp 2026-12-09T06:30:01.000Z/);
  assert.match(report.memo, /Supply 7000000000 tokens \(7000000000000000 raw units\)/);
  assert.match(report.memo, /Raydium \(RAY\).*\$613,000,000/);
  assert.match(report.memo, /\[Data provided by CoinGecko\]/);
  assert.doesNotMatch(report.memo, /geckoterminal.com\/solana\/pools\/demo/);
});

test('external text is escaped and live reports carry live-source language', () => {
  const snapshot = demoSnapshot();
  snapshot.mode = 'live';
  snapshot.token.name = 'Untrusted <img> | Name\n# Fake heading';
  snapshot.pools = null;
  const { memo } = makeReport(snapshot);
  assert.match(memo, /Untrusted &lt;img&gt; \\\| Name # Fake heading/);
  assert.match(memo, /Live-source report/);
  assert.doesNotMatch(memo, /DEMO DATA/);
});

test('API exports the shared fixture memo without reaching the network', async () => {
  const response = await GET(new Request(`http://localhost/api/report?demo=1&q=${EXAMPLE_MINT}`));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const payload = await response.json();
  assert.equal(payload.report.memo, makeReport(demoSnapshot()).memo);
  const unknown = await GET(new Request('http://localhost/api/report?demo=1&q=UNKNOWN'));
  assert.equal(unknown.status, 404);
  assert.match((await unknown.json()).error, /bundled demo covers Jupiter/);
});

test('memo polish accepts only a vetted opening index and falls back on new text', async () => {
  const risk = makeReport(demoSnapshot()).risk;
  const approved = openingOptions(risk);
  const env = { OPENAI_API_KEY: 'test-placeholder' };
  const good = await polish(risk, env, async () => Response.json({ choices: [{ message: { content: '1' } }] }));
  const bad = await polish(risk, env, async () => Response.json({ choices: [{ message: { content: '99 million' } }] }));
  assert.equal(good, approved[1]);
  assert.equal(bad, approved[0]);
});
