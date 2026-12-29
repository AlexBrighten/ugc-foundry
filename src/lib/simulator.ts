import { addMetricSnapshot, listHooks } from "@/lib/db/repository";
import type { MetricSnapshot, ProductProfile } from "@/lib/types";

/**
 * Deterministic seeded PRNG (Mulberry32) so simulation runs are reproducible
 * and clearly flagged isSimulated=true (never mixed silently with real data).
 */
function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function simulateFunnelMetricsForProduct(params: {
  product: ProductProfile;
  windowStart: string;
  windowEnd: string;
}): MetricSnapshot[] {
  const { product, windowStart, windowEnd } = params;
  const hooks = listHooks(product.id).filter((h) => h.status !== "discarded");
  const created: MetricSnapshot[] = [];
  const aov = Math.max(20, product.aov || 48);
  const tcpa = Math.max(10, product.targetCpa || aov * 0.4);

  hooks.forEach((hook, idx) => {
    const rng = seededRandom(hashString(`${hook.id}:${windowStart}:${idx}`));
    // Mix realistic archetypes so the user immediately sees winners, kills, and funnel leaks
    const bucket = idx % 4;
    const isStrong = bucket === 0 || hook.generation > 1;
    const isZeroSaleLoser = bucket === 1 && hook.generation === 1;
    const isWeakOnramp = bucket === 2 && hook.generation === 1;

    const impressions = Math.round(4500 + rng() * 9000);
    const frequency = Number((1.3 + rng() * (isStrong ? 1.5 : 1.1)).toFixed(2));
    const reach = Math.max(500, Math.round(impressions / frequency));
    const spend = Number(
      (isZeroSaleLoser ? tcpa * (3.3 + rng() * 0.9) : tcpa * (isStrong ? 6.5 : 4.2) * (0.85 + rng() * 0.35)).toFixed(2)
    );

    const thumbstop = isStrong ? 0.34 + rng() * 0.1 : isWeakOnramp ? 0.32 + rng() * 0.06 : 0.14 + rng() * 0.08;
    const hold = isStrong ? 0.29 + rng() * 0.1 : isWeakOnramp ? 0.09 + rng() * 0.04 : 0.14 + rng() * 0.07;
    const ctr = isStrong ? 0.019 + rng() * 0.01 : isZeroSaleLoser ? 0.005 + rng() * 0.003 : 0.01 + rng() * 0.005;
    const lpCvr = isStrong ? 0.045 + rng() * 0.025 : isWeakOnramp ? 0.01 + rng() * 0.008 : 0.015 + rng() * 0.01;

    const views3s = Math.round(impressions * thumbstop);
    const views15s = Math.round(views3s * hold);
    const clicks = Math.max(10, Math.round(impressions * ctr));
    const landingViews = Math.max(5, Math.round(clicks * (0.78 + rng() * 0.14)));
    const addToCarts = Math.round(landingViews * Math.min(0.35, lpCvr * 2.6));
    const purchases = isZeroSaleLoser
      ? 0
      : isStrong
        ? Math.max(6, Math.round(spend / (tcpa * (0.68 + rng() * 0.22))))
        : Math.max(1, Math.round(landingViews * lpCvr));
    const revenue = Number((purchases * aov).toFixed(2));
    const refunds = Number((purchases > 3 ? aov * Math.floor(rng() * 1.2) : 0).toFixed(2));

    created.push(
      addMetricSnapshot({
        productId: product.id,
        hookId: hook.id,
        windowStart,
        windowEnd,
        platform: hook.platform,
        spend,
        impressions,
        reach,
        views3s,
        views15s,
        clicks,
        landingViews,
        addToCarts,
        purchases,
        revenue,
        refunds,
        frequency,
        isSimulated: true,
        notes: `Deterministic simulation (${isStrong ? "strong performer" : isZeroSaleLoser ? "kill-gate loser" : isWeakOnramp ? "broken on-ramp" : "mid-band"}).`,
      })
    );
  });

  return created;
}
