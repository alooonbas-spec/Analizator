/**
 * Named, documented thresholds used by the reasoning engines.
 *
 * None of these values are trading signals. They are quality, structure,
 * and risk gates. Adaptive learning may adjust factor *weights* after a
 * statistically sufficient sample; these gates stay explicit so they can
 * be audited rather than hidden as unexplained literals.
 */

/** Score domain used by every engine: 0 (none) through 100 (full). */
export const SCORE_MIN = 0;
export const SCORE_MAX = 100;

/**
 * Net score (bull − bear) after which stance becomes LONG rather than NEUTRAL.
 * 25/100 is a modest agreement threshold: enough to state a directional
 * bias, not enough to force an entry.
 */
export const LONG_NET_THRESHOLD = 25;

/** Symmetric short-side net-score threshold. */
export const SHORT_NET_THRESHOLD = -25;

/**
 * Net score required for STRONG_LONG / STRONG_SHORT.
 * Requires both a large directional gap and (separately) high confidence.
 */
export const STRONG_NET_THRESHOLD = 55;

/**
 * Confidence floor for a non-neutral stance. Confidence measures
 * *agreement quality of available evidence*, not probability of profit.
 */
export const STANCE_CONFIDENCE_FLOOR = 45;

/** Confidence floor for a STRONG_* stance. */
export const STRONG_CONFIDENCE_FLOOR = 70;

/**
 * Minimum R-multiple (reward / risk) accepted for a live scenario.
 * Below this, expected edge rarely survives spread, slippage, and error.
 */
export const MIN_RISK_REWARD = 1.5;

/**
 * If modeled expected value after costs is at or below this (in R),
 * the cost engine vetoes the trade. Zero is the break-even line.
 */
export const MIN_EXPECTED_VALUE_R = 0;

/**
 * Wilder ATR lookback. 14 is the conventional default; it is a smoothing
 * window, not a predictive claim.
 */
export const ATR_PERIOD = 14;

/**
 * Realized-volatility annualization for daily bars (252 sessions).
 * Intraday callers should pass an explicit periods-per-year instead.
 */
export const TRADING_DAYS_PER_YEAR = 252;

/**
 * Rolling window used to rank current ATR against its own history.
 * 100 observations is enough for coarse percentile buckets without
 * pretending to be a full distributional model.
 */
export const VOLATILITY_PERCENTILE_WINDOW = 100;

/** Percentile below which realized/ATR vol is classified LOW. */
export const VOL_PERCENTILE_LOW = 20;

/** Percentile below which vol is NORMAL (and above LOW). */
export const VOL_PERCENTILE_NORMAL = 70;

/** Percentile below which vol is HIGH (and above NORMAL); else EXTREME. */
export const VOL_PERCENTILE_HIGH = 90;

/**
 * Fractal swing half-width: a pivot must dominate this many bars on
 * each side. 2 is the smallest width that is not just a single-bar spike.
 */
export const SWING_FRACTAL_RADIUS = 2;

/**
 * Minimum closed candles on a timeframe before structure is computed.
 * Need at least two fractal radii plus a pivot, with extra context.
 */
export const MIN_STRUCTURE_CANDLES = 20;

/** Maximum equal-high/low distance as a fraction of ATR to treat as a cluster. */
export const EQUAL_EXTREME_ATR_FRACTION = 0.15;

/**
 * A close must remain beyond a level for this many bars before a
 * breakout is even a candidate. One-bar pokes are noise, not breaks.
 */
export const BREAKOUT_MIN_BARS_BEYOND = 2;

/**
 * Volume on the breakout bar must exceed this multiple of the recent
 * average. If volume is unavailable, breakout class stays NO_BREAKOUT
 * or is marked low-confidence — we do not invent volume.
 */
export const BREAKOUT_VOLUME_MULTIPLE = 1.2;

/**
 * Range of the breakout bar must exceed this multiple of ATR to count
 * as range expansion rather than a drift through a level.
 */
export const BREAKOUT_RANGE_ATR_MULTIPLE = 1.0;

/**
 * Pearson correlation below this absolute value is treated as unstable
 * rather than a tradable intermarket link. Correlation is never causation.
 */
export const CORRELATION_STABLE_ABS = 0.35;

/** Rolling window for "current" correlation. */
export const CORRELATION_CURRENT_WINDOW = 20;

/** Longer window used as the historical baseline. */
export const CORRELATION_HISTORICAL_WINDOW = 60;

/**
 * Maximum age of a price snapshot relative to analysis time before the
 * data-quality engine marks it stale for execution timeframes.
 */
export const PRICE_STALE_MS = 15 * 60 * 1000;

/**
 * Macro prints and official statistics are allowed to be older than
 * ticks. 7 days covers weekly releases without treating last month's
 * CPI as current.
 */
export const MACRO_STALE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Event-risk window: a high-importance scheduled event inside this
 * many milliseconds of now reduces confidence or forces NO_TRADE.
 */
export const EVENT_RISK_NEAR_MS = 4 * 60 * 60 * 1000;

/** High-importance events inside this window force NO_TRADE rather than a haircut. */
export const EVENT_RISK_BLOCK_MS = 30 * 60 * 1000;

/**
 * Default fraction of equity risked per trade when the caller does not
 * override. 1% is a conservative starting bound, not advice.
 */
export const DEFAULT_RISK_FRACTION = 0.01;

/**
 * Adaptive learning refuses to mutate weights below this closed-trade
 * sample. One loss or one news print is not a regime change.
 */
export const MIN_WEIGHT_UPDATE_SAMPLE = 100;

/**
 * Model validation refuses to call a strategy "effective" below this
 * out-of-sample trade count.
 */
export const MIN_VALIDATION_SAMPLE = 80;

/** Cache TTL for idempotent snapshot fragments. */
export const DEFAULT_CACHE_TTL_MS = 5 * 1000;

/** Token-bucket refill: 10 requests per second per source identity. */
export const DEFAULT_RATE_LIMIT_PER_SEC = 10;

/** Token-bucket burst capacity. */
export const DEFAULT_RATE_LIMIT_BURST = 20;

/** Default lookback (in ATR) used to place a structural invalidation. */
export const STRUCTURAL_STOP_ATR_BUFFER = 0.25;

/** Default target spacing in R multiples when a measured move is unavailable. */
export const DEFAULT_TARGET_R = [1.5, 2.5, 4.0] as const;

/**
 * Confidence haircut applied when a contradiction engine finds a
 * directional conflict between two primary engines.
 */
export const CONTRADICTION_CONFIDENCE_HAIRCUT = 20;

/**
 * If two primary engines disagree by more than this net-score gap,
 * the contradiction is treated as critical and forces NO_TRADE.
 */
export const CRITICAL_CONTRADICTION_GAP = 50;

/** Liquidity score below this (0-100) is treated as poor liquidity. */
export const POOR_LIQUIDITY_SCORE = 30;

/** Spread as a fraction of ATR above which costs typically consume edge. */
export const EXCESSIVE_SPREAD_ATR_FRACTION = 0.25;

/** Behavioral model probabilities are reported only when the pattern match score exceeds this. */
export const BEHAVIORAL_MATCH_FLOOR = 40;

/** Logger names. */
export const LOGGER_NAME = "universal-market-engine";
