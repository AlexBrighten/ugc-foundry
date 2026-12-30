import { generateText, Output } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { z } from "zod";
import {
  CREATIVE_FORMATS,
  FORMAT_BY_ID,
  HOOK_OPENING_MOVES,
} from "@/lib/marketing/catalog";
import { lintHookComponents } from "@/lib/marketing/ai-tells";
import type {
  GroundedInput,
  HookOpeningMove,
  LearningEntry,
  MutationAxis,
  Platform,
  ProductProfile,
  StoryboardBeat,
  UgcHook,
} from "@/lib/types";
import { slugify } from "@/lib/utils";

const HookDraftSchema = z.object({
  segment: z.string(),
  motivation: z.string(),
  angleCategory: z.string(),
  formatId: z.string(),
  openingMove: z.enum([
    "curiosity_gap",
    "bold_claim",
    "first_person_confession",
    "contrast_before_after",
    "relatability_pov",
    "question",
    "countdown_gamified",
    "proof_first",
    "choice",
    "old_vs_new",
    "us_vs_them",
    "false_assumption",
    "declaration_then_question",
  ]),
  sourceQuote: z.string(),
  visualAction: z.string(),
  spokenLine: z.string(),
  captionText: z.string(),
  onRampScript: z.string(),
  fullScript: z.string(),
  ctaLine: z.string(),
  testHypothesis: z.string(),
  ftcDisclosure: z.string(),
  primaryMetric: z.enum(["thumbstopRate", "holdRate", "ctr", "lpCvr"]),
  storyboard: z.array(
    z.object({
      timeRange: z.string(),
      beat: z.enum(["hook", "on_ramp", "agitate", "mechanism", "proof", "cta"]),
      visual: z.string(),
      spoken: z.string(),
      caption: z.string(),
      editorNote: z.string(),
    })
  ),
});

const HookBatchSchema = z.object({
  hooks: z.array(HookDraftSchema),
});

export type AiProviderKind =
  | "vercel_ai_gateway"
  | "anthropic_direct"
  | "google_gemini"
  | "local_heuristic";

export type AiEngineLabel = "claude" | "gemini" | "local_heuristic";

export function getGeminiApiKey(): string {
  return (
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ||
    ""
  );
}

export function getClaudeRuntimeInfo(preferredModel?: string): {
  live: boolean;
  provider: AiProviderKind;
  engine: AiEngineLabel;
  modelId: string;
} {
  const defaultClaude = process.env.CLAUDE_MODEL?.trim() || "claude-sonnet-5-6";
  const defaultGemini = process.env.GEMINI_MODEL?.trim() || "gemini-4-hydrogen";
  const requested = preferredModel?.trim() || defaultClaude;
  const wantsGemini = requested.startsWith("gemini-");

  const geminiKey = getGeminiApiKey();
  const hasGateway = Boolean(process.env.AI_GATEWAY_API_KEY?.trim());
  const hasAnthropic = Boolean(process.env.ANTHROPIC_API_KEY?.trim());

  if (wantsGemini) {
    if (geminiKey) {
      return { live: true, provider: "google_gemini", engine: "gemini", modelId: requested };
    }
    if (hasGateway) {
      return { live: true, provider: "vercel_ai_gateway", engine: "gemini", modelId: requested };
    }
    if (hasAnthropic) {
      return { live: true, provider: "anthropic_direct", engine: "claude", modelId: defaultClaude };
    }
    return { live: false, provider: "local_heuristic", engine: "local_heuristic", modelId: requested };
  }

  if (hasGateway) {
    return { live: true, provider: "vercel_ai_gateway", engine: "claude", modelId: requested };
  }
  if (hasAnthropic) {
    return { live: true, provider: "anthropic_direct", engine: "claude", modelId: requested };
  }
  // Auto-activate Gemini if only a Gemini key is configured in .env.local
  if (geminiKey) {
    return { live: true, provider: "google_gemini", engine: "gemini", modelId: defaultGemini };
  }
  return { live: false, provider: "local_heuristic", engine: "local_heuristic", modelId: requested };
}

