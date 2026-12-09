# MintMemo

MintMemo turns a Solana token mint or ticker into a risk scorecard and a cited due-diligence memo. The web app and CLI use the same scoring and Markdown renderer.

## Quick start

Use Node.js 22.18+.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. The app opens the Jupiter demo when you run it without a CoinGecko key. Enter `JUP` or its mint to rerun the report. Use **Pools** for market data, **Sources** for the exact endpoints and UTC timestamps, and **Memo** to copy or download Markdown.

```sh
npm run --silent memo -- JUP --demo
npm run --silent memo -- JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN --demo > memo.md
npm test
npm run build
npm start
```

The CLI writes Markdown to standard output and lookup errors or ambiguous ticker choices to standard error. The JSON endpoint used by the UI is `GET /api/report?q=JUP&demo=1`. Pass a mint to target one token directly.

## Live setup

Copy [`.env.example`](.env.example) to `.env.local` and set `COINGECKO_API_KEY`. Use `COINGECKO_API_PLAN=pro` for paid keys such as Analyst, or `demo` for a CoinGecko Demo API key. A Demo API key fetches live data. Set `SOLANA_RPC_URL` to use a different Solana mainnet RPC. The default is Solana's public endpoint, which may rate-limit account requests.

Optionally set `OPENAI_API_KEY` or `GEMINI_API_KEY` for the live memo opening. When both keys are present the app uses OpenAI. The provider receives computed check facts and chooses among approved openings by index. Generated prose cannot change figures, flags, or citations. The deterministic opening is used when a key is absent or the model request fails.

## Demo mode

The bundled Jupiter fixture uses illustrative market values, authorities, account balances, and timestamps. The UI and exported memo carry the **DEMO DATA — not live** label. It runs offline and covers Jupiter only. **Load demo**, CLI `--demo`, and `MINTMEMO_DEMO=1` are available even with a key configured. During a live lookup, failed upstream calls appear as unavailable in the source ledger and affected checks have unknown status.

## How CoinGecko API is used

All REST calls are made server-side. The configured plan selects the API host and the matching authentication header. [Pro authentication](https://docs.coingecko.com/reference/authentication), [Demo authentication](https://docs.coingecko.com/demo/reference/authentication).

| Need | CoinGecko REST data |
| --- | --- |
| Resolve ticker or name | [Search Pools & Tokens](https://docs.coingecko.com/reference/search-pools) scoped to `solana`. The app matches exact names or symbols in the returned token resources and asks you to choose when several mints match. |
| Price and market aggregates | [Token Data by Token Address](https://docs.coingecko.com/reference/token-data-contract-address) provides USD price, tracked reserves, 24h volume, FDV, and reported market cap. [Token Info by Token Address](https://docs.coingecko.com/reference/token-info-contract-address) adds metadata and on-chain categories where supported. |
| DEX liquidity | [Top Pools by Token Address](https://docs.coingecko.com/reference/top-pools-contract-address) gives the first page of ranked pools, their DEXes, reserves, volumes, reported valuations, and creation dates. MintMemo sorts the returned page by reserves. |
| Volatility | [Token OHLCV](https://docs.coingecko.com/reference/token-ohlcv-token-address) supplies daily closes on Pro when available. The Demo API plan and unavailable token charts use the [highest-reserve returned pool's OHLCV](https://docs.coingecko.com/reference/pool-ohlcv-contract-address), requesting USD prices for the target mint. |
| Category context | A CoinGecko coin ID enables [coin metadata](https://docs.coingecko.com/reference/coins-id), the [category list](https://docs.coingecko.com/reference/coins-categories-list), and [category markets](https://docs.coingecko.com/reference/coins-markets). The report shows up to three other category leaders by reported market cap. They may trade on other networks. |

[Data provided by CoinGecko](https://www.coingecko.com/en/api) · [On-chain data provided by GeckoTerminal](https://www.geckoterminal.com/)

## How Solana is used

The app queries [`getAccountInfo`](https://solana.com/docs/rpc/http/getaccountinfo) with `jsonParsed` and finalized commitment to read the token program, supply, decimals, and mint and freeze authorities. Live authorities contribute to risk. [`getTokenLargestAccounts`](https://solana.com/docs/rpc/http/gettokenlargestaccounts) provides the balances for the concentration check. Raw values are kept as integer strings and summed with `BigInt` before calculating the percentage. The app performs read-only RPC requests. It requires no wallet connection or transaction signing.

## Scoring

The rubric is a heuristic for prioritizing review. Each evaluated check contributes its weight multiplied by 1 for High, 0.5 for Moderate, or 0 for Low. The normalized score is the weighted sum divided by the total evaluated weight, scaled to 100 and rounded. Scores from 50 are High, from 20 to 49 are Moderate, and below 20 are Low. Unknown checks leave the score provisional and reduce the displayed coverage. With no usable checks the mint is unscored.

| Check | Weight | Moderate | High |
| --- | ---: | --- | --- |
| Tracked liquidity | 20 | $50,000 to below $250,000 | Below $50,000 |
| FDV divided by tracked liquidity | 12 | 25× to below 100× | At least 100× |
| 24h volume divided by tracked liquidity | 8 | Below 0.03× or 2× to below 5× | At least 5× |
| Distinct pools returned on the first page | 6 | 2 | 0 or 1 |
| Oldest dated pool on the first page | 6 | 7 to 29 days | Below 7 days |
| Mint authority | 14 | | Active |
| Freeze authority | 12 | | Active |
| Largest ten token accounts as share of mint supply | 14 | 25% to below 50% | At least 50% |
| Daily volatility | 8 | 7% to below 15% | At least 15% |

Volatility is the sample standard deviation of adjacent daily USD log returns, using up to 30 completed UTC days and at least seven adjacent return observations. Pool age uses whole days since pool creation at fetch time. Ratios with zero reserves are unknown. The concentration check counts token accounts, which can include vaults or multiple accounts controlled by the same owner. It requires a positive supply and balances that do not exceed that supply. Market cap stays unavailable when CoinGecko omits it. Figures are rounded for display, and source IDs in Markdown link to endpoint documentation and the memo's timestamped source ledger. The authority checks cover the standard mint fields for SPL Token and Token-2022. Token-2022 extensions are outside this rubric.

## Architecture

- `app/` renders the Next.js dashboard and serves the report JSON route.
- `lib/providers.ts` validates Solana addresses, fetches CoinGecko and RPC data, and records endpoint status and timestamps.
- `lib/report.ts` drives lookup, demo selection, scoring, and rendering for the web app and CLI.
- `lib/risk.ts` evaluates the snapshot. `lib/memo.ts` renders a cited Markdown report. `lib/demo.ts` contains the offline fixture.
- `test/` checks the rubric, Markdown, and adapter behavior using bundled fixtures and stubbed HTTP responses.

## Screenshots

- Overview and cited risk scorecard — screenshot placeholder.
- Indexed DEX pools and category comparables — screenshot placeholder.
- Markdown memo and source ledger — screenshot placeholder.

## Hackathon

MintMemo was built starting December 9, 2026, for the [Long Tail AI Agents with CoinGecko Data track](https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data/).
