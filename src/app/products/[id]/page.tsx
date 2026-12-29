"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Download, Plus, Save, Trash2 } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { Badge, Panel } from "@/components/ui";
import type {
  ChangelogEntry,
  GroundedInput,
  GroundedInputKind,
  LearningEntry,
  ProductProfile,
} from "@/lib/types";

function ProductDetailContent() {
  const params = useParams<{ id: string }>();
  const { refresh } = useWorkspace();
  const [tab, setTab] = useState<"context" | "inputs" | "learnings">("context");
  const [product, setProduct] = useState<ProductProfile | null>(null);
  const [inputs, setInputs] = useState<GroundedInput[]>([]);
  const [learnings, setLearnings] = useState<LearningEntry[]>([]);
  const [changelog, setChangelog] = useState<ChangelogEntry[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // New input form
  const [inpKind, setInpKind] = useState<GroundedInputKind>("review");
  const [inpSource, setInpSource] = useState("");
  const [inpContent, setInpContent] = useState("");

  // New learning form
  const [lrnText, setLrnText] = useState("");
  const [lrnEvidence, setLrnEvidence] = useState("");

  const load = useCallback(async () => {
    const res = await fetch(`/api/products/${params.id}`, { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setProduct(data.product);
    setInputs(data.inputs ?? []);
    setLearnings(data.learnings ?? []);
    setChangelog(data.changelog ?? []);
  }, [params.id]);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/products/${params.id}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setProduct(data.product);
        setInputs(data.inputs ?? []);
        setLearnings(data.learnings ?? []);
        setChangelog(data.changelog ?? []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [params.id]);

  const handleSave = async () => {
    if (!product) return;
    setSaving(true);
    setSavedNotice(null);
    const res = await fetch(`/api/products/${product.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: product.name,
        oneLiner: product.oneLiner,
        description: product.description,
        targetCpa: product.targetCpa,
        hardFloorCpa: product.hardFloorCpa,
        targetRoas: product.targetRoas,
        hardFloorRoas: product.hardFloorRoas,
        dailyBudget: product.dailyBudget,
        monthlyBudget: product.monthlyBudget,
        accountState: product.accountState,
        approvedCta: product.approvedCta,
        toneSocial: product.toneSocial,
        targetAudience: product.targetAudience,
        coreProblem: product.coreProblem,
        complianceNotes: product.complianceNotes,
        wordsToAvoid: product.wordsToAvoid,
        changeSummary: "Updated positioning, economics, or voice settings.",
      }),
    });
    if (res.ok) {
      setSavedNotice("Saved and version bumped.");
      await load();
      await refresh();
    }
    setSaving(false);
  };

  const handleAddInput = async () => {
    if (!product || inpContent.trim().length < 5) return;
    await fetch(`/api/products/${product.id}/inputs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: inpKind,
        sourceLabel: inpSource.trim() || inpKind,
        content: inpContent.trim(),
      }),
    });
    setInpSource("");
    setInpContent("");
    await load();
    await refresh();
  };

  const handleDeleteInput = async (inputId: string) => {
    if (!product) return;
    await fetch(`/api/products/${product.id}/inputs?inputId=${inputId}`, { method: "DELETE" });
    await load();
    await refresh();
  };

  const handleAddLearning = async () => {
    if (!product || !lrnText.trim() || !lrnEvidence.trim()) return;
    await fetch(`/api/products/${product.id}/learnings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ learning: lrnText.trim(), evidence: lrnEvidence.trim() }),
    });
    setLrnText("");
    setLrnEvidence("");
    await load();
  };

  const handleRetireLearning = async (learningId: string) => {
    if (!product) return;
    await fetch(`/api/products/${product.id}/learnings`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        learningId,
        status: "retired",
        retireReason: "Manually retired in product profile.",
      }),
    });
    await load();
  };

  if (!product) {
    return <div className="h-40 animate-pulse rounded-xl bg-[#111114]" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/products"
            className="inline-flex items-center gap-1 text-xs text-[#71717a] hover:text-white"
          >
            <ArrowLeft className="h-3 w-3" />
            All Products
          </Link>
          <div className="mt-1 flex items-center gap-2.5">
            <span className="h-3 w-3 rounded-full" style={{ backgroundColor: product.color }} />
            <h1 className="text-2xl font-semibold tracking-tight">{product.name}</h1>
            <Badge tone="neutral">v{product.docVersion}</Badge>
          </div>
          <p className="mt-0.5 text-sm text-[#a1a1aa]">{product.oneLiner}</p>
        </div>

        <a
          href={`/api/products/${product.id}/export`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#2d2d39] bg-[#16161d] px-3.5 py-2 text-xs font-medium text-[#e4e4e7] hover:border-emerald-500/40"
        >
          <Download className="h-3.5 w-3.5" />
          Export product-marketing.md
        </a>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-[#23232a]">
        {(
          [
            ["context", "Context & Economics"],
            ["inputs", `Grounded Inputs (${inputs.length})`],
            ["learnings", `Learnings & Changelog (${learnings.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`border-b-2 px-4 py-2.5 text-xs font-medium transition ${
              tab === id
                ? "border-emerald-400 text-[#f4f4f5]"
                : "border-transparent text-[#71717a] hover:text-[#d4d4d8]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "context" ? (
        <Panel className="space-y-4 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1 text-xs">
              <span className="text-[#a1a1aa]">Product Name</span>
              <input
                value={product.name}
                onChange={(e) => setProduct({ ...product, name: e.target.value })}
                className={INPUT_CLS}
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-[#a1a1aa]">Account State (Creative Strategy Loop)</span>
              <select
                value={product.accountState}
                onChange={(e) =>
                  setProduct({
                    ...product,
                    accountState: e.target.value === "scaling" ? "scaling" : "exploration",
                  })
                }
                className={INPUT_CLS}
              >
                <option value="exploration">Exploration (wide new concepts)</option>
                <option value="scaling">Scaling (deep mutations on winners)</option>
              </select>
            </label>
          </div>
          <label className="block space-y-1 text-xs">
            <span className="text-[#a1a1aa]">One-liner</span>
            <input
              value={product.oneLiner}
              onChange={(e) => setProduct({ ...product, oneLiner: e.target.value })}
              className={INPUT_CLS}
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-4">
            <label className="block space-y-1 text-xs">
              <span className="text-[#a1a1aa]">Target CPA ($)</span>
              <input
                type="number"
                value={product.targetCpa}
                onChange={(e) => setProduct({ ...product, targetCpa: Number(e.target.value) })}
                className={INPUT_CLS}
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-[#a1a1aa]">Hard Floor CPA ($)</span>
              <input
                type="number"
                value={product.hardFloorCpa}
                onChange={(e) => setProduct({ ...product, hardFloorCpa: Number(e.target.value) })}
                className={INPUT_CLS}
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-[#a1a1aa]">Target ROAS</span>
              <input
                type="number"
                step="0.1"
                value={product.targetRoas}
                onChange={(e) => setProduct({ ...product, targetRoas: Number(e.target.value) })}
                className={INPUT_CLS}
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-[#a1a1aa]">Daily Budget ($)</span>
              <input
                type="number"
                value={product.dailyBudget}
                onChange={(e) => setProduct({ ...product, dailyBudget: Number(e.target.value) })}
                className={INPUT_CLS}
              />
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1 text-xs">
              <span className="text-[#a1a1aa]">Approved CTA (verbatim)</span>
              <input
                value={product.approvedCta}
                onChange={(e) => setProduct({ ...product, approvedCta: e.target.value })}
                className={INPUT_CLS}
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-[#a1a1aa]">Never-Use Words (comma-separated)</span>
              <input
                value={product.wordsToAvoid.join(", ")}
                onChange={(e) =>
                  setProduct({
                    ...product,
                    wordsToAvoid: e.target.value
                      .split(",")
                      .map((w) => w.trim())
                      .filter(Boolean),
                  })
                }
                className={INPUT_CLS}
              />
            </label>
          </div>
          <label className="block space-y-1 text-xs">
            <span className="text-[#a1a1aa]">Core Problem</span>
            <textarea
              rows={2}
              value={product.coreProblem}
              onChange={(e) => setProduct({ ...product, coreProblem: e.target.value })}
              className={INPUT_CLS}
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="text-[#a1a1aa]">Brand Voice / Social Tone</span>
            <textarea
              rows={2}
              value={product.toneSocial}
              onChange={(e) => setProduct({ ...product, toneSocial: e.target.value })}
              className={INPUT_CLS}
            />
          </label>

          <div className="flex items-center gap-3 border-t border-[#23232a] pt-4">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Saving..." : "Save & Bump Version"}
            </button>
            {savedNotice ? <span className="text-xs text-emerald-300">{savedNotice}</span> : null}
          </div>
        </Panel>
      ) : null}

      {tab === "inputs" ? (
        <div className="space-y-4">
          <Panel className="space-y-3 p-5">
            <h3 className="text-sm font-medium">Add Verbatim Review, Comment, or Winning Ad</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <select
                value={inpKind}
                onChange={(e) => setInpKind(e.target.value as GroundedInputKind)}
                className={INPUT_CLS}
              >
                <option value="review">Customer Review</option>
                <option value="ad_comment">Ad Comment / Objection</option>
                <option value="winning_ad">Winning Ad Note</option>
                <option value="organic_trend">Niche Organic Trend</option>
                <option value="objection">Support Objection</option>
                <option value="founder_note">Founder Note</option>
              </select>
              <input
                value={inpSource}
                onChange={(e) => setInpSource(e.target.value)}
                placeholder="Source label (e.g. Amazon Review #4)"
                className={INPUT_CLS}
              />
            </div>
            <textarea
              rows={2}
              value={inpContent}
              onChange={(e) => setInpContent(e.target.value)}
              placeholder="Paste verbatim buyer language..."
              className={INPUT_CLS}
            />
            <button
              type="button"
              onClick={() => void handleAddInput()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Input
            </button>
          </Panel>

          <div className="space-y-2">
            {inputs.length === 0 ? (
              <Panel className="p-6 text-center text-xs text-[#71717a]">
                No grounded inputs yet. Adding real reviews and ad comments sharply improves hook
                specificity.
              </Panel>
            ) : (
              inputs.map((inp) => (
                <Panel key={inp.id} className="flex items-start justify-between gap-3 p-4 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge tone="sky">{inp.kind.replace("_", " ")}</Badge>
                      <span className="text-[#71717a]">{inp.sourceLabel}</span>
                    </div>
                    <p className="mt-1.5 text-sm text-[#e4e4e7]">&ldquo;{inp.content}&rdquo;</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteInput(inp.id)}
                    className="rounded p-1 text-[#71717a] hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </Panel>
              ))
            )}
          </div>
        </div>
      ) : null}

      {tab === "learnings" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel className="space-y-3 p-5">
            <h3 className="text-sm font-medium">Tested Learnings (Read by Claude)</h3>
            <div className="space-y-2">
              <input
                value={lrnText}
                onChange={(e) => setLrnText(e.target.value)}
                placeholder="One specific lesson (e.g. Receipt-first hooks beat POV)"
                className={INPUT_CLS}
              />
              <input
                value={lrnEvidence}
                onChange={(e) => setLrnEvidence(e.target.value)}
                placeholder="Evidence + sample size"
                className={INPUT_CLS}
              />
              <button
                type="button"
                onClick={() => void handleAddLearning()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950"
              >
                <Plus className="h-3.5 w-3.5" />
                Log Learning
              </button>
            </div>

            <div className="space-y-2 pt-2">
              {learnings.map((l) => (
                <div
                  key={l.id}
                  className="rounded-lg border border-[#23232a] bg-[#0c0c10] p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone={l.status === "active" ? "emerald" : l.status === "retired" ? "rose" : "amber"}>
                      {l.status}
                    </Badge>
                    {l.status !== "retired" ? (
                      <button
                        type="button"
                        onClick={() => void handleRetireLearning(l.id)}
                        className="text-[11px] text-[#71717a] hover:text-rose-300"
                      >
                        Retire
                      </button>
                    ) : null}
                  </div>
                  <p className="mt-1.5 font-medium text-[#e4e4e7]">{l.learning}</p>
                  <p className="mt-0.5 text-[11px] text-[#71717a]">{l.evidence}</p>
                </div>
              ))}
            </div>
          </Panel>

          <Panel className="p-5">
            <h3 className="text-sm font-medium">Changelog</h3>
            <div className="mt-3 space-y-2">
              {changelog.map((c) => (
                <div
                  key={c.id}
                  className="rounded-lg border border-[#23232a] bg-[#0c0c10] px-3 py-2 text-xs"
                >
                  <div className="font-mono text-[11px] text-emerald-300">
                    v{c.docVersion} · {c.date}
                  </div>
                  <div className="mt-0.5 text-[#d4d4d8]">{c.summary}</div>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      ) : null}
    </div>
  );
}

const INPUT_CLS =
  "w-full rounded-lg border border-[#282832] bg-[#0b0b0f] px-3 py-2 text-xs text-[#f4f4f5] placeholder-[#52525b] outline-none focus:border-emerald-500/60";

export default function ProductDetailPage() {
  return (
    <Suspense fallback={<div className="h-40 animate-pulse rounded-xl bg-[#111114]" />}>
      <ProductDetailContent />
    </Suspense>
  );
}
