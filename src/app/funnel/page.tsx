"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertCircle, Filter, FlaskConical, Plus, Trash2, Upload } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { Badge, EmptyState, KpiCard, Panel } from "@/components/ui";
import { formatCompact, formatCurrency, formatPercent, todayIso } from "@/lib/utils";
import { OPENING_MOVE_BY_ID } from "@/lib/marketing/catalog";
import type { FunnelMetrics, HookEvaluation, UgcHook } from "@/lib/types";

interface FunnelResponse {
  aggregate: FunnelMetrics;
  leaderboard: { hook: UgcHook; evaluation: HookEvaluation }[];
  openingMoveRollup: { openingMove: string; metrics: FunnelMetrics }[];
  formatRollup: { formatId: string; metrics: FunnelMetrics }[];
  snapshotCount: number;
}

const ACTION_TONE: Record<string, "emerald" | "amber" | "rose" | "sky" | "neutral"> = {
  SCALE: "emerald",
  GRADUATE: "emerald",
  MONITOR: "sky",
  WAIT: "neutral",
  FIX_VISUAL: "amber",
  FIX_ONRAMP: "amber",
  FIX_OFFER: "amber",
  FIX_LP: "amber",
  FATIGUE_REFRESH: "amber",
  DISCARD: "rose",
};

