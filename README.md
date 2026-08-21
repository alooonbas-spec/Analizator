# Universal Market Reasoning Engine

Decision-support library for multi-asset markets (FOREX, CRYPTO, COMMODITY, EQUITY, BOND, INDEX, ETF, and other liquid instruments).

This is **not** a signal indicator. It does not claim that price will move a certain way, that a trade is guaranteed, or that confidence is a probability of profit.

The core question sequence is:

1. What is happening?
2. Why is it happening?
3. Which asset or factor is stronger?
4. What regime are we in?
5. Where is liquidity?
6. What does the higher timeframe say?
7. What does the lower timeframe say?
8. What event can invalidate the scenario?
9. Is there a statistical edge after costs and risk?
10. Trade / wait / no trade.

## Install

```bash
npm install
npm test
npm run build
```

## Usage

```ts
import { createEngine, formatDecisionCard } from "universal-market-engine";

const engine = createEngine();
const report = engine.analyze(snapshot);
console.log(formatDecisionCard(report));
```

`snapshot` is a typed `MarketSnapshot`. The engine never invents prices, news, volume, open interest, or probabilities. Missing series are reported as `DATA INSUFFICIENT` or as `missing` fields on the responsible engine.

Allowed stance values: `STRONG_LONG`, `LONG`, `NEUTRAL`, `SHORT`, `STRONG_SHORT`, `NO_TRADE`.

Actionable decisions: `LONG`, `SHORT`, or `NO_TRADE`.

A directional stance is not an entry. Entry requires **context + structure + setup + trigger + risk**.

## Architecture

```
AssetClassAdapter (Forex, Crypto, Commodity, Equity, Bond, Index, ETF, Other)
        │
        ▼
UniversalAnalysisPipeline   ← single decision core
        │
        ├── Fundamental / Macro / Central Bank
        ├── Relative Value / Intermarket / Geopolitical
        ├── Sentiment / Event risk / Catalysts
        ├── Multi-timeframe structure / Extremes / Breakout
        ├── Session (hours only; city name is not an open/close clock)
        ├── Volatility / Liquidity / Regime / Behavioral models
        ├── Dynamic weights → Signal score
        ├── Contradiction / Cost / Risk / Expected value
        └── Explanation + trade scenario (or NO_TRADE)
```

Adapters change **which drivers, events, intermarket links, sentiment series, and weights** apply. They do not fork the decision engine.

Timeframes are a caller-supplied stack (default `D1 → H4 → H1 → M15 → M5 → M1`) with roles:

- higher → market context
- middle → structure
- lower → execution

## Safety

- Correlation is not causation.
- A historical pattern is not a guaranteed future result.
- News direction is not price direction.
- A technical breakout is not guaranteed continuation.
- A fundamental bias is not an immediate entry.
- Social media is sentiment only, never a fact source.
- Adaptive weight updates require a statistically sufficient sample and are not applied after one trade or one headline.

Explanation of a decision follows:

FACT → INTERPRETATION → TRANSMISSION MECHANISM → MARKET IMPACT → TECHNICAL CONFIRMATION → TRADE SCENARIO.

## CLI

Fixture names are synthetic series for tests and demos, not live market data.

```bash
npm run analyze -- gbpnzd
npm run analyze -- --json btcusd
npm run analyze -- --file path/to/snapshot.json
npm run analyze -- --universe
npm run analyze -- --compare gbpnzd usdjpy
npm run analyze -- --audit gbpnzd
npm run analyze -- --replay gbpnzd
npm run replay
npx tsx scripts/demo.ts
```

`--universe` runs the same engine over the bundled fixtures and prints a review table (actionable rows first, then confidence). It is not a forecast ranking.

`--compare` places two fixture reports side by side. Higher agreement is review order, not a pair-trade signal, and no correlation is inferred.

`--audit` lists critical and optional data gaps. Missing optional series are omitted, not filled.

`--template` prints the fixture snapshot as JSON so callers can see the required shape. It is still synthetic fixture data, not a live quote.

`--replay` walks an already-supplied candle series bar by bar. The quote at each step is that bar's close. Future prints are dropped. The decision mix is not a proof of edge. `--paper` paper-fills those decisions on later supplied OHLC only.

`--walk-dir` runs the same pipeline over JSON snapshots in a directory. An empty directory stays empty.

`DrawdownHalt` flags a halt only from caller-supplied closed trades. An empty journal is not treated as safe.

In-session status is computed only when `tradingHours` are supplied. A session name such as `London` is a label, not a clock.

`ScenarioMonitor.recheck(previousReport, laterSnapshot)` tests a prior invalidation against a caller-supplied later price. It does not fetch a live quote.

`WaitConditionEngine` restates failed entry gates when the decision is `NO_TRADE`. Order flow is a confirmation overlay: missing tape is not invented, and opposed tape is not a veto by itself.

## Paper trading and walk-forward

`MemoryPaperBroker` records fills only when the caller supplies `fillPrice`. `InMemoryTradeJournal` stores closed trades for performance slices. `RegistryCandleProvider` returns registered candles or an empty array. `SnapshotWalkForward` runs the same pipeline over a sequence of caller-supplied snapshots. None of these layers invent prices.

```ts
import { MemoryPaperBroker, InMemoryTradeJournal, SnapshotWalkForward } from "universal-market-engine";
```
