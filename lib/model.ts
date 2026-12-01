// Token Radar — the value model (radar-3).
//
// One sealed DefiLlama snapshot in, one ranked board out. Every number below is
// derived from the snapshot's own figures; no protocol name is ever special-cased
// and no row is hand-picked.
//
//   implied value = tvl_usd x category multiple x growth x maturity x breadth x risk
//
//   category multiple  the market's own price for a dollar of TVL in this
//                      protocol's category: the median mcap/TVL of the live-token
//                      protocols in the same category, shrunk toward the global
//                      median when the category has few live names, clamped to
//                      [0.05, 1.50]. A category with no live protocol at all takes
//                      the global median. This is what a launch would be worth if
//                      the market priced the new token the way it prices the
//                      tokens already trading in the same business.
//   growth             1 + clamp(change_7d, -50, 100) / 100 x 0.5 — a protocol
//                      whose TVL is compounding gets more credit, one shrinking
//                      gets less, and a single wild week cannot dominate.
//   maturity           0.70 + min(age_days, 1095) / 1095 x 0.30 — the longer a
//                      protocol has run with no token on record, the more the
//                      launch is overdue; an unknown listing date uses 365 days.
//   breadth            1 + 0.02 x min(chains - 1, 10) — a protocol live on more
//                      chains reaches more farmers, capped at +20%.
//   risk               a discount for what the record does not prove: an
//                      unreported 7-day change, an unknown listing date, a
//                      single chain, a move over 50% in a week, under 90 days
//                      of age, or TVL under $10M each cost 2–5%, floored at
//                      x0.70. A clean record keeps the full value.
//
//   factor scores      five 0–100 scores, NEXUS-inspired, weighted into one
//                      composite: TVL growth 30%, launch potential 25%,
//                      activity 10%, ecosystem 10%, risk quality 25%. A factor
//                      is absent when the snapshot carries no field for it, and
//                      the composite is then weighted over the factors present;
//                      confidence is the share of the weight present, and a row
//                      under 80% confidence is provisional. Three NEXUS factors
//                      are NOT scored — user growth, smart money, funding —
//                      because the snapshot carries no user counts, no wallet
//                      data and no funding data, so their weights were
//                      redistributed to TVL growth, launch potential and risk
//                      quality rather than guessed from a proxy that does not
//                      exist. Activity is a proxy from |change_7d| (movement is
//                      live usage), launch potential from age without a token,
//                      and ecosystem from chain count plus a major chain
//                      (Ethereum, Solana or Base).
//
// The board ranks every protocol the snapshot records as pre-token (no market
// cap, no CoinGecko id, no symbol) that is not a wrapped, staked or bridged
// product of a token that already trades: not a Bridge / Canonical Bridge /
// Liquid Staking / Liquid Restaking / Restaked BTC / CEX category, not a name
// ending in a version marker (V2, v2, 2.0 and the like), not a name carrying a
// whole word "wrapped", "staked" or "staking", and not a name beginning with an
// exchange's name. The snapshot carries no parent-protocol field, so that one
// exclusion cannot be re-derived here; the watchlist the house built from the
// full DefiLlama record is the floor and is always covered in full.

/** One protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, stated in the dashboard and nowhere else. */
export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  multiple_floor: number;
  multiple_cap: number;
  shrink_prior: number;
  breadth_step: number;
  breadth_cap: number;
  risk_floor: number;
  risk_growth_unverified: number;
  risk_age_unknown: number;
  risk_single_chain: number;
  risk_extreme_move: number;
  risk_too_young: number;
  risk_small_tvl: number;
  risk_extreme_pct: number;
  risk_young_days: number;
  risk_small_tvl_usd: number;
  weight_tvl_growth: number;
  weight_launch_potential: number;
  weight_activity: number;
  weight_ecosystem: number;
  weight_risk_quality: number;
  confidence_ready: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.5,
  growth_floor: -50,
  growth_cap: 100,
  maturity_floor: 0.7,
  maturity_range: 0.3,
  maturity_days: 1095,
  unknown_age_days: 365,
  multiple_floor: 0.05,
  multiple_cap: 1.5,
  shrink_prior: 5,
  breadth_step: 0.02,
  breadth_cap: 10,
  risk_floor: 0.7,
  risk_growth_unverified: 0.97,
  risk_age_unknown: 0.95,
  risk_single_chain: 0.97,
  risk_extreme_move: 0.95,
  risk_too_young: 0.95,
  risk_small_tvl: 0.98,
  risk_extreme_pct: 50,
  risk_young_days: 90,
  risk_small_tvl_usd: 10_000_000,
  weight_tvl_growth: 0.3,
  weight_launch_potential: 0.25,
  weight_activity: 0.1,
  weight_ecosystem: 0.1,
  weight_risk_quality: 0.25,
  confidence_ready: 80,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-3';