export default function FunnelPage() {
  const { activeProduct, refresh: refreshWorkspace } = useWorkspace();
  const [data, setData] = useState<FunnelResponse | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Manual metric entry state
  const [hookId, setHookId] = useState("");
  const [spend, setSpend] = useState("150");
  const [impressions, setImpressions] = useState("6000");
  const [views3s, setViews3s] = useState("1800");
  const [views15s, setViews15s] = useState("450");
  const [clicks, setClicks] = useState("96");
  const [landingViews, setLandingViews] = useState("82");
  const [purchases, setPurchases] = useState("5");
  const [revenue, setRevenue] = useState("240");

  const load = useCallback(async () => {
    if (!activeProduct) return;
    const res = await fetch(`/api/funnel?productId=${activeProduct.id}`, { cache: "no-store" });
    if (!res.ok) return;
    const json: FunnelResponse = await res.json();
    setData(json);
    if (!hookId && json.leaderboard[0]?.hook.id) {
      setHookId(json.leaderboard[0].hook.id);
    }
  }, [activeProduct, hookId]);

  useEffect(() => {
    if (!activeProduct) return;
    let cancelled = false;
    fetch(`/api/funnel?productId=${activeProduct.id}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: FunnelResponse | null) => {
        if (cancelled || !json) return;
        setData(json);
        if (json.leaderboard[0]?.hook.id) {
          setHookId((prev) => prev || json.leaderboard[0].hook.id);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeProduct]);

  const handleSimulate = async () => {
    if (!activeProduct) return;
    const res = await fetch("/api/metrics/simulate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId: activeProduct.id }),
    });
    const json = await res.json();
    if (json.created === 0) {
      setNotice("Generate at least 1 hook in UGC Studio before simulating funnel metrics.");
    } else {
      setNotice(`Added ${json.created} deterministic SIMULATED snapshots (14-day closed window).`);
    }
    await load();
    await refreshWorkspace();
  };

  const handleClearSim = async () => {
    if (!activeProduct) return;
    const res = await fetch(`/api/metrics/simulate?productId=${activeProduct.id}`, {
      method: "DELETE",
    });
    const json = await res.json();
    setNotice(`Removed ${json.removed} simulated snapshots.`);
    await load();
    await refreshWorkspace();
  };

  const handleManualSubmit = async () => {
    if (!activeProduct || !hookId) return;
    const start = new Date();
    start.setDate(start.getDate() - 14);
    await fetch("/api/metrics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productId: activeProduct.id,
        hookId,
        windowStart: start.toISOString().slice(0, 10),
        windowEnd: todayIso(),
        spend: Number(spend) || 0,
        impressions: Number(impressions) || 0,
        views3s: Number(views3s) || 0,
        views15s: Number(views15s) || 0,
        clicks: Number(clicks) || 0,
        landingViews: Number(landingViews) || 0,
        purchases: Number(purchases) || 0,
        revenue: Number(revenue) || 0,
        isSimulated: false,
        notes: "Manual entry",
      }),
    });
    setShowAdd(false);
    setNotice("Recorded real funnel snapshot.");
    await load();
    await refreshWorkspace();
  };

  const handleCsvUpload = async (file: File) => {
    if (!activeProduct || !data) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      setNotice("CSV needs a header row and at least one data row.");
      return;
    }
    const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
    const idx = (name: string) => headers.indexOf(name);
    const rows = lines.slice(1).map((line) => {
      const cols = line.split(",").map((c) => c.trim());
      return {
        productId: activeProduct.id,
        hookId: cols[idx("hook_id")] || data.leaderboard[0]?.hook.id,
        windowStart: cols[idx("window_start")] || todayIso(),
        windowEnd: cols[idx("window_end")] || todayIso(),
        spend: Number(cols[idx("spend")] || 0),
        impressions: Math.round(Number(cols[idx("impressions")] || 0)),
        views3s: Math.round(Number(cols[idx("views_3s")] || 0)),
        views15s: Math.round(Number(cols[idx("views_15s")] || 0)),
        clicks: Math.round(Number(cols[idx("clicks")] || 0)),
        landingViews: Math.round(Number(cols[idx("landing_views")] || 0)),
        purchases: Math.round(Number(cols[idx("purchases")] || 0)),
        revenue: Number(cols[idx("revenue")] || 0),
        isSimulated: false,
      };
    });
    const res = await fetch("/api/metrics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rows }),
    });
    if (res.ok) {
      setNotice(`Imported ${rows.length} metric rows from CSV.`);
      await load();
      await refreshWorkspace();
    } else {
      setNotice("CSV import failed. Expected columns: hook_id,window_start,window_end,spend,impressions,views_3s,views_15s,clicks,landing_views,purchases,revenue");
    }
  };

  if (!activeProduct) {
    return (
      <EmptyState
        icon={<Filter className="h-5 w-5" />}
        title="Add a product profile first"
        description="Funnel diagnostics track each B2C product's hooks separately across matched closed windows."
        action={
          <Link href="/onboarding" className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950">
            Launch Wizard
          </Link>
        }
      />
    );
  }

  const agg = data?.aggregate;
  const chartData = agg
    ? [
        { stage: "Impressions", count: agg.impressions, color: "#52525b" },
        { stage: "3s Stop", count: agg.views3s, color: "#38bdf8" },
        { stage: "15s Hold", count: agg.views15s, color: "#818cf8" },
        { stage: "Clicks", count: agg.clicks, color: "#f59e0b" },
        { stage: "LP Views", count: agg.landingViews, color: "#2dd4bf" },
        { stage: "ATC", count: agg.addToCarts, color: "#34d399" },
        { stage: "Purchases", count: agg.purchases, color: "#10b981" },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="font-mono text-[11px] uppercase tracking-wider text-[#71717a]">
            {activeProduct.name} · Matched Closed Window
          </span>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Funnel Diagnostics & Hook Leaderboard</h1>
          <p className="mt-0.5 text-sm text-[#a1a1aa]">
            Sums raw counts before computing rates. Diagnoses Stop (visual), Stay (on-ramp), Click
            (offer), and Convert (landing page).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2c2c38] bg-[#16161d] px-3 py-2 text-xs font-medium text-[#e4e4e7]"
          >
            <Plus className="h-3.5 w-3.5" />
            Record Metrics
          </button>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#2c2c38] bg-[#16161d] px-3 py-2 text-xs font-medium text-[#e4e4e7]">
            <Upload className="h-3.5 w-3.5" />
            Import CSV
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleCsvUpload(f);
              }}
            />
          </label>
          <button
            type="button"
            onClick={() => void handleSimulate()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 px-3 py-2 text-xs font-medium text-amber-200 ring-1 ring-amber-500/35 hover:bg-amber-500/25"
          >
            <FlaskConical className="h-3.5 w-3.5" />
            Simulate 14d Data
          </button>
          {agg?.hasSimulated ? (
            <button
              type="button"
              onClick={() => void handleClearSim()}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 px-2.5 py-2 text-xs text-rose-300 hover:bg-rose-500/10"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear SIM
            </button>
          ) : null}
        </div>
      </div>

      {agg?.hasSimulated ? (
        <div className="flex items-center gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <strong>SIMULATED DATA ACTIVE:</strong> Some snapshots are deterministically simulated so
          you can test the kill/improve loop. Import real CSV data or click Clear SIM before making
          live spend decisions.
        </div>
      ) : null}

      {notice ? (
        <div className="rounded-lg border border-sky-500/25 bg-sky-500/10 px-3.5 py-2 text-xs text-sky-200">
          {notice}
        </div>
      ) : null}

      {showAdd ? (
        <Panel className="space-y-3 p-5">
          <h3 className="text-sm font-medium">Log Real Funnel Snapshot (14-day window)</h3>
          <div className="grid gap-3 sm:grid-cols-4">
            <label className="space-y-1 text-xs sm:col-span-2">
              <span className="text-[#a1a1aa]">Hook</span>
              <select value={hookId} onChange={(e) => setHookId(e.target.value)} className={INPUT_CLS}>
                {data?.leaderboard.map(({ hook }) => (
                  <option key={hook.id} value={hook.id}>
                    {hook.captionText} ({hook.id})
                  </option>
                ))}
              </select>
            </label>
            <NumInput label="Spend ($)" value={spend} onChange={setSpend} />
            <NumInput label="Impressions" value={impressions} onChange={setImpressions} />
            <NumInput label="3s Views" value={views3s} onChange={setViews3s} />
            <NumInput label="15s Views" value={views15s} onChange={setViews15s} />
            <NumInput label="Clicks" value={clicks} onChange={setClicks} />
            <NumInput label="LP Views" value={landingViews} onChange={setLandingViews} />
            <NumInput label="Purchases" value={purchases} onChange={setPurchases} />
            <NumInput label="Revenue ($)" value={revenue} onChange={setRevenue} />
          </div>
          <button
            type="button"
            onClick={() => void handleManualSubmit()}
            className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950"
          >
            Save Snapshot
          </button>
        </Panel>
      ) : null}

      {/* Top Funnel KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard label="Total Spend" value={formatCurrency(agg?.spend, 0)} sub={`${formatCompact(agg?.impressions)} impr`} />
        <KpiCard
          label="Stop (Thumbstop)"
          value={formatPercent(agg?.thumbstopRate, 1)}
          sub="Target ≥30% · Fix visual"
          tone={agg?.thumbstopRate == null ? "neutral" : agg.thumbstopRate >= 0.3 ? "emerald" : agg.thumbstopRate < 0.2 ? "rose" : "amber"}
        />
        <KpiCard
          label="Stay (3s → 15s Hold)"
          value={formatPercent(agg?.holdRate, 1)}
          sub="Target ≥25% · Fix on-ramp"
          tone={agg?.holdRate == null ? "neutral" : agg.holdRate >= 0.25 ? "emerald" : agg.holdRate < 0.15 ? "rose" : "amber"}
        />
        <KpiCard
          label="Click (CTR)"
          value={formatPercent(agg?.ctr, 2)}
          sub={`LP CVR ${formatPercent(agg?.lpCvr, 2)}`}
          tone={agg?.ctr == null ? "neutral" : agg.ctr >= 0.015 ? "emerald" : agg.ctr < 0.008 ? "rose" : "amber"}
        />
        <KpiCard
          label="ROAS / RPV"
          value={agg?.roas != null ? `${agg.roas.toFixed(2)}×` : "—"}
          sub={`RPV ${formatCurrency(agg?.rpv)} · CPA ${formatCurrency(agg?.cpa)}`}
          tone={agg?.roas == null ? "neutral" : agg.roas >= activeProduct.targetRoas ? "emerald" : agg.roas < activeProduct.hardFloorRoas ? "rose" : "amber"}
        />
      </div>

      {/* Funnel Chart */}
      <Panel className="p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-medium">TOFU → MOFU → BOFU Volume Drop-Off</h2>
          {agg?.windowStart ? (
            <span className="font-mono text-[11px] text-[#71717a]">
              {agg.windowStart} → {agg.windowEnd}
            </span>
          ) : null}
        </div>
        {data && data.snapshotCount > 0 ? (
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <XAxis dataKey="stage" stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#141419",
                    border: "1px solid #2c2c38",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {chartData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="py-12 text-center text-xs text-[#71717a]">
            No metrics ingested yet. Click <strong>Simulate 14d Data</strong> to test the funnel or
            import a real CSV from Meta / TikTok Ads.
          </div>
        )}
      </Panel>

      {/* Hook Leaderboard */}
      <Panel className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#23232a] px-5 py-4">
          <h2 className="text-sm font-medium">Which Hook Works — Diagnostic Leaderboard</h2>
          <Link href="/engine" className="text-xs font-medium text-emerald-300 hover:text-emerald-200">
            Open Discard & Improve Engine →
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead className="border-b border-[#23232a] bg-[#0d0d11] font-mono text-[10px] uppercase tracking-wider text-[#71717a]">
              <tr>
                <th className="px-4 py-3">Hook / Angle</th>
                <th className="px-3 py-3">Gen</th>
                <th className="px-3 py-3">Impr</th>
                <th className="px-3 py-3">Spend</th>
                <th className="px-3 py-3">Stop (3s)</th>
                <th className="px-3 py-3">Hold (15s)</th>
                <th className="px-3 py-3">CTR</th>
                <th className="px-3 py-3">LP CVR</th>
                <th className="px-3 py-3">CPA</th>
                <th className="px-3 py-3">ROAS</th>
                <th className="px-3 py-3">Score</th>
                <th className="px-4 py-3">Call</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1d1d24] tabular-nums">
              {data?.leaderboard.map(({ hook, evaluation }) => (
                <tr key={hook.id} className="hover:bg-[#15151b]">
                  <td className="max-w-[230px] px-4 py-3">
                    <div className="truncate font-medium text-[#f4f4f5]">{hook.captionText}</div>
                    <div className="truncate text-[10px] text-[#71717a]">
                      {OPENING_MOVE_BY_ID.get(hook.openingMove)?.label ?? hook.openingMove} · {hook.formatId}
                    </div>
                  </td>
                  <td className="px-3 py-3 font-mono text-[#a1a1aa]">G{hook.generation}</td>
                  <td className="px-3 py-3 font-mono">{formatCompact(evaluation.metrics.impressions)}</td>
                  <td className="px-3 py-3 font-mono">{formatCurrency(evaluation.metrics.spend, 0)}</td>
                  <td className="px-3 py-3 font-mono">{formatPercent(evaluation.metrics.thumbstopRate, 1)}</td>
                  <td className="px-3 py-3 font-mono">{formatPercent(evaluation.metrics.holdRate, 1)}</td>
                  <td className="px-3 py-3 font-mono">{formatPercent(evaluation.metrics.ctr, 2)}</td>
                  <td className="px-3 py-3 font-mono">{formatPercent(evaluation.metrics.lpCvr, 2)}</td>
                  <td className="px-3 py-3 font-mono">{formatCurrency(evaluation.metrics.cpa)}</td>
                  <td className="px-3 py-3 font-mono">
                    {evaluation.metrics.roas != null ? `${evaluation.metrics.roas.toFixed(2)}×` : "—"}
                  </td>
                  <td className="px-3 py-3 font-mono font-semibold text-[#f4f4f5]">
                    {evaluation.compositeScore}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={ACTION_TONE[evaluation.action] ?? "neutral"}>
                      {evaluation.action.replace("_", " ")}
                    </Badge>
                  </td>
                </tr>
              ))}
              {!data?.leaderboard.length ? (
                <tr>
                  <td colSpan={12} className="px-4 py-10 text-center text-[#71717a]">
                    No hooks yet. Generate hooks in UGC Studio first.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Opening Move rollup */}
      {data && data.openingMoveRollup.some((r) => r.metrics.impressions > 0) ? (
        <Panel className="p-5">
          <h3 className="mb-3 text-sm font-medium">Performance by Hook Opening Move</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.openingMoveRollup
              .filter((r) => r.metrics.impressions > 0)
              .map((row) => (
                <div
                  key={row.openingMove}
                  className="rounded-lg border border-[#23232a] bg-[#0c0c10] p-3 text-xs"
                >
                  <div className="font-medium text-[#f4f4f5]">
                    {OPENING_MOVE_BY_ID.get(row.openingMove as never)?.label ?? row.openingMove}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] text-[#a1a1aa] tabular-nums">
                    <span>Stop {formatPercent(row.metrics.thumbstopRate, 1)}</span>
                    <span>Hold {formatPercent(row.metrics.holdRate, 1)}</span>
                    <span>
                      {row.metrics.roas != null ? `${row.metrics.roas.toFixed(2)}×` : "—"}
                    </span>
                  </div>
                </div>
              ))}
          </div>
        </Panel>
      ) : null}
    </div>
  );
}

const INPUT_CLS =
  "w-full rounded-lg border border-[#282832] bg-[#0b0b0f] px-3 py-2 text-xs text-[#f4f4f5]";

function NumInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="space-y-1 text-xs">
      <span className="text-[#a1a1aa]">{label}</span>
      <input
        type="number"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={INPUT_CLS}
      />
    </label>
  );
}
