'use client';

import { useRef, useState } from 'react';
import type { CSSProperties, FormEvent, KeyboardEvent, ReactNode } from 'react';
import { EXAMPLE_MINT } from '../lib/demo.ts';
import { compactUsd, DEMO_LABEL, LEVEL_LABEL, shortAddress, tokenAmount, usd } from '../lib/format.ts';
import { COINGECKO, GECKOTERMINAL } from '../lib/memo.ts';
import type { Level, Lookup, Mode, Report, Snapshot, SourceKey } from '../lib/model.ts';
import { SECONDS_PER_DAY } from '../lib/risk.ts';

const TABS = ['Overview', 'Pools', 'Memo', 'Sources'] as const;
type Tab = typeof TABS[number];

function Mark() {
  return <span className="brand-icon" aria-hidden="true"><i /><i /><i /></span>;
}

function Status({ mode }: { mode: Mode }) {
  return <span className={`mode-badge ${mode}`}><i aria-hidden="true" />{mode === 'demo' ? DEMO_LABEL : 'Live sources'}</span>;
}

function Severity({ level }: { level: Level }) {
  return <span className={`severity ${level}`}><i aria-hidden="true" />{LEVEL_LABEL[level]}</span>;
}

function SourceRefs({ snapshot, ids, compact = false }: { snapshot: Snapshot; ids: SourceKey[]; compact?: boolean }) {
  const refs = [...new Set(ids)].flatMap(id => snapshot.sources[id] ? [snapshot.sources[id]!] : []);
  if (!refs.length) return <span className="missing-source">Source unavailable</span>;
  return <span className="source-refs">
    {refs.map(source => (
      <a key={source.endpoint} href={source.docs} target="_blank" rel="noreferrer"
        title={`${source.endpoint} · ${source.fetchedAt}${source.note ? ` · ${source.note}` : ''}`}>
        {compact ? source.provider : source.label}
        {compact ? <span aria-hidden="true"> ↗</span>
          : <> · <time dateTime={source.fetchedAt}>{source.fetchedAt.replace('T', ' ').replace(/(?:\.000)?Z$/, ' UTC')}</time></>}
      </a>
    ))}
  </span>;
}

function MarketCards({ snapshot }: { snapshot: Snapshot }) {
  const { token } = snapshot;
  const metrics = [
    { label: 'Token price', value: token.price, short: false },
    { label: 'Tracked liquidity', value: token.liquidity, short: true },
    { label: '24h volume', value: token.volume, short: true },
    { label: 'Fully diluted valuation', value: token.fdv, short: true },
    { label: 'Market cap', value: token.marketCap, short: true },
  ];
  return <dl className="market-cards">
    {metrics.map(metric => <div className="metric" key={metric.label}>
      <dt>{metric.label}</dt>
      <dd className="metric-value" title={usd(metric.value)}>{metric.short ? compactUsd(metric.value) : usd(metric.value)}</dd>
      <dd><SourceRefs snapshot={snapshot} ids={['token']} compact /></dd>
    </div>)}
  </dl>;
}

function Scorecard({ report }: { report: Report }) {
  const { risk } = report;
  const filled = risk.score ?? 0;
  const levels: Level[] = ['high', 'medium', 'low', 'unknown'];
  return <section className="section-card scorecard">
    <div className="card-heading">
      <h3>Risk scorecard</h3>
      <Severity level={risk.level} />
    </div>
    <div className="score-value">
      {risk.score === null ? <strong className="unscored">Unscored</strong> : <><strong>{risk.score}</strong><span>/ 100</span></>}
    </div>
    <div className={`score-track ${risk.level}`}>
      <span style={{ width: `${filled}%` }} />
    </div>
    <p className="score-coverage">{risk.checked} of {risk.checks.length} checks evaluated{risk.checked < risk.checks.length ? ' · Provisional' : ''}</p>
    <a className="score-evidence" href="#risk-checks">Check evidence ↓</a>
    <dl className="severity-counts">
      {levels.map(level => <div key={level}><dt><Severity level={level} /></dt>
        <dd>{risk.checks.filter(check => check.level === level).length}</dd></div>)}
    </dl>
  </section>;
}

