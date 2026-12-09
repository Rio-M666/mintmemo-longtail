import { DEMO_LABEL, LEVEL_LABEL, tokenAmount, usd } from './format.ts';
import type { Assessment, Snapshot, SourceKey } from './model.ts';

const SOURCE_ORDER: SourceKey[] = ['token', 'info', 'pools', 'history', 'mint', 'holders', 'listing', 'categories', 'peers', 'search'];
export const COINGECKO = 'https://www.coingecko.com/en/api';
export const GECKOTERMINAL = 'https://www.geckoterminal.com/';

function markdown(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/[\\`*_\[\]|]/g, '\\$&');
}

export function openingOptions(risk: Assessment): string[] {
  const high = risk.checks.filter(check => check.level === 'high').map(check => check.label.toLowerCase());
  const moderate = risk.checks.filter(check => check.level === 'medium').map(check => check.label.toLowerCase());
  const highest = high.length ? high : moderate;
  const focus = new Intl.ListFormat('en-US').format(highest);
  if (risk.score === null) return ['Available evidence was insufficient to score the mint.'];

  const options = highest.length ? [
    `Review ${focus} first.`,
    `The highest-severity findings involve ${focus}.`,
  ] : ['All evaluated checks fall within the lower-risk bands of this rubric.'];
  if (risk.checked < risk.checks.length) {
    options.push('The assessment has gaps. Review the unknown checks and their source notes before interpreting the score.');
  }
  return options;
}

export function renderMemo(snapshot: Snapshot, risk: Assessment, summary = openingOptions(risk)[0]): string {
  const { token, account, pools, sources } = snapshot;
  const keys = SOURCE_ORDER.filter(key => sources[key]);
  const cite = (...ids: SourceKey[]) => Array.from(new Set(ids)).map(id => {
    const source = sources[id];
    return source ? `[S${keys.indexOf(id) + 1}](${source.docs})` : '';
  }).filter(Boolean).join(' ');
  const mintRef = cite('mint');
  const tokenRef = cite('token');
  const poolRef = cite('pools');
  const identityRef = cite(...(['info', 'token', 'search', 'mint'] satisfies SourceKey[]).filter(key => sources[key]?.status === 'ok'));
  const coverageRef = cite(...risk.checks.filter(check => check.level !== 'unknown').flatMap(check => check.sources));
  const allCheckRefs = cite(...risk.checks.flatMap(check => check.sources));
  const status = (value: string | null | undefined) => value === undefined ? 'Unavailable' : value ? `\`${value}\`` : 'Revoked';
  const name = markdown(token.name);
  const symbol = markdown(token.symbol);
  const score = risk.score === null ? 'Unscored' : `${risk.score}/100 · ${LEVEL_LABEL[risk.level]}`;
  const lines = [
    `# ${name}${symbol ? ` (${symbol})` : ''} · MintMemo`,
    '',
    snapshot.mode === 'demo' ? `> **${DEMO_LABEL}**. Figures, authorities and timestamps are illustrative fixtures.` : '> Live-source report · Solana mainnet',
    '',
    `**Mint** \`${token.mint}\` ${identityRef}`.trimEnd(),
    `**Risk score** ${score} ${coverageRef}`.trimEnd(),
    `**Coverage** ${risk.checked}/${risk.checks.length} checks evaluated ${allCheckRefs}`.trimEnd(),
    '',
    markdown(summary),
    risk.checked < risk.checks.length
      ? 'The score is provisional because some checks are unknown.'
      : 'The score weights evaluated checks by severity.',
    '',
    '## Market snapshot',
    '',
    `- USD price ${usd(token.price)} ${tokenRef}`,
    `- Tracked USD reserves ${usd(token.liquidity)} ${tokenRef}`,
    `- 24h volume ${usd(token.volume)} ${tokenRef}`,
    `- Fully diluted valuation ${usd(token.fdv)} ${tokenRef}`,
    `- Reported market cap ${usd(token.marketCap)} ${tokenRef}`,
    `- Categories ${snapshot.categories.map(markdown).join(', ') || 'Unavailable'} ${cite(...snapshot.categorySources)}`,
    '',
    '## Risk checks',
    '',
    '| Check | Level | Observed figure | Evidence |',
    '| :--- | :--- | ---: | :--- |',
    ...risk.checks.map(check => (
      `| ${check.label} | ${LEVEL_LABEL[check.level]} | ${markdown(check.figure)} | ${markdown(check.detail)} ${cite(...check.sources)} |`
    )),
    '',
    '## On-chain controls',
    '',
    `- Token program ${account?.program ?? 'Unavailable'} ${mintRef}`,
    `- Mint authority ${status(account?.mintAuthority)} ${mintRef}`,
    `- Freeze authority ${status(account?.freezeAuthority)} ${mintRef}`,
    `- Supply ${tokenAmount(account?.supply ?? null, account?.decimals ?? null)} tokens${account?.supply ? ` (${account.supply} raw units)` : ''} ${mintRef}`,
    `- Decimals ${account?.decimals ?? 'Unavailable'} ${mintRef}`,
    '',
    '## Indexed pools',
    '',
  ];
  if (pools?.length) {
    lines.push(
      '| Pool | DEX | Liquidity | 24h volume | FDV | Market cap | Created at (UTC) | Source |',
      '| :--- | :--- | ---: | ---: | ---: | ---: | :--- | :--- |',
      ...pools.map(pool => {
        const poolName = markdown(pool.name);
        const label = snapshot.mode === 'live' ? `[${poolName}](https://www.geckoterminal.com/solana/pools/${pool.address})` : poolName;
        return `| ${label} | ${markdown(pool.dex)} | ${usd(pool.liquidity)} | ${usd(pool.volume)} | ${usd(pool.fdv)} | ${usd(pool.marketCap)} | ${pool.createdAt ?? 'Unavailable'} | ${poolRef} |`;
      }),
    );
  } else {
    lines.push(pools ? `No pools were returned. ${poolRef}` : `Pool data is unavailable. ${poolRef}`);
  }
  lines.push('', '## Category comparables', '');
  if (snapshot.peers?.items.length) {
    lines.push(
      `Category market leaders for ${markdown(snapshot.peers.category)}. Peers may trade on other networks. ${cite('listing', 'categories', 'peers')}`,
      '',
      '| Comparable | Market cap | 24h volume | Source |',
      '| :--- | ---: | ---: | :--- |',
      ...snapshot.peers.items.map(peer => (
        `| ${markdown(peer.name)} (${markdown(peer.symbol)}) | ${usd(peer.marketCap)} | ${usd(peer.volume)} | ${cite('peers')} |`
      )),
    );
  } else {
    lines.push(`Category comparables are unavailable. ${cite('info', 'listing', 'categories', 'peers')}`);
  }
  lines.push('', '## Sources', '');
  for (const [index, key] of keys.entries()) {
    const source = sources[key]!;
    const time = snapshot.mode === 'demo' ? 'Fixture timestamp' : source.status === 'ok' ? 'Fetched at' : 'Attempted at';
    const status = source.note ? ` · ${markdown(source.note)}` : '';
    lines.push(`- **S${index + 1}** ${source.provider} · [${source.label}](${source.docs}) · \`${source.endpoint}\` · ${time} ${source.fetchedAt} · ${source.status}${status}`);
  }
  lines.push('', `[Data provided by CoinGecko](${COINGECKO}) · [On-chain data provided by GeckoTerminal](${GECKOTERMINAL})`, '');
  return lines.map(line => line.trimEnd()).join('\n');
}
