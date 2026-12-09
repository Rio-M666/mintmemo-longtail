import type { Close, Match, MintAccount, Peer, Pool, Snapshot, Source, SourceKey } from './model.ts';
import { SECONDS_PER_DAY } from './risk.ts';

const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const NETWORK = '/onchain/networks/solana';

export function isMint(value: string): boolean {
  if (value.length < 32 || value.length > 44) return false;
  let number = 0n;
  for (const char of value) {
    const digit = BASE58.indexOf(char);
    if (digit === -1) return false;
    number = number * 58n + BigInt(digit);
  }
  const leadingZeroes = value.match(/^1*/)?.[0].length ?? 0;
  const bytes = number === 0n ? 0 : Math.ceil(number.toString(2).length / 8);
  return leadingZeroes + bytes === 32;
}

export class LookupError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export type Settings = {
  mode: Snapshot['mode'];
  apiKey: string;
  plan: 'demo' | 'pro';
  rpcUrl: string;
};

export function settings(env: NodeJS.ProcessEnv = process.env): Settings {
  const apiKey = env.COINGECKO_API_KEY?.trim() ?? '';
  return {
    mode: apiKey && env.MINTMEMO_DEMO !== '1' ? 'live' : 'demo',
    apiKey,
    plan: env.COINGECKO_API_PLAN?.trim().toLowerCase() === 'demo' ? 'demo' : 'pro',
    rpcUrl: env.SOLANA_RPC_URL?.trim() || 'https://api.mainnet-beta.solana.com',
  };
}

type RecordData = Record<string, unknown>;
function record(value: unknown): RecordData {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as RecordData : {};
}
function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}
function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}
function labels(value: unknown): string[] {
  return [...new Set(list(value).map(str).filter(Boolean))];
}
function numeric(value: unknown): number | null {
  if (!(typeof value === 'number' || (typeof value === 'string' && value.trim()))) return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}
function rawAmount(value: unknown): string | null {
  const text = str(value);
  return /^\d{1,20}$/.test(text) && BigInt(text) <= 18_446_744_073_709_551_615n ? text : null;
}
function attrs(value: unknown): RecordData {
  return record(record(record(value).data).attributes);
}
function date(value: unknown): string | null {
  const stamp = Date.parse(str(value));
  return Number.isFinite(stamp) ? new Date(stamp).toISOString() : null;
}
function authority(value: unknown): string | null | undefined {
  if (value === null) return null;
  const address = str(value);
  return isMint(address) ? address : undefined;
}
function unavailable(source: Source, note: string) {
  source.status = 'unavailable';
  source.note = note;
}

type Reply = { source: Source; body: unknown };

function clients(config: Settings, fetcher: typeof fetch) {
  async function request(url: string, init: RequestInit, source: Omit<Source, 'fetchedAt' | 'status'>): Promise<Reply> {
    const result: Source = { ...source, fetchedAt: '', status: 'ok' };
    try {
      const response = await fetcher(url, {
        ...init, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8_000),
      });
      if (!response.ok) {
        unavailable(result, `HTTP ${response.status}`);
        return { source: result, body: null };
      }
      return { source: result, body: await response.json() as unknown };
    } catch {
      unavailable(result, 'Network, timeout, or invalid JSON');
      return { source: result, body: null };
    } finally {
      result.fetchedAt = new Date().toISOString();
    }
  }

  function cg(endpoint: string, label: string, doc: string) {
    const host = config.plan === 'pro' ? 'pro-api.coingecko.com' : 'api.coingecko.com';
    return request(`https://${host}/api/v3${endpoint}`, {
      headers: { [`x-cg-${config.plan}-api-key`]: config.apiKey, accept: 'application/json' },
    }, { provider: 'CoinGecko', label, endpoint, docs: `https://docs.coingecko.com/reference/${doc}` });
  }

  async function rpc(method: string, label: string, params: unknown[]) {
    const reply = await request(config.rpcUrl, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({jsonrpc: '2.0', id: 1, method, params}),
    }, { provider: 'Solana RPC', label, endpoint: method, docs: `https://solana.com/docs/rpc/http/${method.toLowerCase()}` });
    const body = record(reply.body);
    if (reply.source.status === 'ok' && (body.error || !('result' in body))) {
      const code = record(body.error).code;
      unavailable(reply.source, typeof code === 'number' ? `RPC error ${code}` : 'Missing RPC result');
    }
    return { source: reply.source, body: record(body.result).value };
  }

  return { cg, rpc };
}

