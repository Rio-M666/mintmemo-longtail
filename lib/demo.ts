import type { Match, Snapshot, Source, SourceKey } from './model.ts';

export const EXAMPLE_MINT = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
const EXAMPLE: Match = { mint: EXAMPLE_MINT, name: 'Jupiter', symbol: 'JUP' };
const TOKEN_PATH = `/onchain/networks/solana/tokens/${EXAMPLE_MINT}`;

const captured = '2026-12-09T06:30:00.000Z';
function fixtureSource(label: string, endpoint: string, doc: string, fetchedAt = captured): Source {
  const solana = !endpoint.startsWith('/');
  return {
    provider: solana ? 'Solana RPC' : 'CoinGecko', label, endpoint, fetchedAt, status: 'ok',
    docs: solana ? `https://solana.com/docs/rpc/http/${doc}` : `https://docs.coingecko.com/reference/${doc}`,
  };
}

export const demoSearchSource = fixtureSource('Search Pools & Tokens', '/onchain/search/pools?network=solana', 'search-pools');

export function demoMatches(query: string): Match[] {
  const label = query.toLowerCase();
  return query === EXAMPLE.mint || label === EXAMPLE.name.toLowerCase() || label === EXAMPLE.symbol.toLowerCase()
    ? [EXAMPLE]
    : [];
}

export function demoSnapshot(): Snapshot {
  const sources: Partial<Record<SourceKey, Source>> = {
    token: fixtureSource('Token Data by Token Address', TOKEN_PATH, 'token-data-contract-address'),
    info: fixtureSource('Token Info by Token Address', `${TOKEN_PATH}/info`, 'token-info-contract-address'),
    pools: fixtureSource('Top Pools by Token Address', `${TOKEN_PATH}/pools?include=dex&page=1`, 'top-pools-contract-address'),
    history: fixtureSource('Token OHLCV by Token Address', `${TOKEN_PATH}/ohlcv/day?limit=30&currency=usd`, 'token-ohlcv-token-address'),
    mint: fixtureSource('Parsed mint account', 'getAccountInfo', 'getaccountinfo', '2026-12-09T06:30:01.000Z'),
    holders: fixtureSource('Largest token accounts', 'getTokenLargestAccounts', 'gettokenlargestaccounts', '2026-12-09T06:30:01.000Z'),
    listing: fixtureSource('Coin Data by ID', '/coins/jupiter-exchange-solana', 'coins-id'),
    categories: fixtureSource('Coins Categories List', '/coins/categories/list', 'coins-categories-list'),
    peers: fixtureSource('Category Coin Markets', '/coins/markets?category=decentralized-exchange&vs_currency=usd', 'coins-markets'),
  };
  return {
    mode: 'demo',
    token: { ...EXAMPLE, price: 0.6842, liquidity: 14_820_400, volume: 8_302_820, fdv: 4_789_400_000, marketCap: 1_935_612_000 },
    categories: ['Decentralized Exchange (DEX)', 'Solana Ecosystem'],
    categorySources: ['listing'],
    peers: {
      category: 'Decentralized Exchange (DEX)',
      items: [
        { name: 'Raydium', symbol: 'RAY', marketCap: 613_000_000, volume: 21_240_000 },
        { name: 'Orca', symbol: 'ORCA', marketCap: 121_000_000, volume: 5_220_000 },
        { name: 'Meteora', symbol: 'MET', marketCap: 109_000_000, volume: 7_380_000 },
      ],
    },
    pools: [
      { address: 'demo-raydium', name: 'JUP / SOL', dex: 'Raydium', liquidity: 6_142_300, volume: 4_057_100,
        fdv: 4_790_800_000, marketCap: 1_936_177_800, createdAt: '2024-01-31T15:00:00.000Z' },
      { address: 'demo-orca', name: 'JUP / USDC', dex: 'Orca', liquidity: 4_876_200, volume: 2_561_420,
        fdv: 4_788_700_000, marketCap: 1_935_329_100, createdAt: '2024-02-02T11:30:00.000Z' },
      { address: 'demo-meteora', name: 'JUP / SOL', dex: 'Meteora', liquidity: 3_801_900, volume: 1_684_300,
        fdv: 4_789_400_000, marketCap: 1_935_612_000, createdAt: '2024-05-18T09:25:00.000Z' },
    ],
    history: {
      label: 'token OHLCV',
      closes: [0.591, 0.62, 0.583, 0.599, 0.648, 0.599, 0.586, 0.634, 0.681, 0.642,
        0.666, 0.597, 0.634, 0.682, 0.704, 0.659, 0.626, 0.662, 0.612, 0.695,
        0.647, 0.635, 0.689, 0.728, 0.651, 0.676, 0.714, 0.663, 0.702, 0.681].map((price, index) => ({
        timestamp: Date.UTC(2026, 10, 9 + index) / 1000, price,
      })),
    },
    account: { program: 'spl-token', mintAuthority: EXAMPLE_MINT, freezeAuthority: null, supply: '7000000000000000', decimals: 6 },
    largestAccounts: ['930000000000000', '550000000000000', '480000000000000', '420000000000000', '300000000000000',
      '220000000000000', '160000000000000', '110000000000000', '100000000000000', '80000000000000'],
    sources,
  };
}