function resolveModel(runtime: ReturnType<typeof getClaudeRuntimeInfo>) {
  if (runtime.provider === "google_gemini") {
    const google = createGoogleGenerativeAI({ apiKey: getGeminiApiKey() });
    return google(runtime.modelId);
  }
  if (runtime.provider === "vercel_ai_gateway") {
    return runtime.modelId.startsWith("gemini-")
      ? (`google/${runtime.modelId}` as const)
      : (`anthropic/${runtime.modelId}` as const);
  }
  const anthropic = createAnthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  return anthropic(runtime.modelId);
}

function sanitizeDraftToHookInput(params: {
  draft: z.infer<typeof HookDraftSchema>;
  product: ProductProfile;
  platform: Platform;
  parentHookId: string | null;
  generation: number;
  mutationAxis: MutationAxis;
  mutationNote: string;
  generatedBy: AiEngineLabel;
  sourceRefId: string | null;
  evidenceTier: number;
}): Omit<UgcHook, "id" | "createdAt" | "updatedAt"> {
  const { draft, product, platform } = params;
  const format = FORMAT_BY_ID.get(draft.formatId) ?? FORMAT_BY_ID.get("reaction_demo")!;
  const ctaLine =
    product.approvedCta.trim().length > 0 ? product.approvedCta.trim() : draft.ctaLine;
  const lint = lintHookComponents({
    visualAction: draft.visualAction,
    spokenLine: draft.spokenLine,
    captionText: draft.captionText,
    ctaLine,
    onRampScript: draft.onRampScript,
    platform,
    bannedBrandWords: product.wordsToAvoid,
    approvedCta: product.approvedCta,
  });

  return {
    productId: product.id,
    parentHookId: params.parentHookId,
    generation: params.generation,
    mutationAxis: params.mutationAxis,
    mutationNote: params.mutationNote,
    status: "draft",
    platform,
    formatId: format.id,
    formatTier: format.tier,
    productionTier: format.complexity === "High" ? "T3" : format.complexity === "Med" ? "T2" : "T1",
    evidenceTier: params.evidenceTier,
    segment: draft.segment,
    motivation: draft.motivation,
    angleCategory: draft.angleCategory,
    openingMove: draft.openingMove,
    sourceRefId: params.sourceRefId,
    sourceQuote: draft.sourceQuote,
    visualAction: draft.visualAction,
    spokenLine: draft.spokenLine,
    captionText: draft.captionText,
    onRampScript: draft.onRampScript,
    fullScript: draft.fullScript,
    ctaLine,
    storyboard: draft.storyboard,
    testHypothesis: draft.testHypothesis,
    ftcDisclosure:
      draft.ftcDisclosure ||
      (format.requiresDisclosure ? "#ad · Paid creator partnership" : "Disclose if creator is compensated (#ad)"),
    primaryMetric: draft.primaryMetric,
    lintScore: lint.score,
    lintIssues: lint.issues,
    discardReason: null,
    failureStage: null,
    retiredPatternKey: null,
    generatedBy: params.generatedBy,
  };
}