export async function searchLive(query: string, config: Settings, fetcher: typeof fetch = fetch) {
  const params = new URLSearchParams({ query, network: 'solana', include: 'base_token,quote_token' });
  const { source, body } = await clients(config, fetcher).cg(
    `/onchain/search/pools?${params}`, 'Search Pools & Tokens', 'search-pools',
  );
  if (source.status === 'unavailable' || !Array.isArray(record(body).data)) {
    throw new LookupError(`CoinGecko token search is unavailable${source.note ? ` (${source.note})` : ''}. Try a mint address or retry shortly.`, 502);
  }

  const normalized = query.toLowerCase().replace(/^\$/, '');
  const matchByMint = new Map<string, Match>();
  for (const item of list(record(body).included)) {
    const resource = record(item);
    if (resource.type !== 'token' || !str(resource.id).startsWith('solana_')) continue;
    const data = record(resource.attributes);
    const symbol = str(data.symbol);
    const name = str(data.name);
    const mint = str(data.address) || str(resource.id).slice('solana_'.length);
    if (!isMint(mint) || ![symbol.toLowerCase(), name.toLowerCase()].includes(normalized)) continue;
    matchByMint.set(mint, { mint, name: name || symbol, symbol });
  }
  return { source, matches: [...matchByMint.values()].slice(0, 12) };
}

function readPools(reply: Reply): Pool[] | null {
  const data = record(reply.body);
  if (reply.source.status !== 'ok') return null;
  if (!Array.isArray(data.data)) {
    unavailable(reply.source, 'Missing pool list');
    return null;
  }
  const dexes = new Map(list(data.included).map(record)
    .filter(row => row.type === 'dex')
    .map(row => [str(row.id), str(record(row.attributes).name)]));
  const pools = new Map<string, Pool>();
  for (const resource of list(data.data).map(record)) {
    const info = record(resource.attributes);
    const address = str(info.address);
    if (!isMint(address) || pools.has(address)) continue;
    const dexId = str(record(record(record(resource.relationships).dex).data).id);
    pools.set(address, {
      address, name: str(info.name) || address, dex: dexes.get(dexId) || dexId || 'Unavailable',
      liquidity: numeric(info.reserve_in_usd), volume: numeric(record(info.volume_usd).h24),
      fdv: numeric(info.fdv_usd), marketCap: numeric(info.market_cap_usd), createdAt: date(info.pool_created_at),
    });
  }
  if (data.data.length && !pools.size) {
    unavailable(reply.source, 'No valid pool addresses in response');
    return null;
  }
  return [...pools.values()].sort((a, b) => (b.liquidity ?? -1) - (a.liquidity ?? -1));
}

function readMint(reply: Reply): MintAccount | null {
  if (reply.source.status !== 'ok') return null;
  const data = record(record(reply.body).data);
  const parsed = record(data.parsed);
  if (reply.body === null || (parsed.type && parsed.type !== 'mint') ||
    (data.program && data.program !== 'spl-token' && data.program !== 'spl-token-2022')) {
    throw new LookupError('This address is not a Solana SPL token mint.', 404);
  }
  const info = record(parsed.info);
  if ((data.program !== 'spl-token' && data.program !== 'spl-token-2022') || parsed.type !== 'mint') {
    unavailable(reply.source, 'Mint could not be parsed');
    return null;
  }
  const decimals = numeric(info.decimals);
  return {
    program: data.program, mintAuthority: authority(info.mintAuthority), freezeAuthority: authority(info.freezeAuthority),
    supply: rawAmount(info.supply), decimals: decimals !== null && Number.isInteger(decimals) && decimals <= 255 ? decimals : null,
  };
}

