import {
  addLearning,
  createHook,
  getAppSettings,
  getProduct,
  listGroundedInputs,
  listHooks,
  listLearnings,
  listMetricSnapshots,
  recordEvolutionRun,
  updateHookStatus,
} from "@/lib/db/repository";
import { evaluateHookPerformance } from "@/lib/marketing/decision-engine";
import { mutateWinningHook } from "@/lib/ai/claude-engine";
import type { EvolutionRun, HookEvaluation, UgcHook } from "@/lib/types";
import { slugify } from "@/lib/utils";

export interface EvolutionPlan {
  productId: string;
  killSwitchActive: boolean;
  evaluated: HookEvaluation[];
  toDiscard: { hook: UgcHook; eval: HookEvaluation }[];
  toPromoteOrScale: { hook: UgcHook; eval: HookEvaluation }[];
  toMutate: { hook: UgcHook; eval: HookEvaluation }[];
  waiting: { hook: UgcHook; eval: HookEvaluation }[];
}

export function buildEvolutionPlan(productId: string): EvolutionPlan | null {
  const product = getProduct(productId);
  if (!product) return null;
  const settings = getAppSettings();
  const hooks = listHooks(product.id);
  const snapshots = listMetricSnapshots(product.id);

  const byHook = new Map<string, typeof snapshots>();
  for (const s of snapshots) {
    const arr = byHook.get(s.hookId) ?? [];
    arr.push(s);
    byHook.set(s.hookId, arr);
  }

  const evaluated: HookEvaluation[] = [];
  const toDiscard: EvolutionPlan["toDiscard"] = [];
  const toPromoteOrScale: EvolutionPlan["toPromoteOrScale"] = [];
  const toMutate: EvolutionPlan["toMutate"] = [];
  const waiting: EvolutionPlan["waiting"] = [];

  for (const hook of hooks) {
    const ev = evaluateHookPerformance({
      hook,
      product,
      snapshots: byHook.get(hook.id) ?? [],
      minImpressions: settings.minImpressionsToJudge,
    });
    evaluated.push(ev);

    if (hook.status === "discarded") continue;

    if (ev.action === "DISCARD") {
      toDiscard.push({ hook, eval: ev });
    } else if (ev.action === "GRADUATE" || ev.action === "SCALE") {
      toPromoteOrScale.push({ hook, eval: ev });
      toMutate.push({ hook, eval: ev });
    } else if (
      ev.action === "FIX_VISUAL" ||
      ev.action === "FIX_ONRAMP" ||
      ev.action === "FIX_OFFER" ||
      ev.action === "FATIGUE_REFRESH"
    ) {
      toMutate.push({ hook, eval: ev });
    } else {
      waiting.push({ hook, eval: ev });
    }
  }

  return {
    productId: product.id,
    killSwitchActive: settings.killSwitchActive,
    evaluated,
    toDiscard,
    toPromoteOrScale,
    toMutate: toMutate.slice(0, settings.maxIterationsPerRun),
    waiting,
  };
}