/** How many live-token protocols the Live tab carries, by market cap. */
export const LIVE_ROWS = 24;

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  watchlist: boolean;
  age_days: number | null;
  implied_value_usd: number;
  model: {
    category_multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    breadth_multiplier: number;
    risk_multiplier: number;
    risk_flags: string[];
    factors: {
      tvl_growth: number | null;
      launch_potential: number | null;
      activity: number | null;
      ecosystem: number;
      risk_quality: number;
    };
    composite: number;
    confidence: number;
    status: 'ready' | 'provisional';
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row; the farm plan is derived in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  multiple: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  breadth_multiplier: number;
  risk_multiplier: number;
  risk_flags: string[];
  factors: {
    tvl_growth: number | null;
    launch_potential: number | null;
    activity: number | null;
    ecosystem: number;
    risk_quality: number;
  };
  composite: number;
  confidence: number;
  status: 'ready' | 'provisional';
  watchlist: boolean;
}

/** A live-token protocol: it already trades, so the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  global_multiple: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The median of a sorted array, or null when empty. */
function medianOf(sorted: number[]): number | null {
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/**
 * The category multiples, computed from the snapshot's live-token protocols:
 * for each category, the median of mcap_usd / tvl_usd over its live protocols,
 * shrunk toward the global median with a prior of `shrink_prior` protocols,
 * then clamped to [multiple_floor, multiple_cap]. A category with no live
 * protocol takes the global median. Pure snapshot arithmetic — no names.
 */
export function categoryMultiples(protocols: SnapshotProtocol[], model: ModelConstants): { byCategory: Map<string, number>; global: number } {
  const byCat = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of protocols) {
    if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0 || p.category === null) continue;
    const ratio = p.mcap_usd / p.tvl_usd;
    if (!Number.isFinite(ratio) || ratio <= 0) continue;
    all.push(ratio);
    const list = byCat.get(p.category) ?? [];
    list.push(ratio);
    byCat.set(p.category, list);
  }
  all.sort((a, b) => a - b);
  const globalRaw = medianOf(all) ?? 0.25;
  const clamp = (v: number): number => Math.min(model.multiple_cap, Math.max(model.multiple_floor, v));
  const global = clamp(globalRaw);
  const byCategory = new Map<string, number>();
  for (const [cat, ratios] of byCat) {
    ratios.sort((a, b) => a - b);
    const med = medianOf(ratios) ?? globalRaw;
    const shrunk = (ratios.length * med + model.shrink_prior * globalRaw) / (ratios.length + model.shrink_prior);
    byCategory.set(cat, clamp(shrunk));
  }
  return { byCategory, global };
}

/** What the record does not prove about one protocol, and what it costs. */
export interface RiskAssessment {
  flags: string[];
  multiplier: number;
}

/**
 * The risk engine: one flag and one discount per unverified, stale or
 * suspicious field, the product floored at `risk_floor`. Every flag is a
 * plain fact about the snapshot's own fields — nothing is inferred about a
 * protocol beyond what its record does or does not carry.
 */
export function riskFor(p: SnapshotProtocol, age: number | null, model: ModelConstants): RiskAssessment {
  const flags: string[] = [];
  let m = 1;
  if (p.change_7d === null) {
    flags.push('growth-unverified');
    m *= model.risk_growth_unverified;
  }
  if (p.listed_at === null) {
    flags.push('age-unknown');
    m *= model.risk_age_unknown;
  }
  if (p.chains.length === 1) {
    flags.push('single-chain');
    m *= model.risk_single_chain;
  }
  if (p.change_7d !== null && Math.abs(p.change_7d) > model.risk_extreme_pct) {
    flags.push('extreme-move');
    m *= model.risk_extreme_move;
  }
  if (age !== null && age < model.risk_young_days) {
    flags.push('too-young');
    m *= model.risk_too_young;
  }
  if (p.tvl_usd < model.risk_small_tvl_usd) {
    flags.push('small-tvl');
    m *= model.risk_small_tvl;
  }
  return { flags, multiplier: Math.max(model.risk_floor, m) };
}