function readBalances(reply: Reply): string[] | null {
  if (reply.source.status !== 'ok') return null;
  if (Array.isArray(reply.body)) {
    const balances = reply.body.map(row => rawAmount(record(row).amount));
    if (balances.every((amount): amount is string => amount !== null)) return balances;
  }
  unavailable(reply.source, 'Missing or invalid account amounts');
  return null;
}

function readCloses(reply: Reply): Close[] {
  if (reply.source.status !== 'ok') return [];
  const closes = new Map<number, Close>();
  const fetched = Date.parse(reply.source.fetchedAt) / 1000;
  const today = Math.floor(fetched / SECONDS_PER_DAY) * SECONDS_PER_DAY;
  for (const row of list(attrs(reply.body).ohlcv_list)) {
    const [time, , , , close] = list(row);
    const timestamp = numeric(time);
    const price = numeric(close);
    if (timestamp === null || price === null || price <= 0 || timestamp % SECONDS_PER_DAY !== 0) continue;
    if (timestamp < today && timestamp >= today - 30 * SECONDS_PER_DAY) closes.set(timestamp, { timestamp, price });
  }
  return [...closes.values()].sort((a, b) => a.timestamp - b.timestamp);
}

async function historyFor(
  mint: string, pools: Pool[] | null, tokenChart: Promise<Reply> | null, cg: ReturnType<typeof clients>['cg'],
) {
  const query = 'limit=30&currency=usd&include_empty_intervals=false';
  const token = await tokenChart;
  const tokenCloses = token ? readCloses(token) : [];
  if (token && tokenCloses.length) return { source: token.source, label: 'token OHLCV', closes: tokenCloses };
  const pool = pools?.[0];
  if (!pool) {
    if (token?.source.status === 'ok') unavailable(token.source, 'No completed daily candles');
    return { source: token?.source, label: 'token OHLCV', closes: [] };
  }
  const { source, body } = await cg(
    `${NETWORK}/pools/${pool.address}/ohlcv/day?${query}&token=${mint}`,
    'Pool OHLCV by Pool Address', 'pool-ohlcv-contract-address',
  );
  const closes = readCloses({ source, body });
  if (!closes.length && source.status === 'ok') unavailable(source, 'No completed daily candles');
  return { source, label: `${pool.dex} ${pool.name} pool OHLCV`, closes };
}

async function listedPeers(
  id: string, cg: ReturnType<typeof clients>['cg'], sources: Snapshot['sources'],
) {
  const listing = await cg(
    `/coins/${encodeURIComponent(id)}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false&sparkline=false`,
    'Coin Data by ID', 'coins-id',
  );
  sources.listing = listing.source;
  const all = labels(record(listing.body).categories);
  if (!all.length) return { categories: all, peers: null };
  const categories = await cg('/coins/categories/list', 'Coins Categories List', 'coins-categories-list');
  sources.categories = categories.source;
  const lookup = new Map(list(categories.body).map(record).map(row => [str(row.name).toLowerCase(), str(row.category_id)]));
  const ranked = [...all.filter(name => !/ecosystem/i.test(name)), ...all];
  const name = ranked.find(category => lookup.get(category.toLowerCase()));
  if (!name) return { categories: all, peers: null };

  const params = new URLSearchParams({
    category: lookup.get(name.toLowerCase())!, vs_currency: 'usd', order: 'market_cap_desc', per_page: '6', page: '1',
  });
  const peers = await cg(`/coins/markets?${params}`, 'Category Coin Markets', 'coins-markets');
  sources.peers = peers.source;
  const items: Peer[] = list(peers.body).map(record).filter(row => str(row.id) !== id && str(row.name))
    .slice(0, 3).map(row => ({
      name: str(row.name), symbol: str(row.symbol).toUpperCase(),
      marketCap: numeric(row.market_cap), volume: numeric(row.total_volume),
    }));
  return { categories: all, peers: items.length ? { category: name, items } : null };
}