function MintFacts({ snapshot }: { snapshot: Snapshot }) {
  const account = snapshot.account;
  const mintStatus = account?.mintAuthority === undefined ? 'Unavailable' : account.mintAuthority === null ? 'Revoked' : 'Active';
  const freezeStatus = account?.freezeAuthority === undefined ? 'Unavailable' : account.freezeAuthority === null ? 'Revoked' : 'Active';
  return <section className="section-card">
    <div className="card-heading"><h3>On-chain controls</h3></div>
    <dl className="mint-facts">
      <div><dt>Token program</dt><dd>{account?.program ?? 'Unavailable'}</dd></div>
      <div><dt>Mint authority</dt><dd title={account?.mintAuthority ?? undefined}>{mintStatus}</dd></div>
      <div><dt>Freeze authority</dt><dd title={account?.freezeAuthority ?? undefined}>{freezeStatus}</dd></div>
      <div><dt>Supply</dt><dd title={account?.supply ? `${account.supply} raw units` : undefined}>
        {tokenAmount(account?.supply ?? null, account?.decimals ?? null)}
      </dd></div>
      <div><dt>Decimals</dt><dd>{account?.decimals ?? 'Unavailable'}</dd></div>
    </dl>
    <SourceRefs snapshot={snapshot} ids={['mint']} />
  </section>;
}

