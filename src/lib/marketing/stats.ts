import type { FunnelMetrics, MetricSnapshot } from "@/lib/types";

/**
 * Inverse standard normal CDF (Acklam approximation) for z-scores.
 */
function normalInverse(p: number): number {
  if (p <= 0 || p >= 1) throw new Error("Probability must be strictly between 0 and 1");
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.38357751867269e2, -3.066479806614716e1, 2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
    -2.549732539343734, 4.374664141464968, 2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996,
    3.754408661907416,
  ];
  const pLow = 0.02425;
  const pHigh = 1 - pLow;

  if (p < pLow) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (p <= pHigh) {
    const q = p - 0.5;
    const r = q * q;
    return (
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
    );
  }
  const q = Math.sqrt(-2 * Math.log(1 - p));
  return -(
    (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  );
}

/**
 * Standard normal CDF (Abramowitz & Stegun approximation).
 */
export function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const poly =
    t *
    (0.31938153 +
      t *
        (-0.356563782 +
          t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  const pdf = Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
  const prob = 1 - pdf * poly;
  return z >= 0 ? prob : 1 - prob;
}

/**
 * Sample size per variant for two-sided two-proportion z-test.
 * Adjusts alpha using Bonferroni correction when comparing >2 variants.
 */
export function sampleSizePerVariant(params: {
  baselineRate: number;
  mdeRelative: number;
  alpha?: number;
  power?: number;
  numVariants?: number;
}): number {
  const p1 = Math.min(Math.max(params.baselineRate, 0.0005), 0.95);
  const p2 = Math.min(Math.max(p1 * (1 + params.mdeRelative), 0.0006), 0.99);
  const numVariants = Math.max(2, params.numVariants ?? 2);
  const comparisons = Math.max(1, numVariants - 1);
  const adjustedAlpha = (params.alpha ?? 0.05) / comparisons;
  const power = params.power ?? 0.8;

  const zAlpha = normalInverse(1 - adjustedAlpha / 2);
  const zBeta = normalInverse(power);
  const pBar = (p1 + p2) / 2;
  const diff = Math.abs(p2 - p1);
  if (diff <= 0) return 0;

  const numerator =
    (zAlpha * Math.sqrt(2 * pBar * (1 - pBar)) +
      zBeta * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2))) **
    2;
  return Math.ceil(numerator / (diff * diff));
}

export function estimatedDurationDays(params: {
  samplePerVariant: number;
  numVariants: number;
  dailyTraffic: number;
  exposureFraction: number;
}): number {
  const effectiveDaily = Math.max(1, params.dailyTraffic * Math.max(0.01, params.exposureFraction));
  const rawDays = Math.ceil((params.samplePerVariant * params.numVariants) / effectiveDaily);
  return Math.max(7, rawDays); // Minimum 1 full week per sample-size-guide.md
}

export interface TwoPropTestResult {
  controlRate: number;
  variantRate: number;
  absoluteDiff: number;
  relativeLift: number | null;
  zScore: number;
  pValue: number;
  ci95Low: number;
  ci95High: number;
  significant: boolean;
  verdict: "significant_winner" | "significant_loser" | "inconclusive" | "insufficient_sample";
}

export function twoProportionZTest(params: {
  controlSuccesses: number;
  controlTotal: number;
  variantSuccesses: number;
  variantTotal: number;
  alpha?: number;
  minSamplePerArm?: number;
}): TwoPropTestResult {
  const alpha = params.alpha ?? 0.05;
  const minSample = params.minSamplePerArm ?? 100;
  const n1 = Math.max(0, params.controlTotal);
  const n2 = Math.max(0, params.variantTotal);
  const x1 = Math.min(Math.max(0, params.controlSuccesses), n1);
  const x2 = Math.min(Math.max(0, params.variantSuccesses), n2);

  if (n1 === 0 || n2 === 0) {
    return {
      controlRate: 0,
      variantRate: 0,
      absoluteDiff: 0,
      relativeLift: null,
      zScore: 0,
      pValue: 1,
      ci95Low: 0,
      ci95High: 0,
      significant: false,
      verdict: "insufficient_sample",
    };
  }

  const p1 = x1 / n1;
  const p2 = x2 / n2;
  const absDiff = p2 - p1;
  const relativeLift = p1 > 0 ? absDiff / p1 : null;

  const pPool = (x1 + x2) / (n1 + n2);
  const sePool = Math.sqrt(pPool * (1 - pPool) * (1 / n1 + 1 / n2));
  const zScore = sePool > 0 ? absDiff / sePool : 0;
  const pValue = sePool > 0 ? Math.min(1, Math.max(0, 2 * (1 - normalCdf(Math.abs(zScore))))) : 1;

  // Wald 95% CI for difference in proportions (unpooled SE)
  const seDiff = Math.sqrt((p1 * (1 - p1)) / n1 + (p2 * (1 - p2)) / n2);
  const z95 = 1.959963984540054;
  const ci95Low = absDiff - z95 * seDiff;
  const ci95High = absDiff + z95 * seDiff;

  const sampleAdequate = n1 >= minSample && n2 >= minSample;
  const significant = sampleAdequate && pValue < alpha;

  let verdict: TwoPropTestResult["verdict"] = "inconclusive";
  if (!sampleAdequate) verdict = "insufficient_sample";
  else if (significant && absDiff > 0) verdict = "significant_winner";
  else if (significant && absDiff < 0) verdict = "significant_loser";

  return {
    controlRate: p1,
    variantRate: p2,
    absoluteDiff: absDiff,
    relativeLift,
    zScore,
    pValue,
    ci95Low,
    ci95High,
    significant,
    verdict,
  };
}

