# BTC Ledger — Donchian breakout entry

An entry for make.fun's "BTC Ledger: Trade 3 Assets, Keep the Most BTC" bounty
(slug `u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4`), entered under @media-hiburan.

`main.ts` is the whole bot: a long-only Donchian channel breakout strategy for ETH, SOL and RAY
quoted in BTC (buy on a 120-candle high close, sell 100% on a 48-candle low close, per-asset
sizes ETH 33% / SOL 30% / RAY 25% of total holdings, plus a fallback that guarantees a filled
trade in a flat window). It runs as-is on Node 22 with no dependencies and answers one decision
per candle line on stdin/stdout, deterministically.

See `STRATEGY.md` for how it decides and why. Licensed MIT.