function buildProductPromptBlock(params: {
  product: ProductProfile;
  inputs: GroundedInput[];
  learnings: LearningEntry[];
  discardedHooks: UgcHook[];
}): string {
  const { product, inputs, learnings, discardedHooks } = params;
  const activeLearnings = learnings.filter((l) => l.status === "active").slice(0, 12);
  const retiredKeys = discardedHooks
    .slice(0, 20)
    .map(
      (h) =>
        `- RETIRED [${h.formatId} / ${h.openingMove} / ${h.angleCategory}] failed at ${h.failureStage ?? "unknown"}: ${h.discardReason ?? "underperformed"}`
    )
    .join("\n");

  return `
PRODUCT PROFILE (use exact product name "${product.name}" everywhere):
- One-liner: ${product.oneLiner}
- Description: ${product.description || "[unspecified — do not invent features]"}
- Category: ${product.category || "B2C"} | Price/AOV: $${product.aov} | Target CPA: $${product.targetCpa} | Target ROAS: ${product.targetRoas}x
- Account state: ${product.accountState} (${product.accountState === "exploration" ? "go wide on diverse segments/angles" : "iterate visually distinct variations of proven concepts"})
- Target audience: ${product.targetAudience || "B2C buyers"}
- Segments: ${product.segments.join(" | ") || "Core buyers"}
- Core problem: ${product.coreProblem || "Not specified"}
- Emotional tension: ${product.emotionalTension || "Not specified"}
- Differentiators: ${product.differentiators.join(" | ") || "None specified"}
- Anti-persona (do NOT target): ${product.antiPersona || "None specified"}
- Approved CTA (use verbatim): ${product.approvedCta || "None specified"}
- Social voice: ${product.toneSocial || "Direct, authentic, spoken like a real buyer"}
- Never-use words: ${product.wordsToAvoid.join(", ") || "None"}
- Proof points (only cite what is listed): ${product.proofPoints.join(" | ") || "No verified stats supplied — do NOT invent numbers"}
- Compliance / FTC: ${product.complianceNotes || "Disclose paid partnerships (#ad). No invented claims."}

GROUNDED CUSTOMER INPUTS (cite verbatim phrases where relevant):
${inputs.length ? inputs.slice(0, 16).map((i) => `- [${i.kind} | ${i.sourceLabel}] "${i.content}"`).join("\n") : "- None yet (keep claims strictly scoped to product profile facts; mark gaps [NEED: proof])"}

ACTIVE LEARNINGS (apply these):
${activeLearnings.length ? activeLearnings.map((l) => `- ${l.learning} (${l.evidence})`).join("\n") : "- None yet"}

DISCARDED / RETIRED PATTERNS (DO NOT REPEAT THESE):
${retiredKeys || "- None retired yet"}
`.trim();
}

const SYSTEM_PROMPT = `You are an expert B2C performance creative strategist following the marketingskills ad-creative, hook-system, and short-form-video-specs playbooks.
Hard rules:
1. A video hook has THREE non-duplicating components: visualAction (0-3s action), spokenLine (first spoken words opening a loop), captionText (short sound-off anchor overlay inside Reels/Shorts safe zone 720x1200). Spoken line and caption MUST do different jobs, never repeat each other.
2. Zero AI tells: never write "It's not X, it's Y", negation lists ("no X, no Y, no Z"), self-answered questions ("The result?"), colon reveals ("Here's the secret:"), em dashes (—), "Stop scrolling", "POV:" generic bait, "game-changer", or "Get started today".
3. Write an onRampScript (seconds 3-15) that logically continues the hook's exact premise before mentioning the product pitch.
4. Ground every claim in the supplied profile and customer quotes. Never invent testimonials, percentages, clinical results, or unverified features.
5. Prefer S/A-tier creator formats (founder_story, partnership_ad, vsl_mini, reaction_demo, yapper, amateur_investigation, david_goliath, authority, greenscreen_commentary). Never pick fake_notes_app.
6. Write falsifiable testHypothesis naming the metric, comparison, audience, and expected direction.
7. Design every shot and editorNote for crisp native 1080p vertical clarity (1080x1920 H.264, 30 or 60 fps, Rec.709 SDR, clean lighting/focus, no blurry digital zoom or double re-compression, high-contrast captions inside y=220..1420).`;