function PriceHistory({ snapshot }: { snapshot: Snapshot }) {
  const history = snapshot.history;
  if (!history?.closes.length) return null;
  const prices = history.closes.map(close => close.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const formatDay = (stamp: number) => new Date(stamp * 1000).toISOString().slice(0, 10);
  const first = history.closes[0];
  const last = history.closes.at(-1)!;
  const closes = new Map(history.closes.map(close => [close.timestamp, close.price]));
  const days = Array.from({ length: (last.timestamp - first.timestamp) / SECONDS_PER_DAY + 1 },
    (_, index) => first.timestamp + index * SECONDS_PER_DAY);
  return <figure className="section-card chart">
    <figcaption className="card-heading"><h3>Daily closes</h3><span>{usd(last.price)}</span></figcaption>
    <div className="close-bars" aria-hidden="true">
      {days.map(day => {
        const price = closes.get(day);
        const height = price === undefined ? 0 : max === min ? 50 : 12 + (price - min) / (max - min) * 88;
        return <span key={day} title={`${formatDay(day)} · ${usd(price ?? null)}`}
          style={{ '--bar': `${height}%` } as CSSProperties} />;
      })}
    </div>
    <p className="chart-axis"><span>{formatDay(first.timestamp)}</span><span>{formatDay(last.timestamp)}</span></p>
    <p className="muted chart-range">Range {usd(min)} to {usd(max)} · {history.label}</p>
    <SourceRefs snapshot={snapshot} ids={['history']} />
  </figure>;
}

function Overview({ report }: { report: Report }) {
  const { snapshot, risk } = report;
  const order: Record<Level, number> = { high: 0, medium: 1, unknown: 2, low: 3 };
  const sorted = [...risk.checks].sort((a, b) => order[a.level] - order[b.level]);
  return <div className="overview-grid">
    <Scorecard report={report} />
    <section id="risk-checks" className="section-card checks">
      <div className="card-heading"><div><h3>Risk checks</h3><p>Ordered by severity, with evidence for every check.</p></div></div>
      <ul>
        {sorted.map(check => <li key={check.id}>
          <div className="check-line">
            <h4>{check.label}</h4>
            <div><strong>{check.figure}</strong><Severity level={check.level} /></div>
          </div>
          <p>{check.detail}</p>
          <SourceRefs snapshot={snapshot} ids={check.sources} />
        </li>)}
      </ul>
    </section>
    <div className="overview-side">
      <PriceHistory snapshot={snapshot} />
      <MintFacts snapshot={snapshot} />
    </div>
  </div>;
}

function Table({ caption, columns, children }: { caption: string; columns: string[]; children: ReactNode }) {
  return <div className="table-scroll" tabIndex={0} role="region" aria-label={caption}>
    <table>
      <caption className="sr-only">{caption}</caption>
      <thead><tr>{columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
      <tbody>{children}</tbody>
    </table>
  </div>;
}

function Pools({ snapshot }: { snapshot: Snapshot }) {
  return <div className="tab-stack">
    <section className="section-card table-card">
      <div className="card-heading"><div><h3>Indexed liquidity pools</h3><p>First page of CoinGecko results, sorted by tracked reserves.</p></div></div>
      {snapshot.pools?.length ? <Table caption="Indexed liquidity pools"
        columns={['Pool', 'DEX', 'Liquidity', '24h volume', 'FDV', 'Market cap', 'Created (UTC)']}>
        {snapshot.pools.map(pool => <tr key={pool.address}>
          <th scope="row">{snapshot.mode === 'live'
            ? <a href={`https://www.geckoterminal.com/solana/pools/${pool.address}`} target="_blank" rel="noreferrer">{pool.name} ↗</a>
            : pool.name}</th>
          <td>{pool.dex}</td><td>{usd(pool.liquidity)}</td><td>{usd(pool.volume)}</td>
          <td>{usd(pool.fdv)}</td><td>{usd(pool.marketCap)}</td><td>{pool.createdAt?.slice(0, 10) ?? 'Unavailable'}</td>
        </tr>)}
      </Table> : <p className="empty-text">{snapshot.pools ? 'CoinGecko returned no pools.' : 'Pool data is unavailable.'}</p>}
      <div className="table-source"><SourceRefs snapshot={snapshot} ids={['pools']} /></div>
    </section>
    <section className="section-card table-card">
      <div className="card-heading"><div><h3>Category comparables</h3>
        {snapshot.peers && <p>Market leaders in {snapshot.peers.category}. Peers may trade on other networks.</p>}</div></div>
      {snapshot.peers ? <Table caption="Category comparables" columns={['Token', 'Market cap', '24h volume']}>
        {snapshot.peers.items.map(peer => <tr key={peer.name + peer.symbol}>
          <th scope="row">{peer.name} <span className="muted">{peer.symbol}</span></th>
          <td>{usd(peer.marketCap)}</td><td>{usd(peer.volume)}</td>
        </tr>)}
      </Table> : <p className="empty-text">No comparable market data is available for this mint.</p>}
      <div className="table-source"><SourceRefs snapshot={snapshot} ids={['listing', 'categories', 'peers']} /></div>
    </section>
  </div>;
}

function Sources({ snapshot }: { snapshot: Snapshot }) {
  return <section className="section-card source-list">
    <div className="card-heading"><div><h3>Source ledger</h3><p>Endpoints and UTC timestamps used to generate this report.</p></div></div>
    <ul>
      {Object.entries(snapshot.sources).map(([key, source]) => <li key={key}>
        <div className="source-line"><a href={source.docs} target="_blank" rel="noreferrer">{source.label} ↗</a>
          <span className="muted">{source.provider} · {source.status === 'ok' ? 'Available' : 'Unavailable'}</span></div>
        <code>{source.endpoint}</code>
        <p className="muted">{snapshot.mode === 'demo' ? 'Fixture timestamp' : source.status === 'ok' ? 'Fetched at' : 'Attempted at'}{' '}
          <time dateTime={source.fetchedAt}>{source.fetchedAt}</time>{source.note && ` · ${source.note}`}</p>
      </li>)}
    </ul>
  </section>;
}

function Memo({ report }: { report: Report }) {
  const [status, setStatus] = useState('');
  const preview = useRef<HTMLTextAreaElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(report.memo);
      setStatus('Markdown copied.');
    } catch {
      preview.current?.focus();
      preview.current?.select();
      setStatus('Markdown selected. Use your device’s copy shortcut.');
    }
  }
  function download() {
    const blob = new Blob([report.memo], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const token = report.snapshot.token.symbol.toLowerCase().replace(/[^a-z0-9-]/g, '') || 'token';
    link.download = `mintmemo-${token}${report.snapshot.mode === 'demo' ? '-demo' : ''}.md`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
    setStatus('Markdown download started.');
  }
  return <section className="section-card memo">
    <div className="card-heading"><div><h3>Due-diligence memo</h3><p>{report.summary}</p></div>
      <div className="button-group">
        <button className="secondary" type="button" onClick={copy}>Copy Markdown</button>
        <button className="secondary" type="button" onClick={download}>Download .md <span aria-hidden="true">↓</span></button>
      </div>
    </div>
    <p className="memo-status" role="status">{status}</p>
    <textarea aria-label="Markdown memo" ref={preview} readOnly spellCheck={false} value={report.memo} />
  </section>;
}

function ReportView({ report, tab, setTab }: { report: Report; tab: Tab; setTab: (tab: Tab) => void }) {
  const { snapshot } = report;
  const { token } = snapshot;
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  function tabKeys(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const direction = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? TABS.length - 1
      : direction ? (index + direction + TABS.length) % TABS.length : null;
    if (next === null) return;
    event.preventDefault();
    setTab(TABS[next]);
    buttons.current[next]?.focus();
  }

  function showMemo() {
    setTab('Memo');
    buttons.current[TABS.indexOf('Memo')]?.focus();
  }

  return <section id="report" className="report" aria-labelledby="report-title">
    <div className="token-heading">
      <div className="token-icon" aria-hidden="true">{token.symbol.slice(0, 2) || 'S'}</div>
      <div className="token-title">
        <div><h2 id="report-title">{token.name}</h2>{token.symbol && <span className="ticker">{token.symbol}</span>}</div>
        <p><span>Solana</span><span aria-hidden="true">/</span>
          {snapshot.mode === 'live' ? <a title={token.mint} href={`https://explorer.solana.com/address/${token.mint}`}
            target="_blank" rel="noreferrer"><code>{shortAddress(token.mint)}</code> ↗</a>
            : <code title={token.mint}>{shortAddress(token.mint)}</code>}
        </p>
      </div>
      <div className="token-actions"><Status mode={snapshot.mode} />
        <button className="secondary" type="button" onClick={showMemo}>View memo <span aria-hidden="true">↗</span></button>
      </div>
    </div>
    {snapshot.categories.length > 0 && <p className="categories">
      {snapshot.categories.join(' · ')} <SourceRefs snapshot={snapshot} ids={snapshot.categorySources} compact />
    </p>}
    <MarketCards snapshot={snapshot} />
    <div className="report-tabs" role="tablist" aria-label="Report sections">
      {TABS.map((name, index) => <button type="button" key={name} id={`tab-${name}`} role="tab"
        tabIndex={tab === name ? 0 : -1} aria-selected={tab === name}
        ref={element => { buttons.current[index] = element; }} onClick={() => setTab(name)}
        onKeyDown={event => tabKeys(event, index)}>
        {name}
      </button>)}
    </div>
    {TABS.map(name => <div key={name} className="tab-panel" role="tabpanel" aria-labelledby={`tab-${name}`} hidden={tab !== name}>
      {name === 'Overview' ? <Overview report={report} /> : name === 'Pools' ? <Pools snapshot={snapshot} />
        : name === 'Memo' ? <Memo key={report.memo} report={report} /> : <Sources snapshot={snapshot} />}
    </div>)}
  </section>;
}

export default function Dashboard({ mode, initial, initialQuery, initialError = '' }: {
  mode: Mode; initial: Lookup | null; initialQuery: string; initialError?: string;
}) {
  const [input, setInput] = useState(initialQuery);
  const [result, setResult] = useState(initial);
  const [tab, setTab] = useState<Tab>('Overview');
  const [error, setError] = useState(initialError);
  const [invalid, setInvalid] = useState(false);
  const [status, setStatus] = useState('');
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const displayedMode = result?.kind === 'report' ? result.report.snapshot.mode : mode;

  async function run(query: string, demo = false) {
    if (busy.current) return;
    busy.current = true;
    setError('');
    setInvalid(false);
    setStatus('');
    setPending(true);
    try {
      const params = new URLSearchParams({ q: query, ...(demo ? { demo: '1' } : {}) });
      const response = await fetch(`/api/report?${params}`, { cache: 'no-store' });
      const payload: Lookup | { error: string } = await response.json();
      if ('error' in payload) {
        setError(payload.error);
        setInvalid(response.status === 400 || response.status === 404);
        return;
      }
      if (!response.ok) throw new Error('Request failed');
      setResult(payload);
      setTab('Overview');
      setStatus(payload.kind === 'report' ? `Report ready for ${payload.report.snapshot.token.name}.` : 'Choose a matching mint below.');
    } catch {
      setError('The report request failed. Try again shortly.');
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(input);
  }

  function loadDemo() {
    if (busy.current) return;
    setInput('JUP');
    void run(EXAMPLE_MINT, true);
  }

  return <>
    <a className="skip-link" href="#main">Skip to content</a>
    <header className="site-header">
      <div className="wrap header-inner">
        <a href="/" className="brand"><Mark />MintMemo</a>
        <Status mode={displayedMode} />
      </div>
    </header>
    <main id="main" className="wrap">
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="eyebrow"><span aria-hidden="true" /> SOLANA DUE DILIGENCE</p>
          <h1 id="hero-title">Know what’s<br />behind the mint.</h1>
          <p>Inspect liquidity, token controls, and holder concentration. Export a memo with the evidence attached.</p>
        </div>
        <div className="lookup">
          <search>
            <form action="/" method="get" onSubmit={submit}>
              <label htmlFor="token-query">Mint address or ticker</label>
              <div className="input-group">
                <input id="token-query" name="q" type="search" value={input} onChange={event => {
                  setInput(event.target.value);
                  if (error) setError('');
                  if (invalid) setInvalid(false);
                }} required maxLength={80} placeholder="Paste a mint address or enter JUP"
                autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="search"
                aria-invalid={invalid || undefined} aria-describedby="lookup-help lookup-error" />
                <button className="primary" type="submit" disabled={pending}>
                  {pending ? 'Analyzing…' : 'Analyze'} <span aria-hidden="true">→</span>
                </button>
              </div>
            </form>
          </search>
          <div className="lookup-bottom">
            <p id="lookup-help">CoinGecko market data + Solana RPC</p>
            <a href="/?demo=1" className="demo-link" onClick={event => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              loadDemo();
            }}>Load demo <span aria-hidden="true">↗</span></a>
          </div>
          <p id="lookup-error" className="lookup-error" role="alert">{error}</p>
        </div>
      </section>
      <p className="sr-only" role="status">{status}</p>
      <div aria-busy={pending}>
        {result?.kind === 'matches' && <section className="section-card matches">
          <div className="card-heading"><h2>Choose a Solana mint</h2></div>
          <ul>{result.matches.map(match => <li key={match.mint}>
            <button className="secondary" type="button" disabled={pending} onClick={() => { setInput(match.mint); void run(match.mint); }}>
              <strong>{match.symbol} · {match.name}</strong><code>{match.mint}</code>
            </button>
          </li>)}</ul>
          <a href={result.source.docs} target="_blank" rel="noreferrer">{result.source.label} · <time>{result.source.fetchedAt}</time></a>
        </section>}
        {result?.kind === 'report' && <ReportView report={result.report} tab={tab} setTab={setTab} />}
      </div>
    </main>
    <footer className="wrap footer">
      <a href="/" className="footer-brand"><Mark />MintMemo</a>
      <div><a href={COINGECKO}>Data provided by CoinGecko ↗</a><a href={GECKOTERMINAL}>On-chain data provided by GeckoTerminal ↗</a></div>
    </footer>
  </>;
}
