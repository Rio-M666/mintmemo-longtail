import assert from 'node:assert/strict';
import test from 'node:test';
import { EXAMPLE_MINT } from '../lib/demo.ts';
import { fetchSnapshot, isMint, searchLive, settings } from '../lib/providers.ts';
import { assess, SECONDS_PER_DAY } from '../lib/risk.ts';

const pool = 'So11111111111111111111111111111111111111112';
const env = {
  COINGECKO_API_KEY: 'test-placeholder', COINGECKO_API_PLAN: 'demo', SOLANA_RPC_URL: 'https://rpc.example.invalid/key',
};

test('both API plan headers are supported and ticker ambiguity is retained', async () => {
  for (const plan of ['demo', 'pro']) {
    const config = settings({ ...env, COINGECKO_API_PLAN: plan });
    const result = await searchLive('JUP', config, async (input, options) => {
      const url = new URL(String(input));
      assert.equal(url.hostname, plan === 'pro' ? 'pro-api.coingecko.com' : 'api.coingecko.com');
      assert.equal(new Headers(options?.headers).get(`x-cg-${plan}-api-key`), env.COINGECKO_API_KEY);
      assert.equal(url.searchParams.get('network'), 'solana');
      return Response.json({
        data: [],
        included: [EXAMPLE_MINT, pool].map((address, index) => ({
          type: 'token', id: `solana_${address}`, attributes: { address, name: `Jupiter ${index}`, symbol: 'JUP' },
        })),
      });
    });
    assert.equal(result.matches.length, 2);
    assert.ok(result.source.fetchedAt.endsWith('Z'));
    assert.doesNotMatch(result.source.endpoint, /test-placeholder/);
  }
  assert.equal(isMint(EXAMPLE_MINT), true);
  assert.equal(isMint('1'.repeat(33)), false);
  assert.equal(isMint('I'.repeat(44)), false);
  assert.equal(isMint('z'.repeat(44)), false);
});

test('Demo key reads live HTTP data, preserves partial RPC failures and requests the correct pool token', async () => {
  const today = Math.floor(Date.now() / 1_000 / SECONDS_PER_DAY) * SECONDS_PER_DAY;
  const requests: string[] = [];
  const snapshot = await fetchSnapshot(EXAMPLE_MINT, settings(env), async (input, options) => {
    const url = new URL(String(input));
    const pathname = url.pathname;
    requests.push(pathname);
    if (url.origin === 'https://rpc.example.invalid') {
      const call = JSON.parse(String(options?.body));
      if (call.method === 'getTokenLargestAccounts') return Response.json({ error: { code: -32005 } });
      assert.deepEqual(call.params, [EXAMPLE_MINT, { encoding: 'jsonParsed', commitment: 'finalized' }]);
      return Response.json({ result: { value: { data: { program: 'spl-token-2022', parsed: { type: 'mint', info: {
        mintAuthority: EXAMPLE_MINT, freezeAuthority: null, decimals: 6, supply: '18446744073709551615',
      } } } } } });
    }
    if (pathname.endsWith('/pools')) {
      return Response.json({ data: [{
        attributes: { address: pool, reserve_in_usd: '3000.50', market_cap_usd: null, pool_created_at: '2024-01-01T00:00:00Z' },
        relationships: { dex: { data: { id: 'orca' } } },
      }], included: [{ type: 'dex', id: 'orca', attributes: { name: 'Orca' } }] });
    }
    if (pathname.endsWith('/ohlcv/day')) {
      assert.equal(url.searchParams.get('token'), EXAMPLE_MINT);
      const rows = Array.from({ length: 10 }, (_, index) => [today - index * SECONDS_PER_DAY, 0, 0, 0, 32 - index]);
      return Response.json({ data: { attributes: { ohlcv_list: rows } } });
    }
    if (pathname.endsWith('/info')) return Response.json({ data: { attributes: {
      name: 'Jupiter', symbol: 'jup', coingecko_coin_id: 'example-coin', categories: ['On-chain category'],
    } } });
    if (pathname.endsWith('/coins/example-coin')) {
      return Response.json({ categories: ['Solana Ecosystem', 'Decentralized Exchange (DEX)'] });
    }
    if (pathname.endsWith('/coins/categories/list')) {
      return Response.json([{ category_id: 'dex', name: 'Decentralized Exchange (DEX)' }]);
    }
    if (pathname.endsWith('/coins/markets')) {
      assert.equal(url.searchParams.get('category'), 'dex');
      return Response.json([
        { id: 'example-coin', name: 'Jupiter', symbol: 'jup', market_cap: 2000, total_volume: 300 },
        { id: 'example-peer', name: 'Orca', symbol: 'orca', market_cap: 1000, total_volume: 150 },
      ]);
    }
    return Response.json({ data: { attributes: { total_reserve_in_usd: '3000.50', volume_usd: { h24: '177.5' }, market_cap_usd: null } } });
  });

  assert.equal(snapshot.mode, 'live');
  assert.equal(snapshot.pools?.[0]?.dex, 'Orca');
  assert.equal(snapshot.token.marketCap, null);
  assert.equal(snapshot.account?.supply, '18446744073709551615');
  assert.equal(snapshot.sources.holders?.note, 'RPC error -32005');
  assert.equal(snapshot.sources.holders?.endpoint, 'getTokenLargestAccounts');
  assert.equal(snapshot.history?.closes.length, 9);
  assert.equal(snapshot.history?.closes.at(-1)?.timestamp, today - SECONDS_PER_DAY);
  assert.equal(assess(snapshot).checks.find(check => check.id === 'concentration')?.level, 'unknown');
  assert.deepEqual(snapshot.categories, ['Solana Ecosystem', 'Decentralized Exchange (DEX)', 'On-chain category']);
  assert.deepEqual(snapshot.peers?.items, [{ name: 'Orca', symbol: 'ORCA', marketCap: 1000, volume: 150 }]);
  assert.ok(requests.some(path => path.includes('/pools/') && path.endsWith('/ohlcv/day')));
});
