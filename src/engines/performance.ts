export interface ClosedTrade {
  id: string;
  instrument: string;
  assetClass: string;
  timeframe: string;
  strategy: string;
  regime: string;
  session?: string;
  setup?: string;
  catalyst?: string;
  confidence: number;
  direction: "LONG" | "SHORT";
  entry: number;
  stop: number;
  target?: number;
  exit: number;
  pnl: number;
  r: number;
  mae: number;
  mfe: number;
  durationMs: number;
  slippage: number;
  commission: number;
  reasonForEntry: string;
  reasonForExit: string;
  ruleViolations: string[];
  openedAt: Date;
  closedAt: Date;
}

export class PostTradeEngine {
  record(trade: ClosedTrade, store: ClosedTrade[]): ClosedTrade {
    store.push(trade);
    return trade;
  }
}

export interface PerformanceSlice {
  key: string;
  sampleSize: number;
  winRate?: number;
  lossRate?: number;
  averageWin?: number;
  averageLoss?: number;
  expectancy?: number;
  profitFactor?: number;
  averageR?: number;
  medianR?: number;
  maxDrawdown?: number;
  sharpe?: number;
  sortino?: number;
}

export class PerformanceEngine {
  summarize(trades: readonly ClosedTrade[]): PerformanceSlice {
    return slice("all", trades);
  }

  breakdown(trades: readonly ClosedTrade[]): Record<string, PerformanceSlice[]> {
    return {
      instrument: group(trades, (t) => t.instrument),
      assetClass: group(trades, (t) => t.assetClass),
      timeframe: group(trades, (t) => t.timeframe),
      strategy: group(trades, (t) => t.strategy),
      marketRegime: group(trades, (t) => t.regime),
      session: group(trades, (t) => t.session ?? "unknown"),
      setup: group(trades, (t) => t.setup ?? "unknown"),
      catalyst: group(trades, (t) => t.catalyst ?? "unknown"),
      confidence: group(trades, (t) => String(Math.floor(t.confidence / 10) * 10)),
      direction: group(trades, (t) => t.direction),
    };
  }
}

function group(trades: readonly ClosedTrade[], keyFn: (t: ClosedTrade) => string): PerformanceSlice[] {
  const map = new Map<string, ClosedTrade[]>();
  for (const trade of trades) {
    const key = keyFn(trade);
    const list = map.get(key) ?? [];
    list.push(trade);
    map.set(key, list);
  }
  return [...map.entries()].map(([key, list]) => slice(key, list));
}

function slice(key: string, trades: readonly ClosedTrade[]): PerformanceSlice {
  if (trades.length === 0) {
    return { key, sampleSize: 0 };
  }
  const wins = trades.filter((t) => t.r > 0);
  const losses = trades.filter((t) => t.r <= 0);
  const rs = trades.map((t) => t.r).sort((a, b) => a - b);
  const averageWin = wins.length ? wins.reduce((s, t) => s + t.r, 0) / wins.length : undefined;
  const averageLoss = losses.length ? losses.reduce((s, t) => s + t.r, 0) / losses.length : undefined;
  const grossWin = wins.reduce((s, t) => s + t.r, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.r, 0));
  const equity = runningEquity(trades);
  return {
    key,
    sampleSize: trades.length,
    winRate: wins.length / trades.length,
    lossRate: losses.length / trades.length,
    averageWin,
    averageLoss,
    expectancy: rs.reduce((s, v) => s + v, 0) / rs.length,
    profitFactor: grossLoss === 0 ? undefined : grossWin / grossLoss,
    averageR: rs.reduce((s, v) => s + v, 0) / rs.length,
    medianR: median(rs),
    maxDrawdown: maxDrawdown(equity),
    sharpe: sharpe(rs),
    sortino: sortino(rs),
  };
}

function median(sorted: readonly number[]): number | undefined {
  if (sorted.length === 0) {
    return undefined;
  }
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid];
  }
  const lower = sorted[mid - 1];
  const upper = sorted[mid];
  return lower === undefined || upper === undefined ? undefined : (lower + upper) / 2;
}

function runningEquity(trades: readonly ClosedTrade[]): number[] {
  const eq: number[] = [];
  let x = 0;
  for (const t of [...trades].sort((a, b) => a.closedAt.getTime() - b.closedAt.getTime())) {
    x += t.r;
    eq.push(x);
  }
  return eq;
}

function maxDrawdown(equity: readonly number[]): number | undefined {
  if (equity.length === 0) {
    return undefined;
  }
  let peak = equity[0] ?? 0;
  let dd = 0;
  for (const x of equity) {
    peak = Math.max(peak, x);
    dd = Math.min(dd, x - peak);
  }
  return dd;
}

function sharpe(rs: readonly number[]): number | undefined {
  if (rs.length < 2) {
    return undefined;
  }
  const mean = rs.reduce((s, v) => s + v, 0) / rs.length;
  const varr = rs.reduce((s, v) => s + (v - mean) ** 2, 0) / (rs.length - 1);
  const sd = Math.sqrt(varr);
  return sd === 0 ? undefined : mean / sd;
}

function sortino(rs: readonly number[]): number | undefined {
  if (rs.length < 2) {
    return undefined;
  }
  const mean = rs.reduce((s, v) => s + v, 0) / rs.length;
  const downs = rs.filter((r) => r < 0);
  if (downs.length === 0) {
    return undefined;
  }
  const varr = downs.reduce((s, v) => s + v ** 2, 0) / downs.length;
  const dd = Math.sqrt(varr);
  return dd === 0 ? undefined : mean / dd;
}
