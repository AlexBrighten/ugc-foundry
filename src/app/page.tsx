"use client";

import Link from "next/link";
import {
  ArrowRight,
  Beaker,
  Box,
  Cpu,
  Filter,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Trophy,
} from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { Badge, KpiCard, Panel } from "@/components/ui";
import { formatCompact, formatCurrency, formatPercent } from "@/lib/utils";
import { computeAdCountCeiling } from "@/lib/marketing/stats";

export default function OverviewPage() {
  const { loading, summaries, activeProduct, setActiveProductId, recentMcpLogs, aiStatus } =
    useWorkspace();

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-[#17171c]" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl bg-[#111114]" />
          ))}
        </div>
      </div>
    );
  }

  // Empty first-run state: 3-Product B2C guided onboarding wizard
  if (summaries.length === 0) {
    return (
      <div className="mx-auto max-w-4xl py-6">
        <div className="rounded-2xl border border-[#272731] bg-[#111114] p-7 sm:p-10">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="emerald">3-Product B2C Studio</Badge>
            <Badge tone="sky">Claude + MCP Ready</Badge>
            <Badge tone={aiStatus?.live ? "emerald" : "amber"}>
              {aiStatus?.live
                ? aiStatus.engine === "gemini" || aiStatus.provider === "google_gemini"
                  ? "Gemini Live Connected"
                  : "Claude Live Connected"
                : "Local Grounded Fallback Active"}
            </Badge>
          </div>

          <h1 className="mt-4 text-3xl font-semibold tracking-tight text-[#f4f4f5] sm:text-4xl">
            Set up your 3 B2C product profiles first.
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#a1a1aa]">
            The database starts intentionally empty so every generated hook, 9:16 UGC script,
            funnel diagnosis, and A/B test traces to your real products and customer language.
            Configure each product in under 3 minutes with the guided wizard.
          </p>

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {[1, 2, 3].map((slot) => (
              <div
                key={slot}
                className="flex flex-col justify-between rounded-xl border border-dashed border-[#32323e] bg-[#0c0c10] p-5"
              >
                <div>
                  <div className="font-mono text-[11px] uppercase tracking-widest text-[#71717a]">
                    Product Slot 0{slot}
                  </div>
                  <div className="mt-2 text-sm font-medium text-[#e4e4e7]">
                    Unconfigured B2C Product
                  </div>
                  <p className="mt-1 text-xs text-[#71717a]">
                    Pricing, target CPA/ROAS, ICP segments, brand voice, and verbatim reviews.
                  </p>
                </div>
                <Link
                  href="/onboarding"
                  className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300 hover:text-emerald-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Configure Slot {slot}
                </Link>
              </div>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/onboarding"
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-medium text-zinc-950 transition hover:bg-emerald-400"
            >
              Launch Guided Wizard
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/mcp"
              className="inline-flex items-center gap-2 rounded-lg border border-[#2c2c36] bg-[#16161c] px-4 py-2.5 text-sm font-medium text-[#d4d4d8] transition hover:border-[#3c3c49] hover:text-white"
            >
              <Cpu className="h-4 w-4" />
              Connect Claude Desktop / MCP
            </Link>
          </div>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <Panel className="p-5">
            <Sparkles className="h-4 w-4 text-emerald-300" />
            <h3 className="mt-3 text-sm font-medium">3-Component Hook Matrix</h3>
            <p className="mt-1 text-xs leading-relaxed text-[#a1a1aa]">
              Visual action + spoken line + safe-zone caption with no duplication, AI-tells linter,
              and 13 tiered UGC formats.
            </p>
          </Panel>
          <Panel className="p-5">
            <Filter className="h-4 w-4 text-sky-300" />
            <h3 className="mt-3 text-sm font-medium">Diagnostic Funnel & Stats</h3>
            <p className="mt-1 text-xs leading-relaxed text-[#a1a1aa]">
              Pinpoints Stop, Stay, Click, or LP leaks. Two-proportion z-tests, 95% CIs, and
              sample-size calculators prevent peeking.
            </p>
          </Panel>
          <Panel className="p-5">
            <RefreshCw className="h-4 w-4 text-amber-300" />
            <h3 className="mt-3 text-sm font-medium">Discard & Improve Loop</h3>
            <p className="mt-1 text-xs leading-relaxed text-[#a1a1aa]">
              Archives dead angles into a blocklist and mutates winners one variable at a time
              across Gen 1 → Gen 2 → Gen 3.
            </p>
          </Panel>
        </div>
      </div>
    );
  }

  const activeSummary =
    summaries.find((s) => s.product.id === activeProduct?.id) ?? summaries[0];
  const adCeiling = computeAdCountCeiling(
    activeSummary.product.dailyBudget || activeSummary.product.monthlyBudget / 30,
    activeSummary.product.targetCpa
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: activeSummary.product.color }}
            />
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#71717a]">
              {activeSummary.product.category || "B2C Product"} · v{activeSummary.product.docVersion}
            </span>
            <Badge tone={activeSummary.product.accountState === "scaling" ? "emerald" : "sky"}>
              {activeSummary.product.accountState === "scaling" ? "Scaling Mode" : "Exploration Mode"}
            </Badge>
          </div>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-[#f4f4f5]">
            {activeSummary.product.name}
          </h1>
          <p className="mt-0.5 text-sm text-[#a1a1aa]">{activeSummary.product.oneLiner}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/studio"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Generate Hooks
          </Link>
          <Link
            href="/engine"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2b2b36] bg-[#15151c] px-3.5 py-2 text-xs font-medium text-[#e4e4e7] transition hover:border-[#3c3c49]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Run Evolution Loop
          </Link>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Hooks Generated"
          value={String(activeSummary.counts.totalHooks)}
          sub={`${activeSummary.counts.activeHooks} active · ${activeSummary.counts.groundedInputs} grounded inputs`}
        />
        <KpiCard
          label="Winners / Discarded"
          value={`${activeSummary.counts.winners} / ${activeSummary.counts.discarded}`}
          sub={`${activeSummary.counts.runningExperiments} experiments running`}
          tone={activeSummary.counts.winners > 0 ? "emerald" : "neutral"}
        />
        <KpiCard
          label="Thumbstop → Hold"
          value={`${formatPercent(activeSummary.metrics.thumbstopRate, 1)} → ${formatPercent(activeSummary.metrics.holdRate, 1)}`}
          sub={`${formatCompact(activeSummary.metrics.impressions)} impressions${activeSummary.metrics.hasSimulated ? " (includes SIM)" : ""}`}
          tone={
            activeSummary.metrics.thumbstopRate === null
              ? "neutral"
              : activeSummary.metrics.thumbstopRate >= 0.3
                ? "emerald"
                : "amber"
          }
        />
        <KpiCard
          label="ROAS / CPA"
          value={
            activeSummary.metrics.roas !== null
              ? `${activeSummary.metrics.roas.toFixed(2)}×`
              : "—"
          }
          sub={`CPA ${formatCurrency(activeSummary.metrics.cpa)} · Target ≤ ${formatCurrency(activeSummary.product.targetCpa)}`}
          tone={
            activeSummary.metrics.roas === null
              ? "neutral"
              : activeSummary.metrics.roas >= activeSummary.product.targetRoas
                ? "emerald"
                : activeSummary.metrics.roas < activeSummary.product.hardFloorRoas
                  ? "rose"
                  : "amber"
          }
        />
      </div>

      {/* 3-Product Portfolio Switchboard */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-medium text-[#e4e4e7]">
            B2C Product Portfolio ({summaries.length}/3 slots filled)
          </h2>
          <Link
            href="/onboarding"
            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-300 hover:text-emerald-200"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Product
          </Link>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {summaries.map((s) => {
            const isSelected = s.product.id === activeSummary.product.id;
            return (
              <button
                key={s.product.id}
                type="button"
                onClick={() => setActiveProductId(s.product.id)}
                className={`rounded-xl border p-4 text-left transition ${
                  isSelected
                    ? "border-emerald-500/45 bg-[#141616]"
                    : "border-[#23232a] bg-[#111114] hover:border-[#343440]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: s.product.color }}
                    />
                    <span className="truncate text-sm font-semibold text-[#f4f4f5]">
                      {s.product.name}
                    </span>
                  </div>
                  <Badge tone={isSelected ? "emerald" : "neutral"}>
                    {isSelected ? "Active" : s.product.primaryPlatform.replace("_", " ")}
                  </Badge>
                </div>
                <p className="mt-1.5 line-clamp-2 text-xs text-[#a1a1aa]">{s.product.oneLiner}</p>
                <div className="mt-3 flex items-center justify-between border-t border-[#222229] pt-2.5 font-mono text-[11px] text-[#a1a1aa] tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Trophy className="h-3 w-3 text-emerald-400" />
                    {s.counts.winners}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Trash2 className="h-3 w-3 text-rose-400" />
                    {s.counts.discarded}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Beaker className="h-3 w-3 text-sky-400" />
                    {s.counts.runningExperiments}
                  </span>
                  <span>
                    {s.metrics.roas !== null ? `${s.metrics.roas.toFixed(2)}×` : "—"}
                  </span>
                </div>
              </button>
            );
          })}

          {summaries.length < 3
            ? Array.from({ length: 3 - summaries.length }).map((_, idx) => (
                <Link
                  key={`empty-${idx}`}
                  href="/onboarding"
                  className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#2c2c36] bg-[#0c0c10] p-4 text-center transition hover:border-emerald-500/40"
                >
                  <Box className="h-4 w-4 text-[#71717a]" />
                  <span className="mt-1.5 text-xs font-medium text-[#d4d4d8]">
                    Add Product Slot 0{summaries.length + idx + 1}
                  </span>
                  <span className="mt-0.5 text-[11px] text-[#71717a]">
                    Separate voice, funnel & hooks
                  </span>
                </Link>
              ))
            : null}
        </div>
      </div>

      {/* Guardrails + Recent MCP activity */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel className="p-5">
          <h3 className="text-sm font-medium text-[#f4f4f5]">Decision System Guardrails</h3>
          <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg border border-[#23232a] bg-[#0d0d11] p-3">
              <div className="text-[#71717a]">3× CPA Kill Gate</div>
              <div className="mt-1 font-mono text-base font-semibold text-[#f4f4f5] tabular-nums">
                {formatCurrency(activeSummary.product.targetCpa * 3)}
              </div>
              <div className="mt-0.5 text-[11px] text-[#71717a]">Min spend before zero-sale kill</div>
            </div>
            <div className="rounded-lg border border-[#23232a] bg-[#0d0d11] p-3">
              <div className="text-[#71717a]">Active Ad Ceiling</div>
              <div className="mt-1 font-mono text-base font-semibold text-[#f4f4f5] tabular-nums">
                {adCeiling > 0 ? `${adCeiling} ads` : "Set budget"}
              </div>
              <div className="mt-0.5 text-[11px] text-[#71717a]">(daily × 14) ÷ (2 × target CPA)</div>
            </div>
            <div className="rounded-lg border border-[#23232a] bg-[#0d0d11] p-3">
              <div className="text-[#71717a]">Hard Floor CPA / ROAS</div>
              <div className="mt-1 font-mono text-sm font-semibold text-rose-300 tabular-nums">
                {formatCurrency(activeSummary.product.hardFloorCpa)} / {activeSummary.product.hardFloorRoas.toFixed(2)}×
              </div>
            </div>
            <div className="rounded-lg border border-[#23232a] bg-[#0d0d11] p-3">
              <div className="text-[#71717a]">Approved CTA (exact)</div>
              <div className="mt-1 truncate text-sm font-medium text-[#e4e4e7]">
                {activeSummary.product.approvedCta || "Not set yet"}
              </div>
            </div>
          </div>
        </Panel>

        <Panel className="p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium text-[#f4f4f5]">Recent MCP Tool Activity</h3>
            <Link href="/mcp" className="text-xs text-sky-300 hover:text-sky-200">
              Open console
            </Link>
          </div>
          {recentMcpLogs.length === 0 ? (
            <p className="mt-4 text-xs text-[#71717a]">
              No MCP calls logged yet. Connect Claude Desktop or test a tool in the MCP Console.
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              {recentMcpLogs.slice(0, 5).map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#202027] bg-[#0d0d11] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[#e4e4e7]">{log.toolName}</span>
                      <Badge tone={log.status === "ok" ? "sky" : "rose"}>{log.transport}</Badge>
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-[#71717a]">{log.summary}</div>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-[#71717a]">
                    {log.durationMs}ms
                  </span>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
