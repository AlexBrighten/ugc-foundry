import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createExperiment,
  getHook,
  getProduct,
  listExperiments,
  listMetricSnapshots,
} from "@/lib/db/repository";
import { aggregateFunnelMetrics, twoProportionZTest } from "@/lib/marketing/stats";

const createSchema = z.object({
  productId: z.string(),
  name: z.string().min(3).max(140),
  hypothesis: z.string().min(10).max(600),
  axisTested: z.enum([
    "visual_action",
    "spoken_line",
    "caption_text",
    "on_ramp",
    "opening_move",
    "format",
    "cta",
    "angle",
    "none",
  ]),
  primaryMetric: z.enum(["thumbstopRate", "holdRate", "ctr", "lpCvr", "clickCvr"]),
  guardrailMetric: z.string().optional(),
  baselineRate: z.number().gt(0).lt(0.95),
  mdeRelative: z.number().gt(0.01).lte(2),
  dailyTraffic: z.number().int().min(10),
  exposureFraction: z.number().gt(0.01).lte(1).optional(),
  iceImpact: z.number().int().min(1).max(10),
  iceConfidence: z.number().int().min(1).max(10),
  iceEase: z.number().int().min(1).max(10),
  hookIds: z.array(z.string()).min(2).max(4),
});

function extractCounts(
  metric: "thumbstopRate" | "holdRate" | "ctr" | "lpCvr" | "clickCvr",
  agg: ReturnType<typeof aggregateFunnelMetrics>
): { successes: number; total: number } {
  switch (metric) {
    case "thumbstopRate":
      return { successes: agg.views3s, total: agg.impressions };
    case "holdRate":
      return { successes: agg.views15s, total: agg.views3s };
    case "ctr":
      return { successes: agg.clicks, total: agg.impressions };
    case "lpCvr":
      return { successes: agg.purchases, total: agg.landingViews };
    case "clickCvr":
      return { successes: agg.purchases, total: agg.clicks };
  }
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const productId = url.searchParams.get("productId");
  if (!productId) return NextResponse.json({ error: "productId required" }, { status: 400 });

  const experiments = listExperiments(productId);
  const snapshots = listMetricSnapshots(productId);
  const byHook = new Map<string, typeof snapshots>();
  for (const s of snapshots) {
    const arr = byHook.get(s.hookId) ?? [];
    arr.push(s);
    byHook.set(s.hookId, arr);
  }

  const enriched = experiments.map((exp) => {
    const adjustedAlpha = exp.alpha / Math.max(1, exp.variants.length - 1);
    const controlVar = exp.variants.find((v) => v.isControl) ?? exp.variants[0];
    const controlAgg = aggregateFunnelMetrics(byHook.get(controlVar?.hookId ?? "") ?? []);
    const controlCounts = extractCounts(exp.primaryMetric, controlAgg);

    const variants = exp.variants.map((v) => {
      const hook = getHook(v.hookId);
      const agg = aggregateFunnelMetrics(byHook.get(v.hookId) ?? []);
      const counts = extractCounts(exp.primaryMetric, agg);
      const test = v.isControl
        ? null
        : twoProportionZTest({
            controlSuccesses: controlCounts.successes,
            controlTotal: controlCounts.total,
            variantSuccesses: counts.successes,
            variantTotal: counts.total,
            alpha: adjustedAlpha,
            minSamplePerArm: Math.min(exp.requiredSamplePerVariant, 250),
          });
      const sampleProgress =
        exp.requiredSamplePerVariant > 0
          ? Math.min(1, counts.total / exp.requiredSamplePerVariant)
          : 0;
      return {
        ...v,
        hookCaption: hook?.captionText ?? v.hookId,
        counts,
        metrics: agg,
        sampleProgress,
        test,
      };
    });

    return {
      ...exp,
      adjustedAlpha,
      variants,
    };
  });

  return NextResponse.json({ experiments: enriched });
}

export async function POST(req: Request) {
  const parsed = createSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid experiment", details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  const product = getProduct(parsed.data.productId);
  if (!product) return NextResponse.json({ error: "Product not found" }, { status: 404 });

  const exp = createExperiment(parsed.data);
  return NextResponse.json({ experiment: exp }, { status: 201 });
}
