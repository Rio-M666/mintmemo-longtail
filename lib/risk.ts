import { decimal, usd } from './format.ts';
import type { Assessment, Check, Level, Snapshot, SourceKey } from './model.ts';

export const SECONDS_PER_DAY = 86_400;

const CHECKS = {
  liquidity: { label: 'Liquidity depth', weight: 20 },
  valuation: { label: 'FDV / liquidity', weight: 12 },
  turnover: { label: 'Volume / liquidity', weight: 8 },
  pools: { label: 'Indexed pool count', weight: 6 },
  age: { label: 'Oldest indexed pool', weight: 6 },
  mint: { label: 'Mint authority', weight: 14 },
  freeze: { label: 'Freeze authority', weight: 12 },
  concentration: { label: 'Token-account concentration', weight: 14 },
  volatility: { label: 'Daily price volatility', weight: 8 },
} as const;

export function volatility(snapshot: Snapshot) {
  const closes = snapshot.history?.closes ?? [];
  const returns: number[] = [];
  for (let index = 1; index < closes.length; index++) {
    const current = closes[index];
    const previous = closes[index - 1];
    if (current.timestamp - previous.timestamp !== SECONDS_PER_DAY) continue;
    const change = (Math.log(current.price) - Math.log(previous.price)) * 100;
    if (Number.isFinite(change)) returns.push(change);
  }
  if (returns.length < 7) return { percent: null, count: returns.length };
  const mean = returns.reduce((sum, change) => sum + change, 0) / returns.length;
  const variance = returns.reduce((sum, change) => sum + (change - mean) ** 2, 0) / (returns.length - 1);
  return { percent: Math.sqrt(variance), count: returns.length };
}

function above(value: number | null, medium: number, high: number): Level {
  if (value === null) return 'unknown';
  if (value >= high) return 'high';
  return value >= medium ? 'medium' : 'low';
}

function below(value: number | null, medium: number, high: number): Level {
  if (value === null) return 'unknown';
  if (value < high) return 'high';
  return value < medium ? 'medium' : 'low';
}

function ratio(numerator: number | null, denominator: number | null): number | null {
  if (numerator === null || denominator === null || denominator <= 0) return null;
  const value = numerator / denominator;
  return Number.isFinite(value) ? value : null;
}

function check(
  id: keyof typeof CHECKS, level: Level, figure: string, detail: string, ...sources: SourceKey[]
): Check {
  return { id, ...CHECKS[id], level, figure, detail, sources };
}

function authority(kind: 'mint' | 'freeze', key: string | null | undefined): Check {
  const action = kind === 'mint' ? 'issue more tokens' : 'freeze token accounts';
  if (key === undefined) return check(kind, 'unknown', 'Unavailable', 'The parsed mint did not establish authority status.', 'mint');
  if (key === null) return check(kind, 'low', 'Revoked', 'Parsed mint records a null authority.', 'mint');
  return check(kind, 'high', 'Active', `${key} can ${action}.`, 'mint');
}

export function assess(snapshot: Snapshot): Assessment {
  const { liquidity, volume, fdv } = snapshot.token;
  const valuation = ratio(fdv, liquidity);
  const turnover = ratio(volume, liquidity);
  const poolCount = snapshot.pools?.length ?? null;
  const poolFetch = Date.parse(snapshot.sources.pools?.fetchedAt ?? '');
  const ages = (snapshot.pools ?? []).flatMap(pool => {
    const creation = Date.parse(pool.createdAt ?? '');
    return creation <= poolFetch ? [Math.floor((poolFetch - creation) / 86_400_000)] : [];
  });
  const age = ages.length ? Math.max(...ages) : null;
  const supply = snapshot.account?.supply;
  const balances = (snapshot.largestAccounts ?? []).map(BigInt).sort((a, b) => a > b ? -1 : a < b ? 1 : 0).slice(0, 10);
  const total = balances.reduce((sum, balance) => sum + balance, 0n);
  const rawSupply = supply === null || supply === undefined ? 0n : BigInt(supply);
  const concentration = rawSupply > 0n && balances.length && total <= rawSupply
    ? Number(total) / Number(rawSupply) * 100
    : null;
  const concentrationLevel = concentration === null ? 'unknown'
    : total * 2n >= rawSupply ? 'high' : total * 4n >= rawSupply ? 'medium' : 'low';
  const vol = volatility(snapshot);

  const checks = [
    check('liquidity', below(liquidity, 250_000, 50_000), usd(liquidity),
      'Total tracked USD reserves for the mint.', 'token'),
    check('valuation', above(valuation, 25, 100), valuation === null ? 'Unavailable' : `${decimal(valuation, 4)}×`,
      `${usd(fdv)} FDV / ${usd(liquidity)} tracked reserves.`, 'token'),
    check('turnover', turnover !== null && turnover < 0.03 ? 'medium' : above(turnover, 2, 5),
      turnover === null ? 'Unavailable' : `${decimal(turnover, 4)}×`,
      `${usd(volume)} in 24h volume / ${usd(liquidity)} tracked reserves.`, 'token'),
    check('pools', below(poolCount, 3, 2), poolCount === null ? 'Unavailable' : decimal(poolCount, 0),
      'Distinct pools on the first page of CoinGecko results.', 'pools'),
    check('age', below(age, 30, 7), age === null ? 'Unavailable' : `${age} days`,
      'Age of the oldest dated pool on the first page, at fetch time.', 'pools'),
    authority('mint', snapshot.account?.mintAuthority),
    authority('freeze', snapshot.account?.freezeAuthority),
    check('concentration', concentrationLevel,
      concentration === null ? 'Unavailable' : `${decimal(concentration, 4)}%`,
      concentration === null
        ? 'Requires positive mint supply and compatible largest-account balances.'
        : `Largest ${balances.length} token accounts hold ${total} of ${rawSupply} raw units. Vaults may be included.`,
      'holders', 'mint'),
    check('volatility', above(vol.percent, 7, 15),
      vol.percent === null ? 'Unavailable' : `${decimal(vol.percent, 4)}%`,
      `Sample deviation of ${vol.count} adjacent daily log returns${snapshot.history ? ` from ${snapshot.history.label}` : ''}.`,
      'history'),
  ];
  const assessed = checks.filter(item => item.level !== 'unknown');
  const weight = assessed.reduce((sum, item) => sum + item.weight, 0);
  const points = assessed.reduce((sum, item) => sum + item.weight * (item.level === 'high' ? 1 : item.level === 'medium' ? 0.5 : 0), 0);
  const score = weight ? Math.round(100 * points / weight) : null;
  return { score, level: above(score, 20, 50), checked: assessed.length, checks };
}