function localGenerateHookDrafts(params: {
  product: ProductProfile;
  inputs: GroundedInput[];
  discardedHooks: UgcHook[];
  count: number;
  platform: Platform;
  preferredFormats?: string[];
}): { hooks: Omit<UgcHook, "id" | "createdAt" | "updatedAt">[]; engine: "local_heuristic" } {
  const { product, inputs, discardedHooks, count, platform } = params;
  const retiredSet = new Set(discardedHooks.map((h) => h.retiredPatternKey).filter(Boolean));
  const safeFormats = (
    params.preferredFormats?.length
      ? params.preferredFormats
      : ["reaction_demo", "founder_story", "yapper", "greenscreen_commentary", "amateur_investigation", "objection_faq"]
  ).filter((fid) => fid !== "fake_notes_app" && FORMAT_BY_ID.has(fid));

  const segments = product.segments.length ? product.segments : [product.targetAudience || "First-time buyers"];
  const angleOptions = [
    { category: "Pain point", move: "relatability_pov" as HookOpeningMove },
    { category: "Outcome proof", move: "proof_first" as HookOpeningMove },
    { category: "Comparison", move: "old_vs_new" as HookOpeningMove },
    { category: "Confession", move: "first_person_confession" as HookOpeningMove },
    { category: "Objection", move: "question" as HookOpeningMove },
    { category: "Status quo", move: "us_vs_them" as HookOpeningMove },
  ];

  const cta = product.approvedCta.trim() || `Try ${product.name}`;
  const problemSnippet = product.coreProblem
    ? product.coreProblem.replace(/\.$/, "")
    : `dealing with the same daily frustration before trying ${product.name}`;
  const diffSnippet = product.differentiators[0] || product.oneLiner;
  const proofSnippet = product.proofPoints[0] || "[NEED: verified stat or review count]";

  const results: Omit<UgcHook, "id" | "createdAt" | "updatedAt">[] = [];

  for (let i = 0; i < count; i++) {
    const seg = segments[i % segments.length];
    const angle = angleOptions[i % angleOptions.length];
    const inputSource = inputs.length ? inputs[i % inputs.length] : null;

    // Pick a format+move+angle combo not in retired blocklist when possible
    let formatId = safeFormats[i % safeFormats.length] ?? "reaction_demo";
    const move: HookOpeningMove = angle.move;
    for (let attempt = 0; attempt < safeFormats.length; attempt++) {
      const candidateFormat = safeFormats[(i + attempt) % safeFormats.length];
      const key = `${candidateFormat}:${move}:${slugify(angle.category)}`;
      if (!retiredSet.has(key)) {
        formatId = candidateFormat;
        break;
      }
    }

    const quoteShort = inputSource
      ? inputSource.content.slice(0, 72).replace(/\s+\S*$/, "")
      : "";
    const captionBank: Record<HookOpeningMove, string> = {
      relatability_pov: `Built for ${seg.slice(0, 28).toLowerCase()}`,
      proof_first: inputSource ? "Real buyer note" : "Side-by-side test",
      old_vs_new: `Old habit vs ${product.name}`,
      first_person_confession: "Week 2 honest check",
      question: product.objections[0]?.objection?.slice(0, 38) || `Worth switching?`,
      us_vs_them: `Why most miss this`,
      curiosity_gap: "The 1 detail I skipped",
      bold_claim: "14-day swap results",
      contrast_before_after: "Day 1 vs Day 14",
      countdown_gamified: "3-step test live",
      choice: "Keep old way or switch",
      false_assumption: "Rethink your routine",
      declaration_then_question: "Check this math first",
    };

    const spokenBank: Record<string, string> = {
      "Pain point": inputSource
        ? `A buyer sent us this line about ${product.name}: "${quoteShort}."`
        : `When ${problemSnippet.toLowerCase()}, my usual workaround kept falling short until I tested ${product.name}.`,
      "Outcome proof": `Look at what changed after I swapped in ${product.name} instead of my previous routine.`,
      Comparison: `I lined up my old option next to ${product.name} so you can see the difference in real time.`,
      Confession: `I put off buying ${product.name} for weeks because I assumed it worked like everything else in ${product.category || "this aisle"}.`,
      Objection: `Someone in the comments asked if ${product.name} actually holds up for ${seg.toLowerCase()}. Here is the real test.`,
      "Status quo": `Most ${seg.toLowerCase()} still settle for slow fixes. I wanted to see if ${diffSnippet.toLowerCase().replace(/\.$/, "")} held up.`,
    };

    const visualBank: Record<string, string> = {
      reaction_demo: `Tight handheld shot of creator reacting in natural daylight, then hard cut at 3.0s to hands opening and demoing ${product.name}.`,
      founder_story: `Founder sitting in workspace holding ${product.name} next to early notebook sketch, looking straight into lens.`,
      yapper: `Walking car/kitchen selfie framing with natural light; creator holds ${product.name} casually near chest at beat two.`,
      greenscreen_commentary: `Creator cutout in bottom-left over real screenshot of customer review card or product spec sheet.`,
      amateur_investigation: `Creator places ${product.name} next to a standard alternative on the kitchen counter with a simple timer.`,
      objection_faq: `Verbatim comment bubble placed inside y=220..520 safe zone while creator demonstrates the exact objection point.`,
    };

    const visualAction =
      visualBank[formatId] || `Handheld vertical shot of ${product.name} in real daily setting with immediate product motion.`;
    const spokenLine = spokenBank[angle.category] || `I tested ${product.name} for ${seg.toLowerCase()} to see if the hype holds up.`;
    const captionText = captionBank[move] || `${product.name} quick test`;
    const onRampScript = `For context, ${problemSnippet.toLowerCase()}. What stood out with ${product.name} is ${diffSnippet.replace(/\.$/, "")}.`;
    const fullScript = [
      `[0-3s HOOK] ${spokenLine}`,
      `[3-12s ON-RAMP] ${onRampScript}`,
      `[12-22s PROOF] Show close-up usage and reference: ${proofSnippet}.`,
      `[22-28s CTA] ${cta}`,
    ].join("\n");

    const storyboard: StoryboardBeat[] = [
      {
        timeRange: "0–3s",
        beat: "hook",
        visual: visualAction,
        spoken: spokenLine,
        caption: captionText,
        editorNote: "Static white bold caption with black stroke inside 720×1200 safe band. Native 1080×1920 H.264, sharp focus/light.",
      },
      {
        timeRange: "3–10s",
        beat: "on_ramp",
        visual: `Continue same setting; show the exact friction point before revealing ${product.name}.`,
        spoken: onRampScript,
        caption: "Exact friction point",
        editorNote: "Match on-ramp premise directly to the hook. No sudden brand-story jump.",
      },
      {
        timeRange: "10–20s",
        beat: "mechanism",
        visual: `Tight 0.5–1s B-roll cuts demonstrating ${product.name} in use.`,
        spoken: `Here is how ${diffSnippet.replace(/\.$/, "")} works in practice.`,
        caption: `${product.name} demo`,
        editorNote: "Keep cuts under 1s. Mute raw B-roll except intentional product sound.",
      },
      {
        timeRange: "20–26s",
        beat: "proof",
        visual: `Show product result, packaging details, or verified review screenshot.`,
        spoken: inputSource ? `One buyer summed it up as: "${quoteShort}."` : `Proof slot: ${proofSnippet}.`,
        caption: inputSource ? inputSource.sourceLabel : "Add verified proof",
        editorNote: "Never invent stats. Replace placeholder before paid spend.",
      },
      {
        timeRange: "26–30s",
        beat: "cta",
        visual: `Hold ${product.name} clearly in upper-middle safe zone with clean end frame.`,
        spoken: `If that sounds familiar, check out ${cta}.`,
        caption: cta,
        editorNote: "Fade music out over final 0.8s. Leave bottom 500px clear for platform UI.",
      },
    ];

    results.push(
      sanitizeDraftToHookInput({
        draft: {
          segment: seg,
          motivation: product.jtbd[i % Math.max(1, product.jtbd.length)] || problemSnippet,
          angleCategory: angle.category,
          formatId,
          openingMove: move,
          sourceQuote: inputSource ? `${inputSource.content} (${inputSource.sourceLabel})` : `Product profile: ${product.name}`,
          visualAction,
          spokenLine,
          captionText,
          onRampScript,
          fullScript,
          ctaLine: cta,
          testHypothesis: `Beats control on ${i % 2 === 0 ? "thumbstopRate" : "holdRate"} (+15% relative) among ${seg} using ${formatId} format.`,
          ftcDisclosure: formatId === "partnership_ad" ? "#ad · Paid creator partnership" : "#ad if creator is compensated",
          primaryMetric: i % 2 === 0 ? "thumbstopRate" : "holdRate",
          storyboard,
        },
        product,
        platform,
        parentHookId: null,
        generation: 1,
        mutationAxis: "none",
        mutationNote: "Gen 1 matrix seed (local grounded engine)",
        generatedBy: "local_heuristic",
        sourceRefId: inputSource?.id ?? null,
        evidenceTier: inputSource ? 2 : 6,
      })
    );
  }

  return { hooks: results, engine: "local_heuristic" };
}

