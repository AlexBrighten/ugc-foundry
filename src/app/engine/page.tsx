"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Ban,
  Clock,
  GitBranch,
  Loader2,
  Play,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Trophy,
} from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { Badge, EmptyState, KpiCard, Panel } from "@/components/ui";
import { formatCurrency, formatPercent } from "@/lib/utils";
import type { EvolutionRun, HookEvaluation, UgcHook } from "@/lib/types";

interface EvolutionApiData {
  plan: {
    killSwitchActive: boolean;
    evaluated: HookEvaluation[];
    toDiscard: { hook: UgcHook; eval: HookEvaluation }[];
    toPromoteOrScale: { hook: UgcHook; eval: HookEvaluation }[];
    toMutate: { hook: UgcHook; eval: HookEvaluation }[];
    waiting: { hook: UgcHook; eval: HookEvaluation }[];
  };
  runs: EvolutionRun[];
  discarded: UgcHook[];
  lineage: { hook: UgcHook; parentCaption: string | null }[];
}

export default function EnginePage() {
  const { activeProduct, refresh: refreshWorkspace } = useWorkspace();
  const [data, setData] = useState<EvolutionApiData | null>(null);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!activeProduct) return;
    const res = await fetch(`/api/evolution?productId=${activeProduct.id}`, {
      cache: "no-store",
    });
    if (!res.ok) return;
    setData(await res.json());
  }, [activeProduct]);

  useEffect(() => {
    if (!activeProduct) return;
    let cancelled = false;
    fetch(`/api/evolution?productId=${activeProduct.id}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json) setData(json);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeProduct]);

  const runCycle = async (dryRun: boolean) => {
    if (!activeProduct) return;
    if (
      !dryRun &&
      !window.confirm(
        "Apply evolution cycle? This will discard losing hooks into the retired blocklist, promote winners, and stage Gen N+1 mutations."
      )
    ) {
      return;
    }
    setRunning(true);
    setNotice(null);
    try {
      const res = await fetch("/api/evolution", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: activeProduct.id, dryRun }),
      });
      const json = await res.json();
      if (json.blockedByKillSwitch) {
        setNotice("Evolution blocked because the kill switch is active in MCP & Claude settings.");
      } else {
        setNotice(json.run?.summary ?? "Evolution run completed.");
      }
      await load();
      await refreshWorkspace();
    } finally {
      setRunning(false);
    }
  };

  if (!activeProduct) {
    return (
      <EmptyState
        icon={<RefreshCw className="h-5 w-5" />}
        title="Add a product profile first"
        description="The Discard & Improve engine runs separately per B2C product using that product's CPA floor and retired-angle blocklist."
        action={
          <Link href="/onboarding" className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950">
            Launch Wizard
          </Link>
        }
      />
    );
  }

  const plan = data?.plan;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="font-mono text-[11px] uppercase tracking-wider text-[#71717a]">
            {activeProduct.name} · Discard Losers → Mutate Winners
          </span>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Hook Evolution Engine</h1>
          <p className="mt-0.5 text-sm text-[#a1a1aa]">
            Applies the TCPL/CPA decision tree to archive failing hooks, lock winning DNA, and
            generate single-variable Gen N+1 improvements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={running}
            onClick={() => void runCycle(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2d2d39] bg-[#16161d] px-3.5 py-2 text-xs font-medium text-[#e4e4e7] hover:border-sky-500/40"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Dry-Run Preview
          </button>
          <button
            type="button"
            disabled={running || plan?.killSwitchActive}
            onClick={() => void runCycle(false)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            Apply Evolution Cycle
          </button>
        </div>
      </div>

      {plan?.killSwitchActive ? (
        <div className="flex items-center gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          <ShieldAlert className="h-4 w-4" />
          Evolution kill switch is ON. Toggle it off in{" "}
          <Link href="/mcp" className="underline">
            MCP & Claude settings
          </Link>{" "}
          to apply changes.
        </div>
      ) : null}

      {notice ? (
        <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
          {notice}
        </div>
      ) : null}

      {/* Summary Buckets */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="To Discard (Kill Gate)"
          value={String(plan?.toDiscard.length ?? 0)}
          sub="Added to retired blocklist"
          tone={plan?.toDiscard.length ? "rose" : "neutral"}
        />
        <KpiCard
          label="Winners to Graduate"
          value={String(plan?.toPromoteOrScale.length ?? 0)}
          sub="Logged to Playbook Learnings"
          tone={plan?.toPromoteOrScale.length ? "emerald" : "neutral"}
        />
        <KpiCard
          label="Queued Gen N+1 Mutations"
          value={String(plan?.toMutate.length ?? 0)}
          sub="Single-variable edits"
          tone={plan?.toMutate.length ? "sky" : "neutral"}
        />
        <KpiCard
          label="Waiting for Data Gate"
          value={String(plan?.waiting.length ?? 0)}
          sub="Protected from early kills"
          tone="neutral"
        />
      </div>

      {/* Live Preview Columns */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel className="space-y-3 p-5">
          <div className="flex items-center gap-2 text-sm font-medium text-rose-300">
            <Trash2 className="h-4 w-4" />
            Queued Discards ({plan?.toDiscard.length ?? 0})
          </div>
          {!plan?.toDiscard.length ? (
            <p className="text-xs text-[#71717a]">No hooks currently cross a discard kill gate.</p>
          ) : (
            plan.toDiscard.map(({ hook, eval: ev }) => (
              <div key={hook.id} className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-3 text-xs">
                <div className="font-medium text-[#f4f4f5]">{hook.captionText}</div>
                <div className="mt-1 flex items-center gap-1.5">
                  <Badge tone="rose">{ev.failureStage ?? "cost"}</Badge>
                  <span className="font-mono text-[10px] text-[#a1a1aa]">
                    Spend {formatCurrency(ev.metrics.spend, 0)} · {ev.metrics.purchases} sales
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-[#a1a1aa]">{ev.reason}</p>
              </div>
            ))
          )}
        </Panel>

        <Panel className="space-y-3 p-5">
          <div className="flex items-center gap-2 text-sm font-medium text-emerald-300">
            <Trophy className="h-4 w-4" />
            Winners ({plan?.toPromoteOrScale.length ?? 0})
          </div>
          {!plan?.toPromoteOrScale.length ? (
            <p className="text-xs text-[#71717a]">No hooks currently meet all graduation criteria.</p>
          ) : (
            plan.toPromoteOrScale.map(({ hook, eval: ev }) => (
              <div key={hook.id} className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 text-xs">
                <div className="font-medium text-[#f4f4f5]">{hook.captionText}</div>
                <div className="mt-1 font-mono text-[10px] text-emerald-200">
                  CPA {formatCurrency(ev.metrics.cpa)} · ROAS {ev.metrics.roas?.toFixed(2)}× · Stop {formatPercent(ev.metrics.thumbstopRate, 1)}
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-[#a1a1aa]">{ev.reason}</p>
              </div>
            ))
          )}
        </Panel>

        <Panel className="space-y-3 p-5">
          <div className="flex items-center gap-2 text-sm font-medium text-sky-300">
            <GitBranch className="h-4 w-4" />
            Next-Gen Mutations ({plan?.toMutate.length ?? 0})
          </div>
          {!plan?.toMutate.length ? (
            <p className="text-xs text-[#71717a]">No winners or salvageable funnel leaks queued yet.</p>
          ) : (
            plan.toMutate.map(({ hook, eval: ev }) => (
              <div key={hook.id} className="rounded-lg border border-sky-500/20 bg-sky-500/5 p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium text-[#f4f4f5]">{hook.captionText}</span>
                  <Badge tone="sky">→ G{hook.generation + 1}</Badge>
                </div>
                <div className="mt-1 font-mono text-[10px] text-sky-200">
                  Mutate: {ev.recommendedMutationAxis} ({ev.action})
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-[#a1a1aa]">{ev.headline}</p>
              </div>
            ))
          )}
        </Panel>
      </div>

      {/* Lineage & Discard Archive */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel className="p-5">
          <h2 className="flex items-center gap-2 text-sm font-medium">
            <Ban className="h-4 w-4 text-rose-400" />
            Retired / Discarded Blocklist ({data?.discarded.length ?? 0})
          </h2>
          <p className="mt-1 text-[11px] text-[#71717a]">
            Claude reads this blocklist on every generation so failed format/opening combinations are
            never repeated.
          </p>
          <div className="mt-3 space-y-2">
            {!data?.discarded.length ? (
              <p className="text-xs text-[#71717a]">No discarded hooks yet.</p>
            ) : (
              data.discarded.map((h) => (
                <div key={h.id} className="rounded-lg border border-[#24242d] bg-[#0c0c10] p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[#d4d4d8] line-through decoration-rose-500/60">
                      {h.captionText}
                    </span>
                    <Badge tone="rose">{h.failureStage ?? "manual"}</Badge>
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-[#71717a]">
                    key: {h.retiredPatternKey ?? `${h.formatId}:${h.openingMove}`}
                  </div>
                  <p className="mt-1 text-[11px] text-[#a1a1aa]">{h.discardReason}</p>
                </div>
              ))
            )}
          </div>
        </Panel>

        <Panel className="p-5">
          <h2 className="flex items-center gap-2 text-sm font-medium">
            <GitBranch className="h-4 w-4 text-emerald-400" />
            Generated Lineage (Gen 2+) ({data?.lineage.length ?? 0})
          </h2>
          <div className="mt-3 space-y-2">
            {!data?.lineage.length ? (
              <p className="text-xs text-[#71717a]">
                Run Apply Evolution Cycle to generate improved Gen 2+ variants from winning hooks.
              </p>
            ) : (
              data.lineage.map(({ hook, parentCaption }) => (
                <div key={hook.id} className="rounded-lg border border-[#24242d] bg-[#0c0c10] p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[#f4f4f5]">{hook.captionText}</span>
                    <Badge tone="emerald">Gen {hook.generation}</Badge>
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-sky-300">
                    Mutated {hook.mutationAxis} from &ldquo;{parentCaption}&rdquo;
                  </div>
                  <p className="mt-1 text-[11px] text-[#a1a1aa]">{hook.spokenLine}</p>
                </div>
              ))
            )}
          </div>
        </Panel>
      </div>

      {/* Run log */}
      <Panel className="p-5">
        <h2 className="flex items-center gap-2 text-sm font-medium">
          <Clock className="h-4 w-4 text-[#a1a1aa]" />
          Evolution Run History
        </h2>
        <div className="mt-3 space-y-2">
          {!data?.runs.length ? (
            <p className="text-xs text-[#71717a]">No evolution cycles executed yet.</p>
          ) : (
            data.runs.map((run) => (
              <div
                key={run.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#23232a] bg-[#0c0c10] px-3 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Badge tone={run.mode === "applied" ? "emerald" : "sky"}>{run.mode}</Badge>
                    <Badge tone="neutral">{run.engine}</Badge>
                    <span className="font-mono text-[10px] text-[#71717a]">
                      {run.createdAt.slice(0, 19).replace("T", " ")}
                    </span>
                  </div>
                  <div className="mt-1 text-[#d4d4d8]">{run.summary}</div>
                </div>
              </div>
            ))
          )}
        </div>
      </Panel>
    </div>
  );
}
