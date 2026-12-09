# Build brief: Long Tail AI Agents (Superteam × CoinGecko), deadline 2026-12-15 23:59 UTC

Official listing: https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data/
Judging: usefulness, CoinGecko data at work, execution (judge runs from README), Solana integration, design/demo. Every number traceable to data, not invented. No fabricated results, no leaked keys. Project built during hackathon (from 2026-12-09).

## Product: "MintMemo" — Solana token due-diligence agent
Input: Solana mint address (or ticker search). Output: a cited DD memo + risk scorecard.
- CoinGecko API (core): onchain token info for Solana network, pools (liquidity, volume, FDV/market cap), price history, categories/comparables where available. Use REST with `COINGECKO_API_KEY` env (Analyst/pro or demo key; support both header styles via env `COINGECKO_API_PLAN=pro|demo`). Docs: https://docs.coingecko.com (onchain endpoints under /onchain/...; Solana network id `solana`).
- Solana integration (meaningful, read-only, NO wallet signing): query public Solana RPC (`SOLANA_RPC_URL`, default https://api.mainnet-beta.solana.com) getAccountInfo parsed for the mint: mint authority, freeze authority, supply, decimals; largest token accounts for holder concentration if feasible. These on-chain facts feed risk flags.
- Deterministic risk engine (no LLM required for core): liquidity depth, FDV/liquidity ratio, volume/liquidity, pool count/age if available, mint/freeze authority still live, top-holder concentration, price volatility from history. Each flag shows the exact figure + source (endpoint name + fetched-at timestamp) — citations on every number.
- Optional LLM memo polish ONLY if `GEMINI_API_KEY`/`OPENAI_API_KEY` present; must not invent numbers (pass computed facts only). Core works without it.
- Demo mode: bundled fixture data, clearly labeled "DEMO DATA — not live" in UI and memo, so judges without a key can still run it. Never present fixture as live.
- UI: Next.js (App Router, TypeScript) single-page app: mint input, scorecard, flags with citations, pool table, memo view with copy/download Markdown. Clean, restrained design (no purple gradients, no glassmorphism, no emoji icons). CoinGecko attribution in footer per their guide ("Data provided by CoinGecko" + link).
- CLI: `npm run memo -- <mint>` prints the same memo (agent-friendly).
- Tests: unit tests for risk engine + memo rendering with fixtures (vitest or node test). `npm test` and `npm run build` must pass.
- README: setup, .env.example (no real keys), "How CoinGecko API is used", "How Solana is used", architecture, demo-mode note, screenshots placeholder section, hackathon note (built from 2026-12-09).
- .gitignore node_modules/.next/.env*. No secrets anywhere.

Work in this directory. Initialize package.json etc. from scratch (no create-next-app interactive). Pin reasonable versions. Verify build+tests before finishing and report what you verified.
