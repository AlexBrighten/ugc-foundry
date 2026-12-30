"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clipboard,
  GitBranch,
  Loader2,
  Plus,
  Smartphone,
  Sparkles,
  Trash2,
  Trophy,
} from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { Badge, EmptyState, Panel } from "@/components/ui";
import { SafeZonePreview } from "@/components/SafeZonePreview";
import { VideoPromptsPanel } from "@/components/VideoPromptsPanel";
import { CREATIVE_FORMATS, FORMAT_BY_ID, OPENING_MOVE_BY_ID, format1080pBriefBlock } from "@/lib/marketing/catalog";
import type { HookStatus, MutationAxis, Platform, UgcHook } from "@/lib/types";

const STATUS_TONE: Record<HookStatus, "neutral" | "sky" | "amber" | "emerald" | "rose"> = {
  draft: "neutral",
  staged: "sky",
  testing: "amber",
  winner: "emerald",
  scaled: "emerald",
  discarded: "rose",
};

export default function StudioPage() {
  const { activeProduct, refresh: refreshWorkspace } = useWorkspace();
  const [hooks, setHooks] = useState<UgcHook[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | HookStatus>("all");
  const [genCount, setGenCount] = useState(4);
  const [platformOverride, setPlatformOverride] = useState<Platform | null>(null);
  const platform: Platform = platformOverride ?? activeProduct?.primaryPlatform ?? "instagram_reels";
  const [selectedFormats, setSelectedFormats] = useState<string[]>([
    "reaction_demo",
    "founder_story",
    "yapper",
    "greenscreen_commentary",
  ]);
  const [generating, setGenerating] = useState(false);
  const [mutating, setMutating] = useState(false);
  const [mutateAxis, setMutateAxis] = useState<MutationAxis>("opening_move");
  const [notice, setNotice] = useState<string | null>(null);
  const [discardReason, setDiscardReason] = useState("");

  const loadHooks = useCallback(async () => {
    if (!activeProduct) return;
    const res = await fetch(`/api/hooks?productId=${activeProduct.id}`, { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    const list: UgcHook[] = data.hooks ?? [];
    setHooks(list);
    setSelectedId((prev) =>
      prev && list.some((h) => h.id === prev) ? prev : list[0]?.id ?? null
    );
  }, [activeProduct]);

  useEffect(() => {
    if (!activeProduct) return;
    let cancelled = false;
    fetch(`/api/hooks?productId=${activeProduct.id}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const list: UgcHook[] = data.hooks ?? [];
        setHooks(list);
        setSelectedId((prev) =>
          prev && list.some((h) => h.id === prev) ? prev : list[0]?.id ?? null
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeProduct]);

  const handleGenerate = async () => {
    if (!activeProduct) return;
    setGenerating(true);
    setNotice(null);
    try {
      const res = await fetch("/api/hooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: activeProduct.id,
          count: genCount,
          platform,
          preferredFormats: selectedFormats,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setNotice(
          `Generated ${data.hooks.length} grounded hooks via ${
            data.engine === "gemini"
              ? "Gemini Live"
              : data.engine === "claude"
                ? "Claude Live"
                : "Local Grounded Fallback"
          }.`
        );
        await loadHooks();
        await refreshWorkspace();
        if (data.hooks[0]?.id) setSelectedId(data.hooks[0].id);
      } else {
        setNotice(data.error || "Failed to generate hooks.");
      }
    } finally {
      setGenerating(false);
    }
  };

  const handleStatus = async (id: string, status: HookStatus, reason?: string) => {
    await fetch(`/api/hooks/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status,
        ...(status === "discarded"
          ? {
              discardReason: reason?.trim() || "Manually discarded from Studio.",
              failureStage: "manual",
            }
          : {}),
      }),
    });
    setDiscardReason("");
    await loadHooks();
    await refreshWorkspace();
  };

  const handleMutate = async (hook: UgcHook) => {
    setMutating(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/hooks/${hook.id}/mutate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          axis: mutateAxis,
          reason: `Single-variable studio mutation testing ${mutateAxis}.`,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setNotice(
          `Created Gen ${data.hook.generation} mutation (${mutateAxis}) via ${
            data.engine === "gemini"
              ? "Gemini Live"
              : data.engine === "claude"
                ? "Claude Live"
                : "Local Engine"
          }.`
        );
        await loadHooks();
        await refreshWorkspace();
        setSelectedId(data.hook.id);
      }
    } finally {
      setMutating(false);
    }
  };

  const copyBrief = (hook: UgcHook) => {
    const md = [
      `# UGC Brief — ${activeProduct?.name ?? ""} (Gen ${hook.generation})`,
      `Format: ${FORMAT_BY_ID.get(hook.formatId)?.name ?? hook.formatId} (${hook.formatTier}-tier)`,
      `Segment: ${hook.segment} | Opening Move: ${hook.openingMove}`,
      `Visual (0–3s): ${hook.visualAction}`,
      `Spoken (0–3s): ${hook.spokenLine}`,
      `Caption (Safe Band): ${hook.captionText}`,
      `On-Ramp (3–15s): ${hook.onRampScript}`,
      `CTA: ${hook.ctaLine}`,
      `FTC Disclosure: ${hook.ftcDisclosure}`,
      `Hypothesis: ${hook.testHypothesis}`,
      "",
      hook.fullScript,
      "",
      format1080pBriefBlock(),
    ].join("\n");
    void navigator.clipboard.writeText(md);
    setNotice("Copied UGC brief to clipboard.");
  };

  if (!activeProduct) {
    return (
      <EmptyState
        icon={<Sparkles className="h-5 w-5" />}
        title="Add a B2C product profile first"
        description="Configure at least one product in the onboarding wizard so Claude can generate grounded, voice-matched hooks."
        action={
          <Link
            href="/onboarding"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950"
          >
            <Plus className="h-3.5 w-3.5" />
            Launch Wizard
          </Link>
        }
      />
    );
  }

  const visibleHooks =
    statusFilter === "all" ? hooks : hooks.filter((h) => h.status === statusFilter);
  const selected = hooks.find((h) => h.id === selectedId) ?? visibleHooks[0] ?? null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: activeProduct.color }} />
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#71717a]">
              {activeProduct.name} · {activeProduct.accountState} mode
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">UGC Creative Studio</h1>
          <p className="mt-0.5 text-sm text-[#a1a1aa]">
            3-component hook matrices (Visual + Spoken + Safe-Zone Caption), linted for AI tells
            and retired-angle avoidance.
          </p>
        </div>
      </div>

      {/* Generator Bar */}
      <Panel className="p-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="space-y-1 text-[11px] text-[#a1a1aa]">
              <div>Platform</div>
              <select
                value={platform}
                onChange={(e) => setPlatformOverride(e.target.value as Platform)}
                className="rounded-lg border border-[#2a2a35] bg-[#0b0b0f] px-3 py-2 text-xs text-[#f4f4f5]"
              >
                <option value="instagram_reels">IG Reels</option>
                <option value="youtube_shorts">YT Shorts</option>
                <option value="meta_feed">Meta Feed</option>
                <option value="tiktok">TikTok</option>
              </select>
            </label>
            <label className="space-y-1 text-[11px] text-[#a1a1aa]">
              <div>Batch Size</div>
              <select
                value={genCount}
                onChange={(e) => setGenCount(Number(e.target.value))}
                className="rounded-lg border border-[#2a2a35] bg-[#0b0b0f] px-3 py-2 text-xs text-[#f4f4f5]"
              >
                {[2, 4, 6, 8].map((n) => (
                  <option key={n} value={n}>
                    {n} hooks
                  </option>
                ))}
              </select>
            </label>
          </div>

          <button
            type="button"
            disabled={generating}
            onClick={() => void handleGenerate()}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-60"
          >
            {generating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            {generating ? "Generating..." : "Generate Hook Matrix"}
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#222229] pt-3">
          {CREATIVE_FORMATS.filter((f) => f.tier !== "F").map((f) => {
            const on = selectedFormats.includes(f.id);
            return (
              <button
                key={f.id}
                type="button"
                onClick={() =>
                  setSelectedFormats((prev) =>
                    on ? prev.filter((x) => x !== f.id) : [...prev, f.id]
                  )
                }
                className={`rounded-md border px-2 py-1 text-[11px] transition ${
                  on
                    ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-200"
                    : "border-[#25252f] bg-[#0d0d11] text-[#71717a] hover:text-[#d4d4d8]"
                }`}
              >
                <span className="font-mono text-[10px] opacity-75">{f.tier}</span> · {f.name}
              </button>
            );
          })}
        </div>

        {notice ? (
          <div className="mt-3 rounded-lg border border-sky-500/25 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
            {notice}
          </div>
        ) : null}
      </Panel>

      {/* Filter pills */}
      <div className="flex flex-wrap gap-1.5">
        {(["all", "draft", "staged", "testing", "winner", "scaled", "discarded"] as const).map(
          (st) => {
            const count = st === "all" ? hooks.length : hooks.filter((h) => h.status === st).length;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-full border px-3 py-1 text-[11px] capitalize transition ${
                  statusFilter === st
                    ? "border-[#434352] bg-[#1e1e27] text-white"
                    : "border-[#23232a] bg-[#0f0f13] text-[#71717a] hover:text-[#d4d4d8]"
                }`}
              >
                {st} ({count})
              </button>
            );
          }
        )}
      </div>

      {visibleHooks.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-5 w-5" />}
          title="No hooks in this view yet"
          description="Click Generate Hook Matrix above to build a grounded batch tailored to this product's reviews, objections, and retired-angle blocklist."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Hook list */}
          <div className="space-y-2.5 lg:col-span-5">
            {visibleHooks.map((h) => {
              const isSel = selected?.id === h.id;
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => setSelectedId(h.id)}
                  className={`w-full rounded-xl border p-3.5 text-left transition ${
                    isSel
                      ? "border-emerald-500/45 bg-[#131717]"
                      : "border-[#23232a] bg-[#111114] hover:border-[#343440]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5">
                      <Badge tone={STATUS_TONE[h.status]}>{h.status}</Badge>
                      <Badge tone="neutral">
                        {h.formatTier}-tier · Gen {h.generation}
                      </Badge>
                      {h.parentHookId ? (
                        <span className="inline-flex items-center gap-0.5 font-mono text-[10px] text-sky-300">
                          <GitBranch className="h-2.5 w-2.5" />
                          {h.mutationAxis}
                        </span>
                      ) : null}
                    </div>
                    <span
                      className={`font-mono text-[10px] ${
                        h.lintScore >= 90
                          ? "text-emerald-300"
                          : h.lintScore >= 75
                            ? "text-amber-300"
                            : "text-rose-300"
                      }`}
                    >
                      lint {h.lintScore}
                    </span>
                  </div>
                  <div className="mt-2 text-xs font-semibold text-[#f4f4f5]">
                    {h.captionText}
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] text-[#a1a1aa]">
                    &ldquo;{h.spokenLine}&rdquo;
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[10px] text-[#71717a]">
                    <span>{OPENING_MOVE_BY_ID.get(h.openingMove)?.label ?? h.openingMove}</span>
                    <span>·</span>
                    <span className="truncate">{h.segment}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Inspector + 9:16 Preview */}
          {selected ? (
            <Panel className="space-y-5 p-5 lg:col-span-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={STATUS_TONE[selected.status]}>{selected.status}</Badge>
                    <Badge tone="sky">{FORMAT_BY_ID.get(selected.formatId)?.name ?? selected.formatId}</Badge>
                    <Badge tone="neutral">{selected.productionTier} · Evidence T{selected.evidenceTier}</Badge>
                    <Badge tone="neutral">
                      {selected.generatedBy === "gemini"
                        ? "Gemini"
                        : selected.generatedBy === "claude"
                          ? "Claude"
                          : "Local"}
                    </Badge>
                  </div>
                  <h2 className="mt-2 text-base font-semibold text-[#f4f4f5]">
                    {selected.captionText}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#71717a]">
                    Segment: {selected.segment} · Angle: {selected.angleCategory}
                    {selected.parentHookId ? ` · Mutated from ${selected.parentHookId}` : ""}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Link
                    href={`/geelark?hookId=${selected.id}`}
                    className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/20"
                  >
                    <Smartphone className="h-3 w-3" />
                    Send to GeeLark
                  </Link>
                  <button
                    type="button"
                    onClick={() => copyBrief(selected)}
                    className="inline-flex items-center gap-1 rounded-md border border-[#2c2c38] bg-[#16161d] px-2.5 py-1.5 text-[11px] text-[#e4e4e7] hover:border-emerald-500/40"
                  >
                    <Clipboard className="h-3 w-3" />
                    Copy Brief
                  </button>
                </div>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                <SafeZonePreview hook={selected} />

                <div className="space-y-3 text-xs">
                  <div className="rounded-lg border border-[#23232a] bg-[#0c0c10] p-3">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-[#71717a]">
                      01 · Visual Action (0–3s)
                    </div>
                    <p className="mt-1 text-[#e4e4e7]">{selected.visualAction}</p>
                  </div>
                  <div className="rounded-lg border border-[#23232a] bg-[#0c0c10] p-3">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-[#71717a]">
                      02 · Spoken Line (0–3s)
                    </div>
                    <p className="mt-1 text-[#e4e4e7]">&ldquo;{selected.spokenLine}&rdquo;</p>
                  </div>
                  <div className="rounded-lg border border-[#23232a] bg-[#0c0c10] p-3">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-[#71717a]">
                      03 · Safe-Zone Caption
                    </div>
                    <p className="mt-1 font-semibold text-white">{selected.captionText}</p>
                  </div>
                  <div className="rounded-lg border border-[#23232a] bg-[#0c0c10] p-3">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-[#71717a]">
                      On-Ramp Bridge (3–15s)
                    </div>
                    <p className="mt-1 text-[#d4d4d8]">{selected.onRampScript}</p>
                  </div>
                  <div className="rounded-lg border border-[#23232a] bg-[#0c0c10] p-3">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-[#71717a]">
                      Test Hypothesis & Source
                    </div>
                    <p className="mt-1 text-[#d4d4d8]">{selected.testHypothesis}</p>
                    <p className="mt-1.5 text-[11px] text-[#71717a]">
                      Source: {selected.sourceQuote || "Product profile"}
                    </p>
                  </div>
                </div>
              </div>

              {/* AI-Tells Lint Report */}
              <div className="rounded-lg border border-[#23232a] bg-[#0c0c10] p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-medium text-[#e4e4e7]">
                    {selected.lintIssues.length === 0 ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                    )}
                    Copy & AI-Tells Check ({selected.lintScore}/100)
                  </span>
                </div>
                {selected.lintIssues.length === 0 ? (
                  <p className="mt-1 text-[11px] text-emerald-300">
                    Clean: zero contrast reveals, zero hook slop, non-duplicating hook components,
                    and within platform character spec.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-1.5">
                    {selected.lintIssues.map((iss, idx) => (
                      <li key={idx} className="text-[11px] text-amber-200">
                        <span className="font-mono uppercase">[{iss.severity}]</span> {iss.rule} —{" "}
                        <span className="text-[#a1a1aa]">{iss.suggestion}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* AI Video Prompt Generator (9:16 1080x1920) */}
              <VideoPromptsPanel hook={selected} product={activeProduct} />

              {/* Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#23232a] pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleStatus(selected.id, "staged")}
                    className="rounded-md border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/20"
                  >
                    Stage for Test
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleStatus(selected.id, "winner")}
                    className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/20"
                  >
                    <Trophy className="h-3 w-3" />
                    Mark Winner
                  </button>

                  <div className="flex items-center gap-1">
                    <select
                      value={mutateAxis}
                      onChange={(e) => setMutateAxis(e.target.value as MutationAxis)}
                      className="rounded-md border border-[#2a2a35] bg-[#0c0c10] px-2 py-1.5 text-[11px] text-[#e4e4e7]"
                    >
                      <option value="opening_move">Mutate: Opening Move</option>
                      <option value="visual_action">Mutate: Visual Action</option>
                      <option value="on_ramp">Mutate: On-Ramp</option>
                      <option value="caption_text">Mutate: Caption</option>
                      <option value="format">Mutate: Format</option>
                      <option value="cta">Mutate: CTA</option>
                    </select>
                    <button
                      type="button"
                      disabled={mutating}
                      onClick={() => void handleMutate(selected)}
                      className="inline-flex items-center gap-1 rounded-md bg-[#f4f4f5] px-2.5 py-1.5 text-[11px] font-semibold text-zinc-950 hover:bg-white"
                    >
                      <GitBranch className="h-3 w-3" />
                      Gen {selected.generation + 1}
                    </button>
                  </div>
                </div>

                {selected.status !== "discarded" ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      value={discardReason}
                      onChange={(e) => setDiscardReason(e.target.value)}
                      placeholder="Discard reason..."
                      className="w-36 rounded-md border border-[#2a2a35] bg-[#0b0b0f] px-2 py-1.5 text-[11px] text-[#e4e4e7]"
                    />
                    <button
                      type="button"
                      onClick={() => void handleStatus(selected.id, "discarded", discardReason)}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-medium text-rose-200 hover:bg-rose-500/20"
                    >
                      <Trash2 className="h-3 w-3" />
                      Discard
                    </button>
                  </div>
                ) : null}
              </div>
            </Panel>
          ) : null}
        </div>
      )}
    </div>
  );
}