/** The five factor scores (0–100), each null when the snapshot carries no field for it. */
export interface FactorScores {
  tvl_growth: number | null;
  launch_potential: number | null;
  activity: number | null;
  ecosystem: number;
  risk_quality: number;
}

/** The chains that count as a major ecosystem for the ecosystem factor. */
const MAJOR_CHAINS = new Set(['Ethereum', 'Solana', 'Base']);

/**
 * The NEXUS-inspired factor scores. TVL growth maps the clamped 7-day change
 * linearly to 0–100; launch potential is age without a token over 1095 days;
 * activity is the size of the 7-day move, capped at 50%, as a stand-in for
 * live usage; ecosystem is chain count plus a major-chain bonus; risk quality
 * rescales the risk multiplier to 0–100. The composite weights only the
 * factors present; confidence is the share of the weight present, and a row
 * under `confidence_ready` is provisional.
 */
export function factorScores(
  p: SnapshotProtocol,
  age: number | null,
  riskMultiplier: number,
  model: ModelConstants,
): { factors: FactorScores; composite: number; confidence: number; status: 'ready' | 'provisional' } {
  const growth = p.change_7d === null ? null : ((Math.min(model.growth_cap, Math.max(model.growth_floor, p.change_7d)) - model.growth_floor) / (model.growth_cap - model.growth_floor)) * 100;
  const launch = age === null ? null : (Math.min(Math.max(age, 0), model.maturity_days) / model.maturity_days) * 100;
  const activity = p.change_7d === null ? null : (Math.min(Math.abs(p.change_7d), model.risk_extreme_pct) / model.risk_extreme_pct) * 100;
  const n = p.chains.length;
  let ecosystem = n <= 1 ? 30 : n === 2 ? 55 : n === 3 ? 70 : n <= 5 ? 85 : 100;
  if (p.chains.some((c) => MAJOR_CHAINS.has(c))) ecosystem = Math.min(100, ecosystem + 10);
  const riskQuality = ((riskMultiplier - model.risk_floor) / (1 - model.risk_floor)) * 100;
  const factors: FactorScores = { tvl_growth: growth, launch_potential: launch, activity, ecosystem, risk_quality: riskQuality };
  const weighted: [number | null, number][] = [
    [growth, model.weight_tvl_growth],
    [launch, model.weight_launch_potential],
    [activity, model.weight_activity],
    [ecosystem, model.weight_ecosystem],
    [riskQuality, model.weight_risk_quality],
  ];
  let num = 0;
  let den = 0;
  for (const [score, w] of weighted) {
    if (score === null) continue;
    num += w * score;
    den += w;
  }
  const composite = den > 0 ? num / den : 0;
  const confidence = den * 100;
  return { factors, composite, confidence, status: confidence < model.confidence_ready ? 'provisional' : 'ready' };
}

/** The six factors and the implied value one protocol gets under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
  multiple: number,
): {
  implied: number;
  growthPct: number;
  growthMult: number;
  maturityMult: number;
  breadthMult: number;
  risk: RiskAssessment;
  factors: FactorScores;
  composite: number;
  confidence: number;
  status: 'ready' | 'provisional';
  age: number | null;
} {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const breadthMult = 1 + model.breadth_step * Math.min(Math.max(protocol.chains.length - 1, 0), model.breadth_cap);
  const risk = riskFor(protocol, age, model);
  const scored = factorScores(protocol, age, risk.multiplier, model);
  const implied = Math.max(1, Math.round(protocol.tvl_usd * multiple * growthMult * maturityMult * breadthMult * risk.multiplier));
  return { implied, growthPct, growthMult, maturityMult, breadthMult, risk, factors: scored.factors, composite: scored.composite, confidence: scored.confidence, status: scored.status, age };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories whose product is a wrapped, staked or bridged form of a token that trades. */
const WRAPPED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** A whole word "wrapped", "staked" or "staking" anywhere in the name. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

