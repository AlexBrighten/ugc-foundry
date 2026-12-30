"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Plus, Trash2 } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { Badge, Panel } from "@/components/ui";
import { computeAdCountCeiling } from "@/lib/marketing/stats";
import { PRODUCT_COLORS } from "@/lib/utils";
import type { GroundedInputKind, Platform } from "@/lib/types";

interface DraftInput {
  kind: GroundedInputKind;
  sourceLabel: string;
  content: string;
}

const STEPS = [
  "Product & Economics",
  "Audience & Objections",
  "Voice & Guardrails",
  "Grounded Inputs",
];

function splitLines(raw: string): string[] {
  return raw
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
}

export default function OnboardingPage() {
  const router = useRouter();
  const { products, refresh, setActiveProductId } = useWorkspace();
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdProduct, setCreatedProduct] = useState<{ id: string; name: string } | null>(null);

  // Step 1
  const [name, setName] = useState("");
  const [oneLiner, setOneLiner] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [businessModel, setBusinessModel] = useState("DTC / Subscription");
  const [color, setColor] = useState<string>(PRODUCT_COLORS[products.length % PRODUCT_COLORS.length]);
  const [primaryPlatform, setPrimaryPlatform] = useState<Platform>("instagram_reels");
  const [landingPageUrl, setLandingPageUrl] = useState("");
  const [aov, setAov] = useState("48");
  const [grossMarginPct, setGrossMarginPct] = useState("70");
  const [targetCpa, setTargetCpa] = useState("22");
  const [monthlyBudget, setMonthlyBudget] = useState("6000");

  // Step 2
  const [targetAudience, setTargetAudience] = useState("");
  const [segmentsText, setSegmentsText] = useState("");
  const [jtbdText, setJtbdText] = useState("");
  const [coreProblem, setCoreProblem] = useState("");
  const [emotionalTension, setEmotionalTension] = useState("");
  const [differentiatorsText, setDifferentiatorsText] = useState("");
  const [competitorsText, setCompetitorsText] = useState("");
  const [antiPersona, setAntiPersona] = useState("");
  const [objectionsText, setObjectionsText] = useState("");

  // Step 3
  const [approvedCta, setApprovedCta] = useState("");
  const [toneSocial, setToneSocial] = useState("Direct, calm, spoken like a real buyer, never hypey");
  const [termsWeOwnText, setTermsWeOwnText] = useState("");
  const [wordsToAvoidText, setWordsToAvoidText] = useState("");
  const [proofPointsText, setProofPointsText] = useState("");
  const [complianceNotes, setComplianceNotes] = useState(
    "Disclose paid creator partnerships (#ad). Never invent reviews, stats, or credentials."
  );

  // Step 4: Grounded inputs
  const [draftInputs, setDraftInputs] = useState<DraftInput[]>([]);
  const [inpKind, setInpKind] = useState<GroundedInputKind>("review");
  const [inpSource, setInpSource] = useState("");
  const [inpContent, setInpContent] = useState("");

  const aovNum = Math.max(0, Number(aov) || 0);
  const marginNum = Math.min(100, Math.max(1, Number(grossMarginPct) || 70));
  const breakEvenCpa = aovNum * (marginNum / 100);
  const targetCpaNum = Math.max(0, Number(targetCpa) || 0);
  const targetRoas = targetCpaNum > 0 && aovNum > 0 ? aovNum / targetCpaNum : 0;
  const hardFloorRoas = breakEvenCpa > 0 && aovNum > 0 ? aovNum / breakEvenCpa : 0;
  const dailyBudget = (Number(monthlyBudget) || 0) / 30;
  const adCeiling = computeAdCountCeiling(dailyBudget, targetCpaNum);

  const addDraftInput = () => {
    if (inpContent.trim().length < 5) return;
    setDraftInputs((prev) => [
      ...prev,
      {
        kind: inpKind,
        sourceLabel: inpSource.trim() || inpKind.replace("_", " "),
        content: inpContent.trim(),
      },
    ]);
    setInpSource("");
    setInpContent("");
  };

  const handleSubmit = async () => {
    setError(null);
    if (!name.trim() || oneLiner.trim().length < 4) {
      setError("Product name and a clear one-liner are required.");
      setStep(0);
      return;
    }

    setSubmitting(true);
    try {
      const objections = splitLines(objectionsText).map((line) => {
        const [objection, ...rest] = line.split("->");
        return {
          objection: objection.trim(),
          response: rest.join("->").trim() || "Address directly with proof or demo.",
        };
      });

      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          oneLiner: oneLiner.trim(),
          description: description.trim(),
          category: category.trim(),
          businessModel: businessModel.trim(),
          color,
          primaryPlatform,
          landingPageUrl: landingPageUrl.trim(),
          price: aovNum,
          aov: aovNum,
          grossMarginPct: marginNum,
          targetCpa: targetCpaNum || Number((breakEvenCpa * 0.65).toFixed(2)) || 25,
          hardFloorCpa: Number(breakEvenCpa.toFixed(2)) || targetCpaNum * 1.5,
          targetRoas: Number(targetRoas.toFixed(2)) || 2.5,
          hardFloorRoas: Number(hardFloorRoas.toFixed(2)) || 1.4,
          monthlyBudget: Number(monthlyBudget) || 0,
          dailyBudget: Number(dailyBudget.toFixed(2)),
          accountState: "exploration",
          targetAudience: targetAudience.trim(),
          segments: splitLines(segmentsText),
          jtbd: splitLines(jtbdText),
          coreProblem: coreProblem.trim(),
          emotionalTension: emotionalTension.trim(),
          differentiators: splitLines(differentiatorsText),
          directCompetitors: splitLines(competitorsText),
          antiPersona: antiPersona.trim(),
          objections,
          approvedCta: approvedCta.trim(),
          toneSocial: toneSocial.trim(),
          termsWeOwn: splitLines(termsWeOwnText),
          wordsToAvoid: wordsToAvoidText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          proofPoints: splitLines(proofPointsText),
          complianceNotes: complianceNotes.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create product profile.");
        return;
      }

      const productId: string = data.product.id;

      // Save any grounded inputs added in step 4
      await Promise.all(
        draftInputs.map((di) =>
          fetch(`/api/products/${productId}/inputs`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(di),
          })
        )
      );

      await refresh();
      setActiveProductId(productId);
      setCreatedProduct({ id: productId, name: data.product.name });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Network error");
    } finally {
      setSubmitting(false);
    }
  };

  const resetForNextProduct = () => {
    setCreatedProduct(null);
    setStep(0);
    setName("");
    setOneLiner("");
    setDescription("");
    setCategory("");
    setLandingPageUrl("");
    setTargetAudience("");
    setSegmentsText("");
    setJtbdText("");
    setCoreProblem("");
    setEmotionalTension("");
    setDifferentiatorsText("");
    setCompetitorsText("");
    setAntiPersona("");
    setObjectionsText("");
    setApprovedCta("");
    setTermsWeOwnText("");
    setWordsToAvoidText("");
    setProofPointsText("");
    setDraftInputs([]);
    setColor(PRODUCT_COLORS[(products.length) % PRODUCT_COLORS.length]);
  };

  if (createdProduct) {
    const remaining = Math.max(0, 3 - products.length);
    return (
      <div className="mx-auto max-w-2xl py-8">
        <Panel className="p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-300">
            <Check className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight">
            {createdProduct.name} is ready
          </h1>
          <p className="mt-2 text-sm text-[#a1a1aa]">
            Product {products.length} of 3 configured with isolated voice, funnel economics, and
            grounded customer language.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {remaining > 0 ? (
              <button
                type="button"
                onClick={resetForNextProduct}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-medium text-zinc-950 transition hover:bg-emerald-400"
              >
                <Plus className="h-4 w-4" />
                Set up Product {products.length + 1} ({remaining} left)
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => router.push("/studio")}
              className="inline-flex items-center gap-2 rounded-lg border border-[#2c2c38] bg-[#16161c] px-4 py-2.5 text-sm font-medium text-[#f4f4f5] transition hover:border-[#3c3c49]"
            >
              Open UGC Studio
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => router.push("/")}
              className="inline-flex items-center gap-2 rounded-lg border border-[#23232a] px-4 py-2.5 text-sm text-[#a1a1aa] hover:text-white"
            >
              Go to Overview
            </button>
          </div>
        </Panel>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <Badge tone="emerald">Product {Math.min(products.length + 1, 3)} of 3</Badge>
          <Badge tone="neutral">marketingskills schema</Badge>
        </div>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">
          Add a B2C Product Profile
        </h1>
        <p className="mt-1 text-sm text-[#a1a1aa]">
          Each profile keeps its own positioning, customer quotes, AI-tell guardrails, funnel
          targets, experiments, and retired-angle blocklist.
        </p>
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {STEPS.map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => setStep(idx)}
            className={`rounded-lg border px-3 py-2 text-left transition ${
              step === idx
                ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-200"
                : idx < step
                  ? "border-[#2e2e3a] bg-[#15151c] text-[#d4d4d8]"
                  : "border-[#23232a] bg-[#0f0f13] text-[#71717a]"
            }`}
          >
            <div className="font-mono text-[10px] uppercase tracking-wider">0{idx + 1}</div>
            <div className="mt-0.5 truncate text-xs font-medium">{label}</div>
          </button>
        ))}
      </div>

      {error ? (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      ) : null}

      <Panel className="p-6">
        {step === 0 ? (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Product Name *">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Exact brand / product name"
                  className={INPUT_CLS}
                />
              </Field>
              <Field label="Category">
                <input
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="e.g. Skincare, Drinkware, Consumer App"
                  className={INPUT_CLS}
                />
              </Field>
            </div>

            <Field label="One-liner *">
              <input
                value={oneLiner}
                onChange={(e) => setOneLiner(e.target.value)}
                placeholder="What it is, who it helps, and the concrete outcome"
                className={INPUT_CLS}
              />
            </Field>

            <Field label="Product Description (2–3 sentences)">
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="How it works, key physical/app attributes included (never invent features later)"
                className={INPUT_CLS}
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Primary Platform">
                <select
                  value={primaryPlatform}
                  onChange={(e) => setPrimaryPlatform(e.target.value as Platform)}
                  className={INPUT_CLS}
                >
                  <option value="instagram_reels">Instagram Reels (9:16)</option>
                  <option value="youtube_shorts">YouTube Shorts (9:16)</option>
                  <option value="meta_feed">Meta Feed (FB/IG)</option>
                  <option value="tiktok">TikTok (9:16)</option>
                </select>
              </Field>
              <Field label="Business Model">
                <input
                  value={businessModel}
                  onChange={(e) => setBusinessModel(e.target.value)}
                  placeholder="One-time / Sub / App"
                  className={INPUT_CLS}
                />
              </Field>
              <Field label="Landing Page URL">
                <input
                  value={landingPageUrl}
                  onChange={(e) => setLandingPageUrl(e.target.value)}
                  placeholder="https://..."
                  className={INPUT_CLS}
                />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-4">
              <Field label="AOV ($)">
                <input type="number" value={aov} onChange={(e) => setAov(e.target.value)} className={INPUT_CLS} />
              </Field>
              <Field label="Gross Margin (%)">
                <input type="number" value={grossMarginPct} onChange={(e) => setGrossMarginPct(e.target.value)} className={INPUT_CLS} />
              </Field>
              <Field label="Target CPA ($)">
                <input type="number" value={targetCpa} onChange={(e) => setTargetCpa(e.target.value)} className={INPUT_CLS} />
              </Field>
              <Field label="Monthly Ad Budget ($)">
                <input type="number" value={monthlyBudget} onChange={(e) => setMonthlyBudget(e.target.value)} className={INPUT_CLS} />
              </Field>
            </div>

            {/* Live Unit Economics Preview */}
            <div className="grid gap-2 rounded-lg border border-[#24242e] bg-[#0b0b0f] p-3 text-xs sm:grid-cols-4">
              <div>
                <div className="text-[#71717a]">Break-even CPA</div>
                <div className="font-mono font-semibold text-[#f4f4f5] tabular-nums">
                  ${breakEvenCpa.toFixed(2)}
                </div>
              </div>
              <div>
                <div className="text-[#71717a]">Target ROAS</div>
                <div className="font-mono font-semibold text-emerald-300 tabular-nums">
                  {targetRoas > 0 ? `${targetRoas.toFixed(2)}×` : "—"}
                </div>
              </div>
              <div>
                <div className="text-[#71717a]">3× CPA Kill Gate</div>
                <div className="font-mono font-semibold text-rose-300 tabular-nums">
                  ${(targetCpaNum * 3).toFixed(0)}
                </div>
              </div>
              <div>
                <div className="text-[#71717a]">Ad-Count Ceiling</div>
                <div className="font-mono font-semibold text-sky-300 tabular-nums">
                  {adCeiling > 0 ? `${adCeiling} ads` : "—"}
                </div>
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-xs font-medium text-[#d4d4d8]">Profile Color Marker</div>
              <div className="flex gap-2">
                {PRODUCT_COLORS.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => setColor(swatch)}
                    aria-label={`Color ${swatch}`}
                    className={`h-6 w-6 rounded-full border-2 transition ${
                      color === swatch ? "scale-110 border-white" : "border-transparent opacity-70"
                    }`}
                    style={{ backgroundColor: swatch }}
                  />
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="space-y-4">
            <Field label="Target Audience Summary">
              <input
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value)}
                placeholder="Who buys this most often and in what life context?"
                className={INPUT_CLS}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Buyer Segments (one per line)">
                <textarea
                  rows={3}
                  value={segmentsText}
                  onChange={(e) => setSegmentsText(e.target.value)}
                  placeholder={"Busy remote workers\nNew runners\nNight-shift nurses"}
                  className={INPUT_CLS}
                />
              </Field>
              <Field label="Jobs To Be Done (one per line)">
                <textarea
                  rows={3}
                  value={jtbdText}
                  onChange={(e) => setJtbdText(e.target.value)}
                  placeholder={"Stay alert past 3pm without jitters\nCut morning prep under 2 min"}
                  className={INPUT_CLS}
                />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Core Problem">
                <textarea
                  rows={2}
                  value={coreProblem}
                  onChange={(e) => setCoreProblem(e.target.value)}
                  placeholder="What frustrating situation happens before they find you?"
                  className={INPUT_CLS}
                />
              </Field>
              <Field label="Emotional Tension">
                <textarea
                  rows={2}
                  value={emotionalTension}
                  onChange={(e) => setEmotionalTension(e.target.value)}
                  placeholder="Stress, skepticism, embarrassment, wasted spend"
                  className={INPUT_CLS}
                />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Key Differentiators (one per line)">
                <textarea
                  rows={2}
                  value={differentiatorsText}
                  onChange={(e) => setDifferentiatorsText(e.target.value)}
                  placeholder="What competitors lack or do differently"
                  className={INPUT_CLS}
                />
              </Field>
              <Field label="Direct Competitors (one per line)">
                <textarea
                  rows={2}
                  value={competitorsText}
                  onChange={(e) => setCompetitorsText(e.target.value)}
                  placeholder="Competitor names for positioning checks"
                  className={INPUT_CLS}
                />
              </Field>
            </div>
            <Field label="Top Objections (one per line: Objection -> Response)">
              <textarea
                rows={3}
                value={objectionsText}
                onChange={(e) => setObjectionsText(e.target.value)}
                placeholder="Is it too expensive? -> Compare daily cost per use vs coffee habit."
                className={INPUT_CLS}
              />
            </Field>
            <Field label="Anti-Persona (who should we NOT attract?)">
              <input
                value={antiPersona}
                onChange={(e) => setAntiPersona(e.target.value)}
                placeholder="Helps prevent clickbait hooks targeting non-buyers"
                className={INPUT_CLS}
              />
            </Field>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-4">
            <Field label="Approved CTA (used verbatim across generated creatives)">
              <input
                value={approvedCta}
                onChange={(e) => setApprovedCta(e.target.value)}
                placeholder="e.g. Try the 14-day starter kit"
                className={INPUT_CLS}
              />
            </Field>
            <Field label="Social & Creator Voice">
              <textarea
                rows={2}
                value={toneSocial}
                onChange={(e) => setToneSocial(e.target.value)}
                className={INPUT_CLS}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Owned Terms / Phrases (one per line)">
                <textarea
                  rows={2}
                  value={termsWeOwnText}
                  onChange={(e) => setTermsWeOwnText(e.target.value)}
                  placeholder="Exact phrases your community uses"
                  className={INPUT_CLS}
                />
              </Field>
              <Field label="Never-Use Words (comma-separated)">
                <input
                  value={wordsToAvoidText}
                  onChange={(e) => setWordsToAvoidText(e.target.value)}
                  placeholder="miracle, hack, revolutionary, cure"
                  className={INPUT_CLS}
                />
              </Field>
            </div>
            <Field label="Verified Proof Points (only real facts, one per line)">
              <textarea
                rows={3}
                value={proofPointsText}
                onChange={(e) => setProofPointsText(e.target.value)}
                placeholder="Customer count, review rating, clinical/lab fact, guarantee"
                className={INPUT_CLS}
              />
            </Field>
            <Field label="Compliance & FTC Disclosure Rules">
              <textarea
                rows={2}
                value={complianceNotes}
                onChange={(e) => setComplianceNotes(e.target.value)}
                className={INPUT_CLS}
              />
            </Field>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="space-y-4">
            <p className="text-xs leading-relaxed text-[#a1a1aa]">
              Grounded Inputs keep Claude from inventing generic ad copy. Paste real customer
              reviews, ad comments, objections, or organic trends. You can also add more anytime
              inside the product profile.
            </p>

            <div className="rounded-lg border border-[#262630] bg-[#0c0c10] p-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Source Type">
                  <select
                    value={inpKind}
                    onChange={(e) => setInpKind(e.target.value as GroundedInputKind)}
                    className={INPUT_CLS}
                  >
                    <option value="review">Customer Review</option>
                    <option value="ad_comment">Ad Comment / Objection</option>
                    <option value="winning_ad">Winning Ad Note</option>
                    <option value="organic_trend">Niche Organic Trend</option>
                    <option value="objection">DM / Support Objection</option>
                    <option value="founder_note">Founder Story Note</option>
                  </select>
                </Field>
                <Field label="Source Label">
                  <input
                    value={inpSource}
                    onChange={(e) => setInpSource(e.target.value)}
                    placeholder="e.g. Play Store Review, Instagram Comment"
                    className={INPUT_CLS}
                  />
                </Field>
              </div>
              <Field label="Verbatim Quote / Evidence">
                <textarea
                  rows={2}
                  value={inpContent}
                  onChange={(e) => setInpContent(e.target.value)}
                  placeholder="Paste the exact buyer phrasing..."
                  className={INPUT_CLS}
                />
              </Field>
              <button
                type="button"
                onClick={addDraftInput}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#2f2f3b] bg-[#181820] px-3 py-1.5 text-xs font-medium text-[#e4e4e7] hover:border-emerald-500/40"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Grounded Input
              </button>
            </div>

            {draftInputs.length > 0 ? (
              <div className="space-y-2">
                {draftInputs.map((item, i) => (
                  <div
                    key={i}
                    className="flex items-start justify-between gap-3 rounded-lg border border-[#23232a] bg-[#0f0f13] px-3 py-2.5 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge tone="sky">{item.kind.replace("_", " ")}</Badge>
                        <span className="text-[#71717a]">{item.sourceLabel}</span>
                      </div>
                      <p className="mt-1 text-[#e4e4e7]">&ldquo;{item.content}&rdquo;</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDraftInputs((p) => p.filter((_, idx) => idx !== i))}
                      className="text-[#71717a] hover:text-rose-400"
                      aria-label="Remove input"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs text-[#71717a]">
                No inputs added yet. You can save now and populate reviews inside Product Profiles.
              </div>
            )}
          </div>
        ) : null}

        {/* Wizard nav */}
        <div className="mt-6 flex items-center justify-between border-t border-[#23232a] pt-4">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#272731] px-3.5 py-2 text-xs font-medium text-[#d4d4d8] disabled:opacity-40"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>

          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#f4f4f5] px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-white"
            >
              Next Step
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSubmit()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-60"
            >
              {submitting ? "Saving..." : "Create Product Profile"}
              <Check className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </Panel>
    </div>
  );
}

const INPUT_CLS =
  "w-full rounded-lg border border-[#282832] bg-[#0b0b0f] px-3 py-2 text-xs text-[#f4f4f5] placeholder-[#52525b] outline-none transition focus:border-emerald-500/60";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-[11px] font-medium text-[#d4d4d8]">{label}</span>
      {children}
    </label>
  );
}