export async function executeEvolutionCycle(params: {
  productId: string;
  dryRun?: boolean;
}): Promise<{
  plan: EvolutionPlan;
  run: EvolutionRun;
  createdHooks: UgcHook[];
  blockedByKillSwitch?: boolean;
}> {
  const dryRun = params.dryRun ?? true;
  const plan = buildEvolutionPlan(params.productId);
  if (!plan) {
    throw new Error("Product not found");
  }
  const product = getProduct(params.productId)!;
  const settings = getAppSettings();

  if (settings.killSwitchActive && !dryRun) {
    const run = recordEvolutionRun({
      productId: product.id,
      mode: "dry_run",
      engine: "local_heuristic",
      evaluatedCount: plan.evaluated.length,
      discardedHookIds: [],
      winnerHookIds: [],
      createdHookIds: [],
      summary: "Blocked by evolution kill switch. Disable kill switch in MCP & Claude settings to apply changes.",
      details: { blockedByKillSwitch: true },
    });
    return { plan, run, createdHooks: [], blockedByKillSwitch: true };
  }

  if (dryRun) {
    const summary = `Dry run: ${plan.toDiscard.length} to discard, ${plan.toPromoteOrScale.length} winner(s) to graduate/scale, ${plan.toMutate.length} mutation(s) queued, ${plan.waiting.length} waiting for data.`;
    const run = recordEvolutionRun({
      productId: product.id,
      mode: "dry_run",
      engine: "local_heuristic",
      evaluatedCount: plan.evaluated.length,
      discardedHookIds: plan.toDiscard.map((x) => x.hook.id),
      winnerHookIds: plan.toPromoteOrScale.map((x) => x.hook.id),
      createdHookIds: [],
      summary,
      details: {
        toDiscard: plan.toDiscard.map((x) => ({ id: x.hook.id, reason: x.eval.reason, stage: x.eval.failureStage })),
        toMutate: plan.toMutate.map((x) => ({ id: x.hook.id, axis: x.eval.recommendedMutationAxis, action: x.eval.action })),
      },
    });
    return { plan, run, createdHooks: [] };
  }

  // Apply discards (archiving losers + adding to retired blocklist)
  const discardedIds: string[] = [];
  for (const item of plan.toDiscard) {
    const retiredKey = `${item.hook.formatId}:${item.hook.openingMove}:${slugify(item.hook.angleCategory)}`;
    updateHookStatus(item.hook.id, {
      status: "discarded",
      discardReason: item.eval.reason,
      failureStage: item.eval.failureStage,
      retiredPatternKey: retiredKey,
    });
    discardedIds.push(item.hook.id);
  }

  // Promote winners & record learning entries
  const winnerIds: string[] = [];
  for (const item of plan.toPromoteOrScale) {
    updateHookStatus(item.hook.id, {
      status: item.eval.action === "SCALE" ? "scaled" : "winner",
    });
    winnerIds.push(item.hook.id);
    addLearning({
      productId: product.id,
      learning: `Winning ${item.hook.formatId} hook (${item.hook.openingMove}) for ${item.hook.segment}: "${item.hook.captionText}".`,
      evidence: `${item.eval.metrics.purchases} purchases, CPA $${item.eval.metrics.cpa?.toFixed(2) ?? "—"}, ROAS ${item.eval.metrics.roas?.toFixed(2) ?? "—"}×${item.eval.metrics.hasSimulated ? " [SIMULATED]" : ""}`,
      appliesTo: `${item.hook.platform} · ${item.hook.angleCategory}`,
      status: item.eval.metrics.hasSimulated ? "watch" : "active",
    });
  }

  // Generate Gen N+1 single-variable mutations of winners & salvageable hooks
  const inputs = listGroundedInputs(product.id);
  const learnings = listLearnings(product.id);
  const discardedHooks = listHooks(product.id, "discarded");
  const createdHooks: UgcHook[] = [];
  let engineUsed: "claude" | "gemini" | "local_heuristic" = "local_heuristic";

  for (const item of plan.toMutate) {
    const mutated = await mutateWinningHook({
      parent: item.hook,
      product,
      inputs,
      learnings,
      discardedHooks,
      axis: item.eval.recommendedMutationAxis,
      reason: item.eval.reason,
      modelId: settings.claudeModel,
    });
    engineUsed = mutated.engine;
    const saved = createHook({
      ...mutated.hook,
      status: "staged",
    });
    createdHooks.push(saved);
  }

  const summary = `Applied evolution (${engineUsed}): discarded ${discardedIds.length}, promoted ${winnerIds.length}, staged ${createdHooks.length} Gen N+1 mutation(s).`;
  const run = recordEvolutionRun({
    productId: product.id,
    mode: "applied",
    engine: engineUsed,
    evaluatedCount: plan.evaluated.length,
    discardedHookIds: discardedIds,
    winnerHookIds: winnerIds,
    createdHookIds: createdHooks.map((h) => h.id),
    summary,
    details: {
      discardedIds,
      winnerIds,
      createdHookIds: createdHooks.map((h) => h.id),
    },
  });

  return { plan, run, createdHooks };
}