/** Names that begin with an exchange's name are that exchange's product. */
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token and not a wrapped, staked or bridged product. */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && WRAPPED_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  if (EXCHANGE_PREFIX.test(p.name)) return false;
  return true;
}

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm') || c.includes('aggregator')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt token.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options') || c.includes('basis')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedged position.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('asset management')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the vault shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa') || c.includes('real world')) return `Mint $${capital} of the protocol's yield-bearing asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active.`;
  if (c.includes('privacy')) return `Deposit $${capital} into ${name}'s shielded pool on ${chain} and keep the receipt.`;
  if (c.includes('launchpad')) return `Stake $${capital} through ${name}'s launch pool on ${chain} and join one sale.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** Each risk flag in the plain words the farm plan uses. */
export const RISK_PHRASES: Record<string, string> = {
  'growth-unverified': 'its 7-day change is not reported',
  'age-unknown': 'its listing date is not in the record',
  'single-chain': 'it runs on one chain only',
  'extreme-move': 'its 7-day move is unusually large',
  'too-young': 'it is under 90 days old',
  'small-tvl': 'its TVL is under $10M',
};

/**
 * A protocol's farm plan: seven steps, each an action with a cost and a time,
 * plus one risk-aware step when the record leaves something unverified.
 * Derived from the protocol's own record (category, chains, TVL, age), never
 * from a hand-written list of names. The second chain, when there is one, gets
 * its own step: activity on two chains is two footprints, not one.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null, model: ModelConstants = MODEL): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const steps: FarmStep[] = [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
  ];
  if (p.chains.length > 1) {
    steps.push({
      text: `Repeat the same position on ${p.chains[1]} with half the capital, so the activity shows on two chains.`,
      cost: `$${Math.floor(capital / 2)} of capital and about $4 of gas`,
      time: '10 minutes',
    });
  }
  steps.push(
    {
      text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
  );
  const risk = riskFor(p, age, model);
  if (risk.flags.length > 0) {
    const items = risk.flags.map((f) => RISK_PHRASES[f] ?? f).join('; ');
    steps.push({
      text: `Check the record before sizing up: ${items}. Verify each one on the protocol's own page before putting in more than this position's capital.`,
      cost: 'no fee to check',
      time: '10 minutes',
    });
  }
  steps.push(
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  );
  return steps;
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const { byCategory, global } = categoryMultiples(snapshot.protocols, model);
  const watch = new Set(snapshot.watchlist);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug it names, even one the snapshot no
  // longer carries (it cannot, but coverage is the gate's row and is never gambled).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every other rankable pre-token protocol, whatever its TVL.
  // No TVL cap here: the radar exists to find the early ones, and the floor is
  // never the whole board.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }
  const scored = [...chosen.values()].map((p) => {
    const multiple = p.category !== null && byCategory.has(p.category) ? byCategory.get(p.category)! : global;
    const v = impliedValue(p, snapshot.as_of, model, multiple);
    return { p, multiple, ...v };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token' as const,
    watchlist: watch.has(s.p.slug),
    age_days: s.age,
    implied_value_usd: s.implied,
    model: {
      category_multiple: round4(s.multiple),
      growth_pct: s.growthPct,
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
      breadth_multiplier: round4(s.breadthMult),
      risk_multiplier: round4(s.risk.multiplier),
      risk_flags: s.risk.flags,
      factors: {
        tvl_growth: s.factors.tvl_growth === null ? null : round4(s.factors.tvl_growth),
        launch_potential: s.factors.launch_potential === null ? null : round4(s.factors.launch_potential),
        activity: s.factors.activity === null ? null : round4(s.factors.activity),
        ecosystem: round4(s.factors.ecosystem),
        risk_quality: round4(s.factors.risk_quality),
      },
      composite: round4(s.composite),
      confidence: round4(s.confidence),
      status: s.status,
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** The live-token protocols, by market cap, for the dashboard's Live tab. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1))
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js, with the farm plan derived in the page. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    multiple: row.model.category_multiple,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    breadth_multiplier: row.model.breadth_multiplier,
    risk_multiplier: row.model.risk_multiplier,
    risk_flags: row.model.risk_flags,
    factors: row.model.factors,
    composite: row.model.composite,
    confidence: row.model.confidence,
    status: row.model.status,
    watchlist: row.watchlist,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !r.watchlist).length;
  const { global } = categoryMultiples(snapshot.protocols, model);
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    global_multiple: global,
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board.every((r) => r.implied_value_usd === board[0]!.implied_value_usd)) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) {
      const t = s.trim();
      if (t.length < 20 || t.length > 600) return `${r.slug} has a farm step of ${t.length} characters`;
    }
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 100_000_000_000_000) {
      return `${r.slug} has implied value ${r.implied_value_usd}`;
    }
    if (typeof r.slug !== 'string' || r.slug.length < 1 || r.slug.length > 128 || /\s/.test(r.slug)) return `${r.slug} has a bad slug`;
    if (typeof r.name !== 'string' || r.name.length === 0) return `${r.slug} has an empty name`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
