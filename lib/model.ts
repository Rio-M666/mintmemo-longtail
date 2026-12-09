export type Mode = 'demo' | 'live';
export type SourceKey = 'token' | 'info' | 'pools' | 'history' | 'mint' | 'holders' | 'listing' | 'categories' | 'peers' | 'search';

export type Source = {
  provider: 'CoinGecko' | 'Solana RPC';
  label: string;
  endpoint: string;
  docs: string;
  fetchedAt: string;
  status: 'ok' | 'unavailable';
  note?: string;
};

export type Pool = {
  address: string;
  name: string;
  dex: string;
  liquidity: number | null;
  volume: number | null;
  fdv: number | null;
  marketCap: number | null;
  createdAt: string | null;
};

export type MintAccount = {
  program: 'spl-token' | 'spl-token-2022';
  mintAuthority: string | null | undefined;
  freezeAuthority: string | null | undefined;
  supply: string | null;
  decimals: number | null;
};

export type Match = { mint: string; name: string; symbol: string };
export type Peer = { name: string; symbol: string; marketCap: number | null; volume: number | null };
export type Close = { timestamp: number; price: number };

export type Snapshot = {
  mode: Mode;
  token: Match & {
    price: number | null;
    liquidity: number | null;
    volume: number | null;
    fdv: number | null;
    marketCap: number | null;
  };
  categories: string[];
  categorySources: SourceKey[];
  peers: { category: string; items: Peer[] } | null;
  pools: Pool[] | null;
  history: { label: string; closes: Close[] } | null;
  account: MintAccount | null;
  largestAccounts: string[] | null;
  sources: Partial<Record<SourceKey, Source>>;
};

export type Level = 'low' | 'medium' | 'high' | 'unknown';
export type Check = {
  id: string;
  label: string;
  level: Level;
  figure: string;
  detail: string;
  sources: SourceKey[];
  weight: number;
};
export type Assessment = { score: number | null; level: Level; checked: number; checks: Check[] };
export type Report = { snapshot: Snapshot; risk: Assessment; memo: string; summary: string };
export type Lookup = { kind: 'report'; report: Report } | { kind: 'matches'; matches: Match[]; source: Source; mode: Mode };
