"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Beaker, Plus, Trophy } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { Badge, EmptyState, Panel } from "@/components/ui";
import { estimatedDurationDays, iceScore, sampleSizePerVariant } from "@/lib/marketing/stats";
import { formatCompact, formatPercent } from "@/lib/utils";
import type { Experiment, MutationAxis, UgcHook } from "@/lib/types";

interface EnrichedVariant {
  id: string;
  hookId: string;
  hookCaption: string;
  label: string;
  isControl: boolean;
  counts: { successes: number; total: number };
  sampleProgress: number;
  test: {
    controlRate: number;
    variantRate: number;
    relativeLift: number | null;
    pValue: number;
    ci95Low: number;
    ci95High: number;
    significant: boolean;
    verdict: string;
  } | null;
}

interface EnrichedExperiment extends Experiment {
  adjustedAlpha: number;
  variants: EnrichedVariant[];
}

export default function ExperimentsPage() {
  const { activeProduct, refresh: refreshWorkspace } = useWorkspace();
  const [experiments, setExperiments] = useState<EnrichedExperiment[]>([]);
  const [hooks, setHooks] = useState<UgcHook[]>([]);
  const [showBuilder, setShowBuilder] = useState(false);

  // Builder state
  const [name, setName] = useState("");
  const [hypothesis, setHypothesis] = useState(
    "Because early reviews mention skepticism on effectiveness, we believe leading with proof-first visuals will lift thumbstop rate by 20% for cold viewers."
  );
  const [axisTested, setAxisTested] = useState<MutationAxis>("opening_move");
  const [primaryMetric, setPrimaryMetric] = useState<Experiment["primaryMetric"]>("thumbstopRate");
  const [baselineRate, setBaselineRate] = useState("0.25");
  const [mdeRelative, setMdeRelative] = useState("0.20");
  const [dailyTraffic, setDailyTraffic] = useState("2000");
  const [exposureFraction, setExposureFraction] = useState("1");
  const [iceImpact, setIceImpact] = useState("8");
  const [iceConfidence, setIceConfidence] = useState("7");
  const [iceEase, setIceEase] = useState("8");
  const [selectedHookIds, setSelectedHookIds] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!activeProduct) return;
    const [eRes, hRes] = await Promise.all([
      fetch(`/api/experiments?productId=${activeProduct.id}`, { cache: "no-store" }),
      fetch(`/api/hooks?productId=${activeProduct.id}`, { cache: "no-store" }),
    ]);
    if (eRes.ok) {
      const eJson = await eRes.json();
      setExperiments(eJson.experiments ?? []);
    }
    if (hRes.ok) {
      const hJson = await hRes.json();
      const nonDiscarded = (hJson.hooks ?? []).filter((h: UgcHook) => h.status !== "discarded");
      setHooks(nonDiscarded);
    }
  }, [activeProduct]);

  useEffect(() => {
    if (!activeProduct) return;
    let cancelled = false;
    Promise.all([
      fetch(`/api/experiments?productId=${activeProduct.id}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch(`/api/hooks?productId=${activeProduct.id}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([eJson, hJson]) => {
        if (cancelled) return;
        if (eJson) setExperiments(eJson.experiments ?? []);
        if (hJson) {
          setHooks((hJson.hooks ?? []).filter((h: UgcHook) => h.status !== "discarded"));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeProduct]);

  const numArms = Math.max(2, selectedHookIds.length || 2);
  const reqSample = sampleSizePerVariant({
    baselineRate: Number(baselineRate) || 0.2,
    mdeRelative: Number(mdeRelative) || 0.2,
    numVariants: numArms,
  });
  const estDays = estimatedDurationDays({
    samplePerVariant: reqSample,
    numVariants: numArms,
    dailyTraffic: Number(dailyTraffic) || 1000,
    exposureFraction: Number(exposureFraction) || 1,
  });
  const ice = iceScore(Number(iceImpact), Number(iceConfidence), Number(iceEase));

  const toggleHook = (id: string) => {
    setSelectedHookIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 4 ? [...prev, id] : prev
    );
  };

  const handleCreate = async () => {
    if (!activeProduct || selectedHookIds.length < 2 || !name.trim()) {
      setNotice("Enter an experiment name and select at least 2 hooks (Control + Variant).");
      return;
    }
    const res = await fetch("/api/experiments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productId: activeProduct.id,
        name: name.trim(),
        hypothesis: hypothesis.trim(),
        axisTested,
        primaryMetric,
        baselineRate: Number(baselineRate),
        mdeRelative: Number(mdeRelative),
        dailyTraffic: Number(dailyTraffic),
        exposureFraction: Number(exposureFraction),
        iceImpact: Number(iceImpact),
        iceConfidence: Number(iceConfidence),
        iceEase: Number(iceEase),
        hookIds: selectedHookIds,
      }),
    });
    if (res.ok) {
      setShowBuilder(false);
      setName("");
      setSelectedHookIds([]);
      setNotice("Experiment launched with Bonferroni-adjusted sample commitment.");
      await load();
      await refreshWorkspace();
    }
  };

  const handleConclude = async (
    expId: string,
    winningVariantId: string | null,
    summary: string,
    promoteToPlaybook: boolean
  ) => {
    await fetch(`/api/experiments/${expId}/conclude`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ winningVariantId, conclusionSummary: summary, promoteToPlaybook }),
    });
    setNotice(promoteToPlaybook ? "Winner promoted to product Learnings playbook." : "Experiment concluded.");
    await load();
    await refreshWorkspace();
  };

  if (!activeProduct) {
    return (
      <EmptyState
        icon={<Beaker className="h-5 w-5" />}
        title="Add a product profile first"
        description="Experiments track per-product hypotheses, sample-size targets, and statistical significance."
        action={
          <Link href="/onboarding" className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950">
            Launch Wizard
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="font-mono text-[11px] uppercase tracking-wider text-[#71717a]">
            {activeProduct.name} · α = 0.05 · 80% Power
          </span>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Experiments & A/B Lab</h1>
          <p className="mt-0.5 text-sm text-[#a1a1aa]">
            Pre-commit to sample size before calling winners. ICE-scored hypotheses with
            Bonferroni correction and 95% confidence intervals.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowBuilder((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
        >
          <Plus className="h-3.5 w-3.5" />
          New Experiment
        </button>
      </div>

      {notice ? (
        <div className="rounded-lg border border-sky-500/25 bg-sky-500/10 px-3.5 py-2 text-xs text-sky-200">
          {notice}
        </div>
      ) : null}

      {/* Sample Size & Duration Calculator + Builder */}
      {showBuilder ? (
        <Panel className="space-y-4 p-5">
          <h2 className="text-sm font-semibold">Launch Structured A/B/n Test</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs">
              <span className="text-[#a1a1aa]">Experiment Name *</span>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Proof-first vs POV opening" className={INPUT_CLS} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-xs">
                <span className="text-[#a1a1aa]">Single Axis Tested</span>
                <select value={axisTested} onChange={(e) => setAxisTested(e.target.value as MutationAxis)} className={INPUT_CLS}>
                  <option value="opening_move">Opening Move</option>
                  <option value="visual_action">Visual Action</option>
                  <option value="on_ramp">On-Ramp (3–15s)</option>
                  <option value="caption_text">Caption Overlay</option>
                  <option value="format">Creator Format</option>
                  <option value="cta">CTA</option>
                  <option value="angle">Angle</option>
                </select>
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-[#a1a1aa]">Primary Metric</span>
                <select value={primaryMetric} onChange={(e) => setPrimaryMetric(e.target.value as Experiment["primaryMetric"])} className={INPUT_CLS}>
                  <option value="thumbstopRate">Thumbstop (3s/Impr)</option>
                  <option value="holdRate">Hold (15s/3s)</option>
                  <option value="ctr">CTR (Clicks/Impr)</option>
                  <option value="lpCvr">LP CVR (Sales/LP)</option>
                  <option value="clickCvr">Click CVR (Sales/Click)</option>
                </select>
              </label>
            </div>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="text-[#a1a1aa]">Hypothesis (Because X, we believe Y will cause Z...)</span>
            <textarea rows={2} value={hypothesis} onChange={(e) => setHypothesis(e.target.value)} className={INPUT_CLS} />
          </label>

          <div className="grid gap-3 sm:grid-cols-4">
            <label className="space-y-1 text-xs">
              <span className="text-[#a1a1aa]">Baseline Rate (0–1)</span>
              <input type="number" step="0.01" value={baselineRate} onChange={(e) => setBaselineRate(e.target.value)} className={INPUT_CLS} />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[#a1a1aa]">MDE Relative (0.20 = 20%)</span>
              <input type="number" step="0.05" value={mdeRelative} onChange={(e) => setMdeRelative(e.target.value)} className={INPUT_CLS} />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[#a1a1aa]">Daily Traffic / Impr</span>
              <input type="number" value={dailyTraffic} onChange={(e) => setDailyTraffic(e.target.value)} className={INPUT_CLS} />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[#a1a1aa]">Exposure Fraction</span>
              <input type="number" step="0.1" value={exposureFraction} onChange={(e) => setExposureFraction(e.target.value)} className={INPUT_CLS} />
            </label>
          </div>

          <div className="grid gap-3 rounded-lg border border-[#24242f] bg-[#0c0c10] p-3 text-xs sm:grid-cols-4">
            <div>
              <div className="text-[#71717a]">Sample / Variant</div>
              <div className="font-mono text-base font-semibold text-sky-300 tabular-nums">
                {reqSample.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-[#71717a]">Est. Duration (min 7d)</div>
              <div className={`font-mono text-base font-semibold tabular-nums ${estDays > 30 ? "text-amber-300" : "text-emerald-300"}`}>
                {estDays} days
              </div>
            </div>
            <div>
              <div className="text-[#71717a]">ICE Score</div>
              <div className="font-mono text-base font-semibold text-[#f4f4f5] tabular-nums">{ice} / 10</div>
            </div>
            <div className="flex items-center gap-1">
              <input type="number" min={1} max={10} value={iceImpact} onChange={(e) => setIceImpact(e.target.value)} className="w-12 rounded border border-[#2a2a35] bg-[#141419] px-1.5 py-1 text-center font-mono text-xs" title="Impact" />
              <input type="number" min={1} max={10} value={iceConfidence} onChange={(e) => setIceConfidence(e.target.value)} className="w-12 rounded border border-[#2a2a35] bg-[#141419] px-1.5 py-1 text-center font-mono text-xs" title="Confidence" />
              <input type="number" min={1} max={10} value={iceEase} onChange={(e) => setIceEase(e.target.value)} className="w-12 rounded border border-[#2a2a35] bg-[#141419] px-1.5 py-1 text-center font-mono text-xs" title="Ease" />
              <span className="ml-1 text-[10px] text-[#71717a]">I/C/E</span>
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-xs text-[#a1a1aa]">
              Select 2–4 hooks (first selected = Control A)
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {hooks.map((h) => {
                const pos = selectedHookIds.indexOf(h.id);
                const active = pos >= 0;
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => toggleHook(h.id)}
                    className={`rounded-lg border px-3 py-2 text-left text-xs transition ${
                      active
                        ? "border-emerald-500/45 bg-emerald-500/10 text-emerald-100"
                        : "border-[#252530] bg-[#0c0c10] text-[#a1a1aa] hover:border-[#373746]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium">{h.captionText}</span>
                      <Badge tone={active ? "emerald" : "neutral"}>
                        {pos === 0 ? "Control" : pos > 0 ? `Var ${String.fromCharCode(65 + pos)}` : `G${h.generation}`}
                      </Badge>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleCreate()}
            className="rounded-lg bg-emerald-500 px-5 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
          >
            Create Experiment
          </button>
        </Panel>
      ) : null}

      {/* Experiment list */}
      {experiments.length === 0 ? (
        <EmptyState
          icon={<Beaker className="h-5 w-5" />}
          title="No experiments running yet"
          description="Select 2–4 hooks from UGC Studio to run a pre-committed A/B test with Bonferroni significance and automatic playbook promotion."
        />
      ) : (
        <div className="space-y-4">
          {experiments.map((exp) => {
            const anyBelowTarget = exp.variants.some((v) => v.counts.total < exp.requiredSamplePerVariant);
            return (
              <Panel key={exp.id} className="space-y-4 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={exp.status === "promoted" ? "emerald" : exp.status === "running" ? "sky" : "neutral"}>
                        {exp.status}
                      </Badge>
                      <Badge tone="neutral">ICE {exp.iceScore}</Badge>
                      <Badge tone="neutral">
                        {exp.primaryMetric} · {exp.axisTested}
                      </Badge>
                      <span className="font-mono text-[10px] text-[#71717a]">
                        α={exp.adjustedAlpha.toFixed(3)} · Req {exp.requiredSamplePerVariant.toLocaleString()}/arm · Est {exp.estimatedDays}d
                      </span>
                    </div>
                    <h3 className="mt-2 text-base font-semibold text-[#f4f4f5]">{exp.name}</h3>
                    <p className="mt-0.5 text-xs text-[#a1a1aa]">{exp.hypothesis}</p>
                  </div>

                  {anyBelowTarget && exp.status === "running" ? (
                    <div className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-200">
                      <AlertTriangle className="h-3 w-3" />
                      Preliminary — avoid peeking
                    </div>
                  ) : null}
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  {exp.variants.map((v) => {
                    const rate = v.counts.total > 0 ? v.counts.successes / v.counts.total : 0;
                    const verdict = v.test?.verdict;
                    return (
                      <div
                        key={v.id}
                        className="rounded-xl border border-[#23232a] bg-[#0c0c10] p-4 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#f4f4f5]">
                            {v.label}: {v.hookCaption}
                          </span>
                          {v.isControl ? (
                            <Badge tone="neutral">control</Badge>
                          ) : (
                            <Badge
                              tone={
                                verdict === "significant_winner"
                                  ? "emerald"
                                  : verdict === "significant_loser"
                                    ? "rose"
                                    : "amber"
                              }
                            >
                              {(verdict ?? "pending").replace("_", " ")}
                            </Badge>
                          )}
                        </div>

                        <div className="mt-2 flex items-baseline gap-3 font-mono tabular-nums">
                          <span className="text-xl font-semibold text-[#f4f4f5]">
                            {formatPercent(rate, 2)}
                          </span>
                          <span className="text-[11px] text-[#71717a]">
                            {formatCompact(v.counts.successes)} / {formatCompact(v.counts.total)}
                          </span>
                          {v.test?.relativeLift != null ? (
                            <span
                              className={
                                v.test.relativeLift >= 0 ? "text-emerald-300" : "text-rose-300"
                              }
                            >
                              {v.test.relativeLift >= 0 ? "+" : ""}
                              {(v.test.relativeLift * 100).toFixed(1)}%
                            </span>
                          ) : null}
                        </div>

                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#1e1e26]">
                          <div
                            className="h-full bg-sky-400"
                            style={{ width: `${Math.round(v.sampleProgress * 100)}%` }}
                          />
                        </div>

                        {v.test ? (
                          <div className="mt-2 font-mono text-[10px] text-[#a1a1aa]">
                            p={v.test.pValue.toFixed(4)} · 95% CI [{(v.test.ci95Low * 100).toFixed(2)}%, {(v.test.ci95High * 100).toFixed(2)}%]
                          </div>
                        ) : null}

                        {exp.status === "running" && !v.isControl && verdict === "significant_winner" ? (
                          <button
                            type="button"
                            onClick={() =>
                              void handleConclude(
                                exp.id,
                                v.id,
                                `${v.label} ("${v.hookCaption}") beat control by ${((v.test?.relativeLift ?? 0) * 100).toFixed(1)}% on ${exp.primaryMetric} (p=${v.test?.pValue.toFixed(4)}).`,
                                true
                              )
                            }
                            className="mt-3 inline-flex items-center gap-1 rounded-md bg-emerald-500 px-3 py-1.5 text-[11px] font-semibold text-zinc-950"
                          >
                            <Trophy className="h-3 w-3" />
                            Promote Winner to Playbook
                          </button>
                        ) : null}
                      </div>
                    );
                  })}
                </div>

                {exp.conclusionSummary ? (
                  <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/8 px-3 py-2 text-xs text-emerald-200">
                    {exp.conclusionSummary}
                  </div>
                ) : null}
              </Panel>
            );
          })}
        </div>
      )}
    </div>
  );
}

const INPUT_CLS =
  "w-full rounded-lg border border-[#282832] bg-[#0b0b0f] px-3 py-2 text-xs text-[#f4f4f5] outline-none focus:border-emerald-500/60";
