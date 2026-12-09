# Strategy

A long-only Donchian channel breakout system for ETH, SOL and RAY quoted in BTC, built for a score
of final BTC times one minus the worst drawdown. That score punishes two things: fees and churn on
one side, and riding falling positions on the other. The bot therefore trades rarely, only on
long-term breakouts, and sizes each asset by its volatility.

## How it decides

All decisions are per asset, from that asset's own closes, and are a pure function of the candles
read so far. Nothing is random and nothing reads a clock, so two runs over the same candles answer
identically.

- **Entry.** Buy when the asset's close breaks above the highest close of its previous 120 candles
  (30 hours). The size is a fixed share of total holdings: ETH 33%, SOL 30%, RAY 25%. RAY's candles
  are the most volatile of the three, so it gets the smallest share. A 30-hour breakout is rare in
  chop and rarer in a falling market, which keeps the bot in BTC through both.
- **Exit.** Sell 100% when the close falls below the lowest close of the previous 48 candles
  (12 hours). One exit rule, no partial sales, so a position that breaks down is closed in one fill
  and the drawdown it can still cause is bounded by one candle's move plus the exit lag.
- **Cooldown.** After an exit, the same asset cannot be re-bought for 8 candles, which stops a
  breakout level that is being retested from whipsawing the bot in and out.
- **Order tracking.** An order fills at the open of the asset's next candle, or is rejected when
  that candle does not exist. The bot mirrors this exactly: a decided order stays pending until the
  asset's next line, whose timestamp confirms the fill (exactly 15 minutes later) or the rejection
  (any later timestamp). It never acts on a position it does not hold or sells one twice.

## The compliance fallback

Places require at least one filled trade of the bot's own. A window quiet enough to produce no
30-hour breakout in any asset would otherwise leave the entry with none, ranked below every entry
that traded. So if no buy has filled by step 190 of the window, the entry channel shortens to
48 candles at a 20% size; if still nothing has filled by step 250, the bot buys 20% of the first
asset that is not in freefall (its 32-candle return above -0.5%) — one such buy at a time, retried
only if that buy is rejected unfilled. If even that never offers by step 275 because the whole
window is in freefall, the bot buys 20% of whichever asset has fallen least over its last
32 candles: a small, bounded loss in a crash still ranks, while no trade at all cannot. The exit
rule is unchanged for fallback positions. On any window with a real breakout the fallback never arms.

## Why this shape

On the practice window (2026-12-01 to 2026-12-04) the three assets drifted sideways to down for
three days, then rallied 7 to 12% in the last day, and the candle-momentum baseline scored 0.621
by trading 440 times and paying 0.232 BTC of fees. This bot traded 9 times, paid 0.011 BTC of
fees, and scored 1.0230 with a 1.95% worst drawdown under the kit's own grader. Parameters were
chosen on a plateau (entry channels of 112 to 136 candles score within a few thousandths of each
other) and stress-checked on synthetic regimes the final window could resemble: with every return
negated the same rules score 0.970, with the practice rally reversed into a slide 0.968, and on
return-shuffled chop between 0.973 and 1.007. The final window is unseen data; the claim is not
that these numbers repeat, but that the bot loses little when there is nothing to win and is fully
invested when a real trend runs.