export function iceScore(impact: number, confidence: number, ease: number): number {
  const clamp = (n: number) => Math.min(10, Math.max(1, n));
  return Number(((clamp(impact) + clamp(confidence) + clamp(ease)) / 3).toFixed(2));
}

export function safeDiv(num: number, den: number): number | null {
  if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0) return null;
  return num / den;
}

/**
 * Computes matched-window funnel metrics by summing raw counts first,
 * never averaging per-row rates (per analytics/SKILL.md).
 */
export function aggregateFunnelMetrics(snapshots: MetricSnapshot[]): FunnelMetrics {
  if (snapshots.length === 0) {
    return {
      spend: 0,
      impressions: 0,
      reach: 0,
      views3s: 0,
      views15s: 0,
      clicks: 0,
      landingViews: 0,
      addToCarts: 0,
      purchases: 0,
      netRevenue: 0,
      frequency: 0,
      cpm: null,
      cpc: null,
      thumbstopRate: null,
      holdRate: null,
      ctr: null,
      lpConnectRate: null,
      atcRate: null,
      lpCvr: null,
      clickCvr: null,
      cpa: null,
      roas: null,
      rpv: null,
      windowStart: null,
      windowEnd: null,
      hasSimulated: false,
      snapshotCount: 0,
    };
  }

  let spend = 0;
  let impressions = 0;
  let reach = 0;
  let views3s = 0;
  let views15s = 0;
  let clicks = 0;
  let landingViews = 0;
  let addToCarts = 0;
  let purchases = 0;
  let revenue = 0;
  let refunds = 0;
  let hasSimulated = false;
  let windowStart = snapshots[0].windowStart;
  let windowEnd = snapshots[0].windowEnd;

  for (const s of snapshots) {
    spend += s.spend;
    impressions += s.impressions;
    reach += s.reach;
    views3s += s.views3s;
    views15s += s.views15s;
    clicks += s.clicks;
    landingViews += s.landingViews;
    addToCarts += s.addToCarts;
    purchases += s.purchases;
    revenue += s.revenue;
    refunds += s.refunds;
    if (s.isSimulated) hasSimulated = true;
    if (s.windowStart < windowStart) windowStart = s.windowStart;
    if (s.windowEnd > windowEnd) windowEnd = s.windowEnd;
  }

  const netRevenue = Math.max(0, revenue - refunds);
  const frequency = reach > 0 ? impressions / reach : 0;

  return {
    spend,
    impressions,
    reach,
    views3s,
    views15s,
    clicks,
    landingViews,
    addToCarts,
    purchases,
    netRevenue,
    frequency,
    cpm: impressions > 0 ? (spend / impressions) * 1000 : null,
    cpc: safeDiv(spend, clicks),
    thumbstopRate: safeDiv(views3s, impressions),
    holdRate: safeDiv(views15s, views3s),
    ctr: safeDiv(clicks, impressions),
    lpConnectRate: safeDiv(landingViews, clicks),
    atcRate: safeDiv(addToCarts, landingViews),
    lpCvr: safeDiv(purchases, landingViews),
    clickCvr: safeDiv(purchases, clicks),
    cpa: safeDiv(spend, purchases),
    roas: safeDiv(netRevenue, spend),
    rpv: safeDiv(netRevenue, landingViews),
    windowStart,
    windowEnd,
    hasSimulated,
    snapshotCount: snapshots.length,
  };
}

/**
 * Meta Decision System ad-count ceiling:
 * Ceiling = (dailyBudget * 14) / (2 * targetCpa)
 */
export function computeAdCountCeiling(dailyBudget: number, targetCpa: number): number {
  if (dailyBudget <= 0 || targetCpa <= 0) return 0;
  return Math.max(1, Math.floor((dailyBudget * 14) / (2 * targetCpa)));
}

/**
 * Minimum fair-share 7-day spend check inside a Testing campaign.
 */
export function fairShareMinSpend(testingDailyBudget: number, activeTestAds: number): number {
  if (testingDailyBudget <= 0 || activeTestAds <= 0) return 0;
  return (testingDailyBudget / activeTestAds) * 7 * 0.5;
}