export async function fetchSnapshot(mint: string, config: Settings, fetcher: typeof fetch = fetch): Promise<Snapshot> {
  if (!isMint(mint)) throw new LookupError('Enter a valid Solana mint address.', 400);
  const { cg, rpc } = clients(config, fetcher);
  const path = `${NETWORK}/tokens/${mint}`;
  const tokenChart = config.plan === 'pro' ? cg(
    `${path}/ohlcv/day?limit=30&currency=usd&include_empty_intervals=false`,
    'Token OHLCV by Token Address', 'token-ohlcv-token-address',
  ) : null;
  const [tokenReply, infoReply, poolReply, mintReply, holderReply] = await Promise.all([
    cg(path, 'Token Data by Token Address', 'token-data-contract-address'),
    cg(`${path}/info`, 'Token Info by Token Address', 'token-info-contract-address'),
    cg(`${path}/pools?include=dex&page=1`, 'Top Pools by Token Address', 'top-pools-contract-address'),
    rpc('getAccountInfo', 'Parsed mint account', [mint, { encoding: 'jsonParsed', commitment: 'finalized' }]),
    rpc('getTokenLargestAccounts', 'Largest token accounts', [mint, { commitment: 'finalized' }]),
  ]);
  const sources: Snapshot['sources'] = {
    token: tokenReply.source, info: infoReply.source, pools: poolReply.source,
    mint: mintReply.source, holders: holderReply.source,
  };
  const token = attrs(tokenReply.body);
  const info = attrs(infoReply.body);
  if (!Object.keys(token).length && tokenReply.source.status === 'ok') unavailable(tokenReply.source, 'Missing token data');
  if (!Object.keys(info).length && infoReply.source.status === 'ok') unavailable(infoReply.source, 'Missing token metadata');
  const account = readMint(mintReply);
  const largestAccounts = readBalances(holderReply);
  const pools = readPools(poolReply);
  if (!account && tokenReply.source.status !== 'ok' && infoReply.source.status !== 'ok') {
    throw new LookupError('The mint could not be verified. Check the address, CoinGecko key and plan, or Solana RPC connection.', 502);
  }
  const id = str(info.coingecko_coin_id) || str(token.coingecko_coin_id);
  const [chart, comparisons] = await Promise.all([
    historyFor(mint, pools, tokenChart, cg),
    id ? listedPeers(id, cg, sources) : Promise.resolve({ categories: [], peers: null }),
  ]);
  if (chart.source) sources.history = chart.source;
  const onchainCategories = labels(info.categories);
  const categories = [...new Set([...comparisons.categories, ...onchainCategories])];
  const categorySources: SourceKey[] = [];
  if (comparisons.categories.length) categorySources.push('listing');
  if (onchainCategories.length) categorySources.push('info');
  return {
    mode: 'live', account, largestAccounts, pools, categories, categorySources,
    peers: comparisons.peers,
    history: chart.closes.length ? { label: chart.label, closes: chart.closes } : null,
    token: {
      mint, name: str(info.name) || str(token.name) || 'Solana token',
      symbol: (str(info.symbol) || str(token.symbol)).toUpperCase(),
      price: numeric(token.price_usd), fdv: numeric(token.fdv_usd), liquidity: numeric(token.total_reserve_in_usd),
      volume: numeric(record(token.volume_usd).h24), marketCap: numeric(token.market_cap_usd),
    },
    sources,
  };
}
