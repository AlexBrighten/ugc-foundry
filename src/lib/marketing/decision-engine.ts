import type {
  HookEvaluation,
  MetricSnapshot,
  ProductProfile,
  UgcHook,
} from "@/lib/types";
import { aggregateFunnelMetrics } from "@/lib/marketing/stats";

/**
 * Implements the quantified kill/keep/graduate/scale decision tree from
 * marketingskills/skills/ads/references/meta-decision-system.md paired with
 * the component-level diagnostic funnel from hook-system.md.
 */
export const FUNNEL_BENCHMARKS = {
  thumbstopGood: 0.30, // >= 30% 3-second view rate
  thumbstopWeak: 0.20, // < 20% 3-second view rate
  holdGood: 0.25, // >= 25% of 3s viewers reach 15s
  holdWeak: 0.15, // < 15% hold rate
  ctrGood: 0.015, // >= 1.5% CTR
  ctrWeak: 0.008, // < 0.8% CTR
  lpCvrGood: 0.03, // >= 3.0% B2C LP conversion rate
  lpCvrWeak: 0.015, // < 1.5% LP CVR
  freqWarning: 3.0,
  freqCritical: 4.0,
} as const;

export function evaluateHookPerformance(params: {
  hook: UgcHook;
  product: ProductProfile;
  snapshots: MetricSnapshot[];
  minImpressions?: number;
}): HookEvaluation {
  const { hook, product, snapshots } = params;
  const minImpressions = params.minImpressions ?? 1000;
  const metrics = aggregateFunnelMetrics(snapshots);
  const tcpa = Math.max(1, product.targetCpa || product.aov * 0.35 || 30);
  const hardFloorCpa = Math.max(tcpa * 1.25, product.hardFloorCpa || tcpa * 1.5);
  const spendGate = 3 * tcpa;

  const winningSignals: string[] = [];
  const weakSignals: string[] = [];

  if (metrics.thumbstopRate !== null) {
    if (metrics.thumbstopRate >= FUNNEL_BENCHMARKS.thumbstopGood) {
      winningSignals.push(`Strong thumbstop (${(metrics.thumbstopRate * 100).toFixed(1)}%)`);
    } else if (metrics.thumbstopRate < FUNNEL_BENCHMARKS.thumbstopWeak) {
      weakSignals.push(`Weak thumbstop (${(metrics.thumbstopRate * 100).toFixed(1)}%)`);
    }
  }
  if (metrics.holdRate !== null) {
    if (metrics.holdRate >= FUNNEL_BENCHMARKS.holdGood) {
      winningSignals.push(`Strong 3s→15s hold (${(metrics.holdRate * 100).toFixed(1)}%)`);
    } else if (metrics.holdRate < FUNNEL_BENCHMARKS.holdWeak) {
      weakSignals.push(`Weak 3s→15s hold (${(metrics.holdRate * 100).toFixed(1)}%)`);
    }
  }
  if (metrics.ctr !== null) {
    if (metrics.ctr >= FUNNEL_BENCHMARKS.ctrGood) {
      winningSignals.push(`Strong CTR (${(metrics.ctr * 100).toFixed(2)}%)`);
    } else if (metrics.ctr < FUNNEL_BENCHMARKS.ctrWeak) {
      weakSignals.push(`Weak CTR (${(metrics.ctr * 100).toFixed(2)}%)`);
    }
  }
  if (metrics.lpCvr !== null) {
    if (metrics.lpCvr >= FUNNEL_BENCHMARKS.lpCvrGood) {
      winningSignals.push(`Strong LP CVR (${(metrics.lpCvr * 100).toFixed(2)}%)`);
    } else if (metrics.lpCvr < FUNNEL_BENCHMARKS.lpCvrWeak) {
      weakSignals.push(`Weak LP CVR (${(metrics.lpCvr * 100).toFixed(2)}%)`);
    }
  }
  if (metrics.roas !== null) {
    if (metrics.roas >= product.targetRoas) {
      winningSignals.push(`ROAS ${metrics.roas.toFixed(2)}× hits target (${product.targetRoas.toFixed(2)}×)`);
    } else if (metrics.roas < product.hardFloorRoas) {
      weakSignals.push(`ROAS ${metrics.roas.toFixed(2)}× below floor (${product.hardFloorRoas.toFixed(2)}×)`);
    }
  }

  // Normalized 0–100 composite score for leaderboard ranking
  const tsScore = Math.min(1, (metrics.thumbstopRate ?? 0) / 0.38) * 25;
  const holdScore = Math.min(1, (metrics.holdRate ?? 0) / 0.32) * 20;
  const ctrScore = Math.min(1, (metrics.ctr ?? 0) / 0.022) * 20;
  const cvrScore = Math.min(1, (metrics.lpCvr ?? 0) / 0.045) * 15;
  const roasScore = Math.min(1, (metrics.roas ?? 0) / Math.max(1, product.targetRoas * 1.2)) * 20;
  const compositeScore = Number((tsScore + holdScore + ctrScore + cvrScore + roasScore).toFixed(1));

  // Gate 0: Already discarded
  if (hook.status === "discarded") {
    return {
      hookId: hook.id,
      action: "WAIT",
      severity: "neutral",
      headline: "Discarded / retired",
      reason: hook.discardReason ?? "Previously archived by evolution engine.",
      failureStage: hook.failureStage,
      recommendedMutationAxis: "none",
      dataGateMet: true,
      compositeScore,
      metrics,
      winningSignals,
      weakSignals,
    };
  }

  // Gate 1: Minimum data check (never retire creative early)
  const hasMinImpressions = metrics.impressions >= minImpressions;
  const hasSpendGate = metrics.spend >= spendGate;
  const dataGateMet = hasMinImpressions || hasSpendGate;

  if (!dataGateMet) {
    return {
      hookId: hook.id,
      action: "WAIT",
      severity: "neutral",
      headline: "Pending data gate",
      reason: `Needs ≥${minImpressions.toLocaleString()} impressions or ≥$${spendGate.toFixed(0)} spend (3× target CPA). Currently ${metrics.impressions.toLocaleString()} impr / $${metrics.spend.toFixed(0)}.`,
      failureStage: null,
      recommendedMutationAxis: "none",
      dataGateMet: false,
      compositeScore,
      metrics,
      winningSignals,
      weakSignals,
    };
  }

  // Gate 2: Critical fatigue check (frequency > 4.0)
  if (metrics.frequency >= FUNNEL_BENCHMARKS.freqCritical && metrics.purchases > 0) {
    return {
      hookId: hook.id,
      action: "FATIGUE_REFRESH",
      severity: "warning",
      headline: "Critical frequency fatigue",
      reason: `Frequency reached ${metrics.frequency.toFixed(2)} (critical >${FUNNEL_BENCHMARKS.freqCritical}). Keep the winning angle, ship visually distinct variations.`,
      failureStage: "fatigue",
      recommendedMutationAxis: "visual_action",
      dataGateMet: true,
      compositeScore,
      metrics,
      winningSignals,
      weakSignals,
    };
  }

  // Gate 3: Zero conversions at >= 3× TCPL -> Kill and abandon concept
  if (metrics.spend >= spendGate && metrics.purchases === 0) {
    const thumbstopWeak = (metrics.thumbstopRate ?? 0) < FUNNEL_BENCHMARKS.thumbstopWeak;
    const holdWeak = (metrics.holdRate ?? 0) < FUNNEL_BENCHMARKS.holdWeak;
    const stage = thumbstopWeak ? "stop_visual" : holdWeak ? "stay_onramp" : "click_offer";
    return {
      hookId: hook.id,
      action: "DISCARD",
      severity: "critical",
      headline: "Zero-purchase kill (≥3× CPA)",
      reason: `Spent $${metrics.spend.toFixed(0)} (≥3× target CPA $${tcpa.toFixed(0)}) with 0 purchases. Abandon this angle instead of iterating.`,
      failureStage: stage,
      recommendedMutationAxis: "angle",
      dataGateMet: true,
      compositeScore,
      metrics,
      winningSignals,
      weakSignals,
    };
  }

  // Gate 4: Profitable winner checks (SCALE vs GRADUATE)
  const cpaOk = metrics.cpa !== null && metrics.cpa <= tcpa;
  const roasOk = metrics.roas !== null && metrics.roas >= product.targetRoas;

  if (metrics.purchases >= 5 && cpaOk && roasOk) {
    if (metrics.frequency >= FUNNEL_BENCHMARKS.freqWarning) {
      return {
        hookId: hook.id,
        action: "FATIGUE_REFRESH",
        severity: "warning",
        headline: "Winner nearing fatigue",
        reason: `Profitable at $${metrics.cpa?.toFixed(2)} CPA / ${metrics.roas?.toFixed(2)}× ROAS, but frequency is ${metrics.frequency.toFixed(2)}. Stage 2 visual/hook iterations now.`,
        failureStage: "fatigue",
        recommendedMutationAxis: "visual_action",
        dataGateMet: true,
        compositeScore,
        metrics,
        winningSignals,
        weakSignals,
      };
    }

    return {
      hookId: hook.id,
      action: hook.status === "winner" || hook.status === "scaled" ? "SCALE" : "GRADUATE",
      severity: "positive",
      headline: hook.status === "winner" || hook.status === "scaled" ? "Scale + mutate winner" : "Graduate to scaling",
      reason: `${metrics.purchases} purchases at $${metrics.cpa?.toFixed(2)} CPA (target ≤$${tcpa.toFixed(2)}) and ${metrics.roas?.toFixed(2)}× ROAS. Scale budget +20% max per 5 days and spawn Gen ${hook.generation + 1} mutations.`,
      failureStage: null,
      recommendedMutationAxis: "opening_move",
      dataGateMet: true,
      compositeScore,
      metrics,
      winningSignals,
      weakSignals,
    };
  }

  // Gate 5: Cost kill (>1.5× target CPA or below hard floor ROAS with sufficient spend)
  if (
    metrics.spend >= spendGate &&
    ((metrics.cpa !== null && metrics.cpa > Math.max(tcpa * 1.5, hardFloorCpa)) ||
      (metrics.roas !== null && metrics.roas < product.hardFloorRoas))
  ) {
    // Check if there is a salvageable single-metric signal before blind discard
    const strongThumbstop = (metrics.thumbstopRate ?? 0) >= FUNNEL_BENCHMARKS.thumbstopGood;
    const weakHold = (metrics.holdRate ?? 0) < FUNNEL_BENCHMARKS.holdWeak;
    const strongCtr = (metrics.ctr ?? 0) >= FUNNEL_BENCHMARKS.ctrGood;
    const weakCvr = (metrics.lpCvr ?? 0) < FUNNEL_BENCHMARKS.lpCvrWeak;

    if (strongThumbstop && weakHold) {
      return {
        hookId: hook.id,
        action: "FIX_ONRAMP",
        severity: "warning",
        headline: "High stop, broken on-ramp",
        reason: `Thumbstop is strong (${((metrics.thumbstopRate ?? 0) * 100).toFixed(1)}%), but hold dropped to ${((metrics.holdRate ?? 0) * 100).toFixed(1)}%. Keep the opening hook and rewrite seconds 3–15.`,
        failureStage: "stay_onramp",
        recommendedMutationAxis: "on_ramp",
        dataGateMet: true,
        compositeScore,
        metrics,
        winningSignals,
        weakSignals,
      };
    }

    if (strongCtr && weakCvr) {
      return {
        hookId: hook.id,
        action: "FIX_LP",
        severity: "warning",
        headline: "Click winner, LP mismatch",
        reason: `CTR is strong (${((metrics.ctr ?? 0) * 100).toFixed(2)}%), but LP CVR is only ${((metrics.lpCvr ?? 0) * 100).toFixed(2)}%. Align landing page headline/offer with the ad promise before killing the hook.`,
        failureStage: "convert_lp",
        recommendedMutationAxis: "cta",
        dataGateMet: true,
        compositeScore,
        metrics,
        winningSignals,
        weakSignals,
      };
    }

    const failureStage =
      (metrics.thumbstopRate ?? 0) < FUNNEL_BENCHMARKS.thumbstopWeak
        ? "stop_visual"
        : (metrics.holdRate ?? 0) < FUNNEL_BENCHMARKS.holdWeak
          ? "stay_onramp"
          : (metrics.ctr ?? 0) < FUNNEL_BENCHMARKS.ctrWeak
            ? "click_offer"
            : "cost_efficiency";

    return {
      hookId: hook.id,
      action: "DISCARD",
      severity: "critical",
      headline: "Cost kill (>1.5× target CPA)",
      reason: `CPA $${metrics.cpa?.toFixed(2) ?? "—"} / ROAS ${metrics.roas?.toFixed(2) ?? "—"}× missed hard floor ($${hardFloorCpa.toFixed(2)} / ${product.hardFloorRoas.toFixed(2)}×) after $${metrics.spend.toFixed(0)} spend.`,
      failureStage,
      recommendedMutationAxis: failureStage === "stop_visual" ? "visual_action" : "angle",
      dataGateMet: true,
      compositeScore,
      metrics,
      winningSignals,
      weakSignals,
    };
  }

  // Gate 6: Diagnostic single-metric repairs while still in normal variance
  if ((metrics.thumbstopRate ?? 1) < FUNNEL_BENCHMARKS.thumbstopWeak) {
    return {
      hookId: hook.id,
      action: "FIX_VISUAL",
      severity: "warning",
      headline: "Weak scroll-stop",
      reason: `Thumbstop is ${((metrics.thumbstopRate ?? 0) * 100).toFixed(1)}% (<20%). Keep the body, mutate the visual opening & caption text only.`,
      failureStage: "stop_visual",
      recommendedMutationAxis: "visual_action",
      dataGateMet: true,
      compositeScore,
      metrics,
      winningSignals,
      weakSignals,
    };
  }

  if ((metrics.holdRate ?? 1) < FUNNEL_BENCHMARKS.holdWeak) {
    return {
      hookId: hook.id,
      action: "FIX_ONRAMP",
      severity: "warning",
      headline: "Weak 3s→15s hold",
      reason: `Hold rate is ${((metrics.holdRate ?? 0) * 100).toFixed(1)}% (<15%). Rewrite the on-ramp (seconds 3–15) so it continues the hook's exact premise.`,
      failureStage: "stay_onramp",
      recommendedMutationAxis: "on_ramp",
      dataGateMet: true,
      compositeScore,
      metrics,
      winningSignals,
      weakSignals,
    };
  }

  if ((metrics.ctr ?? 1) < FUNNEL_BENCHMARKS.ctrWeak) {
    return {
      hookId: hook.id,
      action: "FIX_OFFER",
      severity: "warning",
      headline: "Low click intent",
      reason: `Viewers watch but CTR is ${((metrics.ctr ?? 0) * 100).toFixed(2)}% (<0.8%). Sharpen offer proof and CTA mid-ad.`,
      failureStage: "click_offer",
      recommendedMutationAxis: "cta",
      dataGateMet: true,
      compositeScore,
      metrics,
      winningSignals,
      weakSignals,
    };
  }

  return {
    hookId: hook.id,
    action: "MONITOR",
    severity: "neutral",
    headline: "Monitor in learning window",
    reason: `Performance sits between target and kill floor (${metrics.purchases} purchases, $${metrics.cpa?.toFixed(2) ?? "—"} CPA). Collect more closed-window conversions before deciding.`,
    failureStage: null,
    recommendedMutationAxis: "none",
    dataGateMet: true,
    compositeScore,
    metrics,
    winningSignals,
    weakSignals,
  };
}
