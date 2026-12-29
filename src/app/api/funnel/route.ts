import { NextResponse } from "next/server";
import {
  getAppSettings,
  getProduct,
  listHooks,
  listMetricSnapshots,
} from "@/lib/db/repository";
import { aggregateFunnelMetrics } from "@/lib/marketing/stats";
import { evaluateHookPerformance } from "@/lib/marketing/decision-engine";
import type { MetricSnapshot } from "@/lib/types";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const productId = url.searchParams.get("productId");
  if (!productId) return NextResponse.json({ error: "productId required" }, { status: 400 });

  const product = getProduct(productId);
  if (!product) return NextResponse.json({ error: "Product not found" }, { status: 404 });

  const settings = getAppSettings();
  const hooks = listHooks(product.id);
  const snapshots = listMetricSnapshots(product.id);
  const aggregate = aggregateFunnelMetrics(snapshots);

  const byHook = new Map<string, MetricSnapshot[]>();
  const byOpeningMove = new Map<string, MetricSnapshot[]>();
  const byFormat = new Map<string, MetricSnapshot[]>();

  for (const s of snapshots) {
    const arr = byHook.get(s.hookId) ?? [];
    arr.push(s);
    byHook.set(s.hookId, arr);
  }

  const leaderboard = hooks
    .map((hook) => {
      const snaps = byHook.get(hook.id) ?? [];
      const moveArr = byOpeningMove.get(hook.openingMove) ?? [];
      moveArr.push(...snaps);
      byOpeningMove.set(hook.openingMove, moveArr);

      const fmtArr = byFormat.get(hook.formatId) ?? [];
      fmtArr.push(...snaps);
      byFormat.set(hook.formatId, fmtArr);

      const evaluation = evaluateHookPerformance({
        hook,
        product,
        snapshots: snaps,
        minImpressions: settings.minImpressionsToJudge,
      });
      return { hook, evaluation };
    })
    .sort((a, b) => b.evaluation.compositeScore - a.evaluation.compositeScore);

  const openingMoveRollup = [...byOpeningMove.entries()].map(([openingMove, snaps]) => ({
    openingMove,
    metrics: aggregateFunnelMetrics(snaps),
  }));

  const formatRollup = [...byFormat.entries()].map(([formatId, snaps]) => ({
    formatId,
    metrics: aggregateFunnelMetrics(snaps),
  }));

  return NextResponse.json({
    product,
    aggregate,
    leaderboard,
    openingMoveRollup,
    formatRollup,
    snapshotCount: snapshots.length,
  });
}
