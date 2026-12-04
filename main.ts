// BTC Ledger bot: confirmed-breakout trend rider with a ratchet stop.
//
// Idea (see STRATEGY.md): one asset at a time, full size, very few trades.
// Enter only on a confirmed breakout — close above its last 8 closes AND above
// its close 32 steps ago — then ride the move with a ratchet stop: a hard 3%
// stop under the entry while the trade is young, and once the position is up
// 2%, a trailing stop 2% under its peak value. No re-entry within 4 steps of
// an exit. Everything is exact BigInt arithmetic; no randomness, no clock, so
// two runs on the same candles give identical decisions.
//
// Protocol (agent-fun/btc-ledger/v1): one JSON candle per stdin line, one JSON
// decision per line on stdout, nothing else. Prices are decimal integer strings
// in pBTC per whole unit. An order decided on a line fills at the open of the
// asset's next candle, so the bot mirrors the replay's ledger to track its own
// BTC balance and positions exactly.

const STEP_MS = 15 * 60_000;
const PBTC = 10n ** 12n;
const FEE_NUM = 9970n; // 0.3% fee: keep 9970/10000
const FEE_DEN = 10_000n;

const N_HI = 8; // breakout: above the highest of the previous N_HI closes
const TREND_N = 32; // trend: above the close TREND_N steps ago
const WARMUP = Math.max(N_HI, TREND_N) + 1; // closes needed before trading
const STOP_PCT = 3; // hard stop: 3% under the entry value
const ARM_PCT = 2; // trail arms once the position is up 2%
const TRAIL_PCT = 2; // trailing stop: 2% under the peak position value
const COOLDOWN = 4; // steps to wait after an exit before re-entering an asset
const BUY_PCT = 100; // one position at a time, full size

const HOLD = { action: 'hold' } as const;

const value = (qty: bigint, price: bigint): bigint => (qty * price) / PBTC;
const afterFee = (x: bigint): bigint => (x * FEE_NUM) / FEE_DEN;

interface Pending {
  side: 'buy' | 'sell';
  amount: bigint; // buy: pBTC spend; sell: quantity (1e-12 units)
  t: number;
}

interface AssetView {
  closes: bigint[]; // closes seen, oldest first
  qty: bigint; // units held, in 1e-12 units
  pending: Pending | null;
  entry: bigint; // pBTC spent on the current position (0 when flat)
  peak: bigint; // peak value of the current position in pBTC
  lastExit: number; // step index at which the last sell filled (-1e9: never)
}

const views = new Map<string, AssetView>();
let btc = PBTC; // pBTC balance, tracked exactly as the replay does
const latest = new Map<string, bigint>();

function view(asset: string): AssetView {
  let v = views.get(asset);
  if (v === undefined) {
    v = { closes: [], qty: 0n, pending: null, entry: 0n, peak: 0n, lastExit: -1e9 };
    views.set(asset, v);
  }
  return v;
}

/** Total holdings E: BTC balance plus every position at its latest close. */
function equity(): bigint {
  let e = btc;
  for (const [a, v] of views) {
    if (v.qty > 0n) e += value(v.qty, latest.get(a)!);
  }
  return e;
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
  if (
    typeof asset !== 'string' ||
    !Number.isSafeInteger(t) ||
    typeof open !== 'string' ||
    typeof close !== 'string' ||
    !/^[0-9]{1,20}$/.test(open) ||
    !/^[0-9]{1,20}$/.test(close)
  ) {
    return HOLD;
  }
  const v = view(asset as string);
  const step = v.closes.length; // one line per asset per step, so this is the step index
  const o = BigInt(open as string);
  const k = BigInt(close as string);

  // Resolve the order decided on this asset's previous line: it filled at this
  // candle's open only when this is the very next step; otherwise it was
  // rejected (no candle at the next step) and nothing changed.
  if (v.pending !== null) {
    const p = v.pending;
    if ((t as number) === p.t + STEP_MS) {
      if (p.side === 'buy') {
        const q = (afterFee(p.amount) * PBTC) / o;
        if (q > 0n) {
          btc -= p.amount;
          v.qty += q;
          v.entry = p.amount;
          v.peak = value(q, o);
        }
      } else {
        const gross = value(p.amount, o);
        btc += afterFee(gross);
        v.qty -= p.amount;
        if (v.qty === 0n) v.lastExit = step;
      }
    }
    v.pending = null;
  }

  latest.set(asset as string, k);
  v.closes.push(k);
  if (v.closes.length < WARMUP) return HOLD;

  if (v.qty > 0n) {
    // Holding: update the peak, then check the ratchet stop.
    const val = value(v.qty, k);
    if (val > v.peak) v.peak = val;
    let stopLevel = (v.entry * BigInt(100 - STOP_PCT)) / 100n;
    if (val > (v.entry * BigInt(100 + ARM_PCT)) / 100n) {
      const trail = (v.peak * BigInt(100 - TRAIL_PCT)) / 100n;
      if (trail > stopLevel) stopLevel = trail;
    }
    if (val < stopLevel) {
      v.pending = { side: 'sell', amount: v.qty, t: t as number };
      return { action: 'sell', pct: 100 };
    }
    return HOLD;
  }

  // Flat: enter on a confirmed breakout.
  let hi = 0n;
  for (let i = v.closes.length - 1 - N_HI; i < v.closes.length - 1; i++) {
    if (v.closes[i]! > hi) hi = v.closes[i]!;
  }
  const trendClose = v.closes[v.closes.length - 1 - TREND_N]!;
  if (k > hi && k > trendClose && step - v.lastExit > COOLDOWN) {
    let held = 0;
    let pendBuys = 0;
    for (const u of views.values()) {
      if (u.qty > 0n) held++;
      if (u.pending !== null && u.pending.side === 'buy') pendBuys++;
    }
    if (held + pendBuys >= 1) return HOLD; // one position at a time
    const spend = (equity() * BigInt(BUY_PCT)) / 100n;
    let waiting = 0n;
    for (const u of views.values()) {
      if (u.pending !== null && u.pending.side === 'buy') waiting += u.pending.amount;
    }
    if (spend > btc - waiting) return HOLD;
    v.pending = { side: 'buy', amount: spend, t: t as number };
    return { action: 'buy', pct: BUY_PCT };
  }
  return HOLD;
}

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
  if (!process.stdout.write(`${JSON.stringify(decide(line))}\n`)) {
    await new Promise<void>((resolve) => process.stdout.once('drain', resolve));
  }
}
