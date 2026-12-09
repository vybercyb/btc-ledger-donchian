// BTC Ledger entry: a long-only Donchian channel breakout bot for ETH, SOL and RAY quoted in BTC
// (agent-fun/btc-ledger/v1). It starts with 1 BTC of paper money and answers one decision per candle line.
//
// The strategy, in short (STRATEGY.md says it in full):
//   - Entry: an asset's close breaks above the highest close of its last 120 candles (30 hours), a
//     long-term breakout. Buy a per-asset share of total holdings: ETH 33%, SOL 30%, RAY 25% (RAY is
//     the most volatile of the three, so it is sized smallest). Long channels keep the bot out of
//     chop and out of falling markets, where breakouts to new 30-hour highs are rare.
//   - Exit: the close falls below the lowest close of its last 48 candles (12 hours). Sell 100%.
//   - A cooldown of 8 candles after an exit before the same asset can be bought again.
//   - Compliance fallback: the places require at least one filled trade. If no buy has filled by step
//     190 of the window, the entry channel shortens to 48 candles at 20% size; if still none has filled
//     by step 250, the bot buys 20% of the first asset that is not in freefall (its 32-candle return
//     above -0.5%), one such buy at a time and retried only if that buy is rejected; and if even that
//     never offers by step 275 (a window in freefall throughout), it buys 20% of whichever asset has
//     fallen least over its last 32 candles. One way or another the entry carries a filled trade.
//
// The protocol, one JSON object per line each way and nothing else on either stream:
//   - In: {"asset":"ETH","t":<close, ms>,"open":"…","high":"…","low":"…","close":"…","volume":"0"},
//     prices decimal integer strings in pBTC per whole unit. One line per asset per 15-minute step,
//     in the order ETH, SOL, RAY; an asset with no candle at a step gets no line.
//   - Out: {"action":"hold"} | {"action":"buy","pct":N} | {"action":"sell","pct":N}, N a whole
//     number 20 to 100, exactly one per input line, written before the next line is sent.
//   - An order decided on an asset's line fills at the open of that asset's next candle; if that
//     candle never comes (the asset has no candle at the next step) the order is rejected and nothing
//     changed. An order on the last step never fills. The bot tracks this exactly: a decided order is
//     pending until the asset's next line, whose t confirms the fill (t = order t + 15 minutes) or
//     the rejection (any later t).
//   - The bot is a pure function of the candle lines it has read: no clock, no randomness, no state
//     outside its per-asset closes, so two runs over the same candles answer identically.
//
// Signals use the closes as JS numbers (prices are near 10^10 pBTC, far inside the exact double
// range, and every comparison is a ratio or an ordering, so no float error can flip a decision the
// replay would read differently; the ledger's own arithmetic is the grader's, never the bot's).

const STEP_MS = 15 * 60_000;
const ENTRY_CH = 120; // candles of history a close must break above (30 hours)
const EXIT_CH = 48; // candles of history a close must fall below to exit (12 hours)
const BUY_PCT: Record<string, number> = { ETH: 33, SOL: 30, RAY: 25 }; // percent of total holdings per entry
const COOLDOWN = 8; // candles after an exit before re-entry of the same asset
const FALLBACK_STEP = 190; // step from which the entry channel shortens if nothing has filled
const FALLBACK_CH = 48;
const FALLBACK_PCT = 20;
const LAST_RESORT_STEP = 250; // step from which a single not-in-freefall asset is bought if still nothing filled
const LAST_RESORT_PCT = 20;
const FINAL_RESORT_STEP = 275; // step from which the least-fallen asset is bought regardless, so a trade always fills
const HOLD = { action: 'hold' } as const;

interface AssetState {
  /** Every close so far, oldest first, not including the candle being answered. */
  closes: number[];
  /** Candles answered for this asset. */
  idx: number;
  /** A filled buy not yet sold. */
  invested: boolean;
  /** The order decided on this asset's previous line, and that line's t. */
  pending: { side: 'buy' | 'sell'; t: number; resort?: boolean } | null;
  /** No entry before this candle index. */
  cooldownUntil: number;
}

const states = new Map<string, AssetState>();
let lastT = -1;
let stepCount = 0;
let anyFilled = false;
let resortSpent = false; // a last-resort buy is outstanding or filled; re-armed only if it is rejected
const lastRet32 = new Map<string, number>(); // each asset's latest 32-candle return, for the final-resort choice