async function generateWithGeminiFallback<T>(params: {
  runtime: ReturnType<typeof getClaudeRuntimeInfo>;
  run: (rt: ReturnType<typeof getClaudeRuntimeInfo>) => Promise<T>;
}): Promise<{ result: T; usedModelId: string }> {
  const candidates =
    params.runtime.provider === "google_gemini"
      ? Array.from(new Set([params.runtime.modelId, "gemini-3.5-flash"]))
      : [params.runtime.modelId];

  let lastErr: unknown;
  for (const modelId of candidates) {
    try {
      const rt = { ...params.runtime, modelId };
      const result = await params.run(rt);
      return { result, usedModelId: modelId };
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (candidates.length > 1 && modelId !== candidates[candidates.length - 1]) {
        console.warn(`Gemini model ${modelId} failed (${msg.slice(0, 120)}); retrying fallback...`);
        continue;
      }
    }
  }
  throw lastErr;
}

export async function generateHookBatch(params: {
  product: ProductProfile;
  inputs: GroundedInput[];
  learnings: LearningEntry[];
  discardedHooks: UgcHook[];
  count: number;
  platform: Platform;
  preferredFormats?: string[];
  modelId?: string;
}): Promise<{
  hooks: Omit<UgcHook, "id" | "createdAt" | "updatedAt">[];
  engine: AiEngineLabel;
}> {
  const runtime = getClaudeRuntimeInfo(params.modelId);
  const count = Math.min(Math.max(1, params.count), 8);

  if (!runtime.live) {
    return localGenerateHookDrafts({ ...params, count });
  }

  const allowedFormats = (params.preferredFormats?.length
    ? params.preferredFormats
    : CREATIVE_FORMATS.filter((f) => f.tier === "S" || f.tier === "A" || f.tier === "B").map((f) => f.id)
  ).filter((id) => id !== "fake_notes_app");

  try {
    const prompt = `${buildProductPromptBlock(params)}

Generate exactly ${count} DISTINCT UGC video hook concepts for ${params.platform}.
Maximize matrix diversity across different segments, motivations, formats (from: ${allowedFormats.join(", ")}), and opening moves (from: ${HOOK_OPENING_MOVES.map((m) => m.id).join(", ")}).
Provide 4-5 storyboard beats per hook totaling 15-35s inside 1080x1920 safe zone (y=220..1420).`;

    const { result, usedModelId } = await generateWithGeminiFallback({
      runtime,
      run: (rt) =>
        generateText({
          model: resolveModel(rt),
          system: SYSTEM_PROMPT,
          prompt,
          output: Output.object({ schema: HookBatchSchema }),
        }),
    });

    const hooks = result.output.hooks.slice(0, count).map((draft) =>
      sanitizeDraftToHookInput({
        draft,
        product: params.product,
        platform: params.platform,
        parentHookId: null,
        generation: 1,
        mutationAxis: "none",
        mutationNote: `Gen 1 batch generated by ${runtime.engine === "gemini" ? `Gemini (${usedModelId})` : `Claude (${usedModelId})`}`,
        generatedBy: runtime.engine,
        sourceRefId: null,
        evidenceTier: params.inputs.length > 0 ? 2 : 6,
      })
    );
    return { hooks, engine: runtime.engine };
  } catch (err) {
    console.warn(`${runtime.engine} generation failed, falling back to local grounded engine:`, err);
    return localGenerateHookDrafts({ ...params, count });
  }
}

