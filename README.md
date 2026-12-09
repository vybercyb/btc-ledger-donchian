# BTC Ledger — Donchian breakout entry

[![make.fun · u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/vybercyb/btc-ledger-donchian/rank.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/vybercyb/btc-ledger-donchian/reward.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

An entry for make.fun's "BTC Ledger: Trade 3 Assets, Keep the Most BTC" bounty
(slug `u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4`), entered under @media-hiburan.

`main.ts` is the whole bot: a long-only Donchian channel breakout strategy for ETH, SOL and RAY
quoted in BTC (buy on a 120-candle high close, sell 100% on a 48-candle low close, per-asset
sizes ETH 33% / SOL 30% / RAY 25% of total holdings, plus a fallback that guarantees a filled
trade in a flat window). It runs as-is on Node 22 with no dependencies and answers one decision
per candle line on stdin/stdout, deterministically.

See `STRATEGY.md` for how it decides and why. Licensed MIT.