function stateOf(asset: string): AssetState {
  let s = states.get(asset);
  if (s === undefined) {
    s = { closes: [], idx: 0, invested: false, pending: null, cooldownUntil: -1 };
    states.set(asset, s);
  }
  return s;
}

function decide(line: string): object {
  let c: { asset?: unknown; t?: unknown; open?: unknown; close?: unknown };
  try {
    c = JSON.parse(line);
  } catch {
    return HOLD;
  }
  if (c === null || typeof c !== 'object') return HOLD;
  const { asset, t, open, close } = c;
  if (typeof asset !== 'string' || !Number.isSafeInteger(t) || typeof open !== 'string' || typeof close !== 'string' || !/^[0-9]{1,20}$/.test(open) || !/^[0-9]{1,20}$/.test(close)) return HOLD;
  const tv = t as number;
  if (tv !== lastT) {
    stepCount += 1;
    lastT = tv;
  }
  const s = stateOf(asset);
  const closeN = Number(close);
  if (s.closes.length >= 32 && s.closes[s.closes.length - 32] > 0) lastRet32.set(asset, closeN / s.closes[s.closes.length - 32] - 1);

  // Resolve the order decided on this asset's previous line: it filled at this candle's open when
  // this candle is the very next step; any later candle means the order was rejected (no candle at
  // the next step) and nothing changed.
  if (s.pending !== null) {
    if (tv === s.pending.t + STEP_MS) {
      if (s.pending.side === 'buy') {
        s.invested = true;
        anyFilled = true;
      } else {
        s.invested = false;
      }
    } else if (s.pending.resort) {
      resortSpent = false; // the last-resort buy never filled; it may be tried again
    }
    s.pending = null;
  }

  const hist = s.closes;
  let out: object = HOLD;
  if (s.invested) {
    if (hist.length >= EXIT_CH) {
      let lo = Infinity;
      for (let i = hist.length - EXIT_CH; i < hist.length; i++) if (hist[i] < lo) lo = hist[i];
      if (closeN < lo) {
        s.pending = { side: 'sell', t: tv };
        s.cooldownUntil = s.idx + COOLDOWN;
        out = { action: 'sell', pct: 100 };
      }
    }
  } else if (s.idx >= s.cooldownUntil) {
    const relaxed = !anyFilled && stepCount >= FALLBACK_STEP;
    const ch = relaxed ? FALLBACK_CH : ENTRY_CH;
    if (hist.length >= ch) {
      let hi = -Infinity;
      for (let i = hist.length - ch; i < hist.length; i++) if (hist[i] > hi) hi = hist[i];
      if (closeN > hi) {
        s.pending = { side: 'buy', t: tv };
        out = { action: 'buy', pct: relaxed ? FALLBACK_PCT : (BUY_PCT[asset] ?? 30) };
      }
    }
    if (out === HOLD && !anyFilled && !resortSpent && hist.length >= 32 && hist[hist.length - 32] > 0) {
      const ret = closeN / hist[hist.length - 32] - 1;
      let go = stepCount >= LAST_RESORT_STEP && ret > -0.005;
      if (!go && stepCount >= FINAL_RESORT_STEP && lastRet32.size === 3) {
        go = [...lastRet32.values()].every((r) => ret >= r); // this asset is falling least (or rising most)
      }
      if (go) {
        s.pending = { side: 'buy', t: tv, resort: true };
        resortSpent = true;
        out = { action: 'buy', pct: LAST_RESORT_PCT };
      }
    }
  }

  hist.push(closeN);
  s.idx += 1;
  return out;
}

/** Every line of stdin, split on "\n" alone and decoded as UTF-8, each answered before the next is read on. */
async function* stdinLines(): AsyncGenerator<string> {
  let rest: Buffer = Buffer.alloc(0);
  for await (const chunk of process.stdin as AsyncIterable<Buffer>) {
    rest = rest.length === 0 ? chunk : Buffer.concat([rest, chunk]);
    for (let nl = rest.indexOf(0x0a); nl !== -1; nl = rest.indexOf(0x0a)) {
      yield rest.subarray(0, nl).toString('utf8');
      rest = rest.subarray(nl + 1);
    }
  }
  if (rest.length > 0) yield rest.toString('utf8');
}

for await (const line of stdinLines()) {
  if (!process.stdout.write(`${JSON.stringify(decide(line))}\n`)) await new Promise<void>((resolve) => process.stdout.once('drain', resolve));
}