export async function mutateWinningHook(params: {
  parent: UgcHook;
  product: ProductProfile;
  inputs: GroundedInput[];
  learnings: LearningEntry[];
  discardedHooks: UgcHook[];
  axis: MutationAxis;
  reason: string;
  modelId?: string;
}): Promise<{
  hook: Omit<UgcHook, "id" | "createdAt" | "updatedAt">;
  engine: AiEngineLabel;
}> {
  const { parent, product, axis, reason } = params;
  const effectiveAxis: MutationAxis = axis === "none" ? "opening_move" : axis;
  const runtime = getClaudeRuntimeInfo(params.modelId);

  if (runtime.live) {
    try {
      const prompt = `${buildProductPromptBlock(params)}

WINNING / SALVAGEABLE PARENT HOOK (Generation ${parent.generation}):
- Format: ${parent.formatId} | Segment: ${parent.segment} | Opening Move: ${parent.openingMove}
- Visual Action: ${parent.visualAction}
- Spoken Line: ${parent.spokenLine}
- Caption Text: ${parent.captionText}
- On-Ramp: ${parent.onRampScript}
- CTA: ${parent.ctaLine}

TASK: Generate EXACTLY 1 next-generation mutation (Gen ${parent.generation + 1}).
SINGLE-VARIABLE RULE: Mutate ONLY "${effectiveAxis}" while keeping the winning core promise, product facts, and segment locked.
Why we are mutating: ${reason}`;

      const { result } = await generateWithGeminiFallback({
        runtime,
        run: (rt) =>
          generateText({
            model: resolveModel(rt),
            system: SYSTEM_PROMPT,
            prompt,
            output: Output.object({ schema: z.object({ hook: HookDraftSchema }) }),
          }),
      });

      return {
        hook: sanitizeDraftToHookInput({
          draft: result.output.hook,
          product,
          platform: parent.platform,
          parentHookId: parent.id,
          generation: parent.generation + 1,
          mutationAxis: effectiveAxis,
          mutationNote: `Gen ${parent.generation + 1} mutated ${effectiveAxis} from ${parent.id}: ${reason}`,
          generatedBy: runtime.engine,
          sourceRefId: parent.sourceRefId,
          evidenceTier: 1,
        }),
        engine: runtime.engine,
      };
    } catch (err) {
      console.warn(`${runtime.engine} mutation failed, falling back to local heuristic:`, err);
    }
  }

  // Local deterministic single-variable mutation
  const altOpeningMoves: HookOpeningMove[] = [
    "proof_first",
    "old_vs_new",
    "first_person_confession",
    "question",
    "relatability_pov",
    "us_vs_them",
  ];
  const nextMove =
    effectiveAxis === "opening_move"
      ? altOpeningMoves.find((m) => m !== parent.openingMove) ?? "proof_first"
      : parent.openingMove;

  const altFormats = ["founder_story", "greenscreen_commentary", "reaction_demo", "yapper"];
  const nextFormat =
    effectiveAxis === "format"
      ? altFormats.find((f) => f !== parent.formatId) ?? "greenscreen_commentary"
      : parent.formatId;

  const mutatedVisual =
    effectiveAxis === "visual_action"
      ? `Close-up pattern-interrupt frame showing ${product.name} result first in natural window light, then pull back to creator reaction.`
      : parent.visualAction;

  const mutatedCaption =
    effectiveAxis === "caption_text" || effectiveAxis === "opening_move"
      ? `Gen ${parent.generation + 1}: ${product.name} ${parent.segment.split(" ")[0]} test`
      : parent.captionText;

  const mutatedSpoken =
    effectiveAxis === "spoken_line" || effectiveAxis === "opening_move"
      ? `Before you reorder your old option, look at the difference ${product.name} gave ${parent.segment.toLowerCase()}.`
      : parent.spokenLine;

  const mutatedOnRamp =
    effectiveAxis === "on_ramp"
      ? `Here is the direct follow-through on that opening shot: ${product.differentiators[0] || product.oneLiner}.`
      : parent.onRampScript;

  const cta = product.approvedCta.trim() || parent.ctaLine;
  const mutatedCta = effectiveAxis === "cta" && !product.approvedCta.trim() ? `See ${product.name} details` : cta;

  const fullScript = [
    `[0-3s HOOK] ${mutatedSpoken}`,
    `[3-12s ON-RAMP] ${mutatedOnRamp}`,
    `[12-22s BODY] Lock winning body proof from ${parent.id}.`,
    `[22-28s CTA] ${mutatedCta}`,
  ].join("\n");

  const updatedStoryboard: StoryboardBeat[] = parent.storyboard.length
    ? parent.storyboard.map((beat, idx) =>
        idx === 0
          ? { ...beat, visual: mutatedVisual, spoken: mutatedSpoken, caption: mutatedCaption }
          : idx === 1
            ? { ...beat, spoken: mutatedOnRamp }
            : beat
      )
    : [
        {
          timeRange: "0–3s",
          beat: "hook",
          visual: mutatedVisual,
          spoken: mutatedSpoken,
          caption: mutatedCaption,
          editorNote: `Mutated ${effectiveAxis} only (Gen ${parent.generation + 1}).`,
        },
        {
          timeRange: "3–12s",
          beat: "on_ramp",
          visual: `Direct continuation of opening shot with ${product.name}.`,
          spoken: mutatedOnRamp,
          caption: "Premise bridge",
          editorNote: "Keep rest of creative identical for clean A/B isolation.",
        },
      ];

  return {
    hook: sanitizeDraftToHookInput({
      draft: {
        segment: parent.segment,
        motivation: parent.motivation,
        angleCategory: parent.angleCategory,
        formatId: nextFormat,
        openingMove: nextMove,
        sourceQuote: parent.sourceQuote,
        visualAction: mutatedVisual,
        spokenLine: mutatedSpoken,
        captionText: mutatedCaption,
        onRampScript: mutatedOnRamp,
        fullScript,
        ctaLine: mutatedCta,
        testHypothesis: `Gen ${parent.generation + 1} (${effectiveAxis} mutation) beats parent ${parent.id} on ${parent.primaryMetric} (+10-20% relative) among ${parent.segment}.`,
        ftcDisclosure: parent.ftcDisclosure,
        primaryMetric:
          parent.primaryMetric === "holdRate" ||
          parent.primaryMetric === "ctr" ||
          parent.primaryMetric === "lpCvr"
            ? parent.primaryMetric
            : "thumbstopRate",
        storyboard: updatedStoryboard,
      },
      product,
      platform: parent.platform,
      parentHookId: parent.id,
      generation: parent.generation + 1,
      mutationAxis: effectiveAxis,
      mutationNote: `Gen ${parent.generation + 1} mutated ${effectiveAxis} from ${parent.id}: ${reason}`,
      generatedBy: "local_heuristic",
      sourceRefId: parent.sourceRefId,
      evidenceTier: 1,
    }),
    engine: "local_heuristic",
  };
}
