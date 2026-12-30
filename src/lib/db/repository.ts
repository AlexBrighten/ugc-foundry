import { getDb } from "@/lib/db";
import type {
  AppSettings,
  ChangelogEntry,
  EvolutionRun,
  Experiment,
  ExperimentVariant,
  FailureStage,
  GeelarkProfile,
  GeelarkTask,
  GeelarkTaskStatus,
  GroundedInput,
  GroundedInputKind,
  HookStatus,
  LearningEntry,
  McpLogEntry,
  MetricSnapshot,
  Platform,
  ProductObjection,
  ProductProfile,
  ProductVoiceAttribute,
  UgcHook,
} from "@/lib/types";
import { slugify, todayIso, uid, PRODUCT_COLORS } from "@/lib/utils";
import { aggregateFunnelMetrics, iceScore, sampleSizePerVariant, estimatedDurationDays } from "@/lib/marketing/stats";

function parseJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== "string" || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function rowToProduct(r: Record<string, unknown>): ProductProfile {
  return {
    id: String(r.id),
    slug: String(r.slug),
    name: String(r.name),
    color: String(r.color ?? "#10b981"),
    oneLiner: String(r.one_liner ?? ""),
    description: String(r.description ?? ""),
    category: String(r.category ?? ""),
    productType: String(r.product_type ?? "B2C"),
    businessModel: String(r.business_model ?? ""),
    price: Number(r.price ?? 0),
    aov: Number(r.aov ?? 0),
    grossMarginPct: Number(r.gross_margin_pct ?? 70),
    targetCpa: Number(r.target_cpa ?? 0),
    hardFloorCpa: Number(r.hard_floor_cpa ?? 0),
    targetRoas: Number(r.target_roas ?? 2.5),
    hardFloorRoas: Number(r.hard_floor_roas ?? 1.5),
    monthlyBudget: Number(r.monthly_budget ?? 0),
    dailyBudget: Number(r.daily_budget ?? 0),
    primaryPlatform: (r.primary_platform as Platform) || "instagram_reels",
    landingPageUrl: String(r.landing_page_url ?? ""),
    approvedCta: String(r.approved_cta ?? ""),
    accountState: r.account_state === "scaling" ? "scaling" : "exploration",
    targetAudience: String(r.target_audience ?? ""),
    segments: parseJson<string[]>(r.segments_json, []),
    jtbd: parseJson<string[]>(r.jtbd_json, []),
    coreProblem: String(r.core_problem ?? ""),
    alternativesFallShort: parseJson<string[]>(r.alternatives_fall_short_json, []),
    emotionalTension: String(r.emotional_tension ?? ""),
    differentiators: parseJson<string[]>(r.differentiators_json, []),
    directCompetitors: parseJson<string[]>(r.direct_competitors_json, []),
    antiPersona: String(r.anti_persona ?? ""),
    objections: parseJson<ProductObjection[]>(r.objections_json, []),
    customerPhrasesUse: parseJson<string[]>(r.customer_phrases_use_json, []),
    wordsToAvoid: parseJson<string[]>(r.words_to_avoid_json, []),
    termsWeOwn: parseJson<string[]>(r.terms_we_own_json, []),
    voiceAttributes: parseJson<ProductVoiceAttribute[]>(r.voice_attributes_json, []),
    toneSocial: String(r.tone_social ?? ""),
    complianceNotes: String(r.compliance_notes ?? ""),
    proofPoints: parseJson<string[]>(r.proof_points_json, []),
    conversionAction: String(r.conversion_action ?? "purchase"),
    docVersion: Number(r.doc_version ?? 1),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function rowToInput(r: Record<string, unknown>): GroundedInput {
  return {
    id: String(r.id),
    productId: String(r.product_id),
    kind: r.kind as GroundedInputKind,
    sourceLabel: String(r.source_label ?? ""),
    content: String(r.content ?? ""),
    tags: parseJson<string[]>(r.tags_json, []),
    createdAt: String(r.created_at),
  };
}

function rowToHook(r: Record<string, unknown>): UgcHook {
  return {
    id: String(r.id),
    productId: String(r.product_id),
    parentHookId: r.parent_hook_id ? String(r.parent_hook_id) : null,
    generation: Number(r.generation ?? 1),
    mutationAxis: String(r.mutation_axis ?? "none") as UgcHook["mutationAxis"],
    mutationNote: String(r.mutation_note ?? ""),
    status: String(r.status ?? "draft") as HookStatus,
    platform: String(r.platform ?? "instagram_reels") as Platform,
    formatId: String(r.format_id ?? "reaction_demo"),
    formatTier: String(r.format_tier ?? "A") as UgcHook["formatTier"],
    productionTier: String(r.production_tier ?? "T2") as UgcHook["productionTier"],
    evidenceTier: Number(r.evidence_tier ?? 2),
    segment: String(r.segment ?? ""),
    motivation: String(r.motivation ?? ""),
    angleCategory: String(r.angle_category ?? ""),
    openingMove: String(r.opening_move ?? "relatability_pov") as UgcHook["openingMove"],
    sourceRefId: r.source_ref_id ? String(r.source_ref_id) : null,
    sourceQuote: String(r.source_quote ?? ""),
    visualAction: String(r.visual_action ?? ""),
    spokenLine: String(r.spoken_line ?? ""),
    captionText: String(r.caption_text ?? ""),
    onRampScript: String(r.on_ramp_script ?? ""),
    fullScript: String(r.full_script ?? ""),
    ctaLine: String(r.cta_line ?? ""),
    storyboard: parseJson(r.storyboard_json, []),
    testHypothesis: String(r.test_hypothesis ?? ""),
    ftcDisclosure: String(r.ftc_disclosure ?? ""),
    primaryMetric: String(r.primary_metric ?? "thumbstopRate"),
    lintScore: Number(r.lint_score ?? 100),
    lintIssues: parseJson(r.lint_issues_json, []),
    discardReason: r.discard_reason ? String(r.discard_reason) : null,
    failureStage: r.failure_stage ? (String(r.failure_stage) as FailureStage) : null,
    retiredPatternKey: r.retired_pattern_key ? String(r.retired_pattern_key) : null,
    generatedBy: (r.generated_by as UgcHook["generatedBy"]) || "local_heuristic",
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function rowToMetric(r: Record<string, unknown>): MetricSnapshot {
  return {
    id: String(r.id),
    productId: String(r.product_id),
    hookId: String(r.hook_id),
    windowStart: String(r.window_start),
    windowEnd: String(r.window_end),
    platform: String(r.platform ?? "instagram_reels") as Platform,
    spend: Number(r.spend ?? 0),
    impressions: Number(r.impressions ?? 0),
    reach: Number(r.reach ?? 0),
    views3s: Number(r.views_3s ?? 0),
    views15s: Number(r.views_15s ?? 0),
    clicks: Number(r.clicks ?? 0),
    landingViews: Number(r.landing_views ?? 0),
    addToCarts: Number(r.add_to_carts ?? 0),
    purchases: Number(r.purchases ?? 0),
    revenue: Number(r.revenue ?? 0),
    refunds: Number(r.refunds ?? 0),
    frequency: Number(r.frequency ?? 0),
    isSimulated: Boolean(r.is_simulated),
    notes: String(r.notes ?? ""),
    createdAt: String(r.created_at),
  };
}

function rowToExperiment(r: Record<string, unknown>): Experiment {
  return {
    id: String(r.id),
    productId: String(r.product_id),
    name: String(r.name),
    hypothesis: String(r.hypothesis),
    axisTested: String(r.axis_tested) as Experiment["axisTested"],
    primaryMetric: String(r.primary_metric) as Experiment["primaryMetric"],
    guardrailMetric: String(r.guardrail_metric ?? ""),
    baselineRate: Number(r.baseline_rate ?? 0.25),
    mdeRelative: Number(r.mde_relative ?? 0.2),
    alpha: Number(r.alpha ?? 0.05),
    power: Number(r.power ?? 0.8),
    requiredSamplePerVariant: Number(r.required_sample_per_variant ?? 0),
    dailyTraffic: Number(r.daily_traffic ?? 2000),
    exposureFraction: Number(r.exposure_fraction ?? 1),
    estimatedDays: Number(r.estimated_days ?? 14),
    iceImpact: Number(r.ice_impact ?? 7),
    iceConfidence: Number(r.ice_confidence ?? 6),
    iceEase: Number(r.ice_ease ?? 8),
    iceScore: Number(r.ice_score ?? 7),
    status: String(r.status) as Experiment["status"],
    winningVariantId: r.winning_variant_id ? String(r.winning_variant_id) : null,
    conclusionSummary: r.conclusion_summary ? String(r.conclusion_summary) : null,
    createdAt: String(r.created_at),
    concludedAt: r.concluded_at ? String(r.concluded_at) : null,
  };
}

// ---------------- Products ----------------

export function listProducts(): ProductProfile[] {
  const db = getDb();
  const rows = db.prepare(`SELECT * FROM products ORDER BY created_at ASC`).all();
  return rows.map(rowToProduct);
}

export function getProduct(idOrSlug: string): ProductProfile | null {
  const db = getDb();
  const row = db
    .prepare(`SELECT * FROM products WHERE id = ? OR slug = ? LIMIT 1`)
    .get(idOrSlug, idOrSlug);
  return row ? rowToProduct(row) : null;
}

export type CreateProductInput = Partial<
  Omit<ProductProfile, "id" | "slug" | "docVersion" | "createdAt" | "updatedAt">
> & {
  name: string;
  oneLiner: string;
  slug?: string;
};

export function createProduct(input: CreateProductInput): ProductProfile {
  const db = getDb();
  const existingCount = Number(
    (db.prepare(`SELECT COUNT(*) AS cnt FROM products`).get() as { cnt: number }).cnt ?? 0
  );
  const now = new Date().toISOString();
  const id = uid("prod");
  const baseSlug = slugify(input.slug || input.name) || id;
  let slug = baseSlug;
  let suffix = 2;
  while (db.prepare(`SELECT 1 FROM products WHERE slug = ?`).get(slug)) {
    slug = `${baseSlug}-${suffix++}`;
  }

  const aov = Number(input.aov ?? input.price ?? 0);
  const margin = Number(input.grossMarginPct ?? 70);
  const breakEvenCpa = aov > 0 ? aov * (margin / 100) : 0;
  const targetCpa = Number(input.targetCpa ?? (breakEvenCpa > 0 ? Number((breakEvenCpa * 0.65).toFixed(2)) : 30));
  const hardFloorCpa = Number(input.hardFloorCpa ?? (breakEvenCpa > 0 ? Number(breakEvenCpa.toFixed(2)) : targetCpa * 1.5));
  const targetRoas = Number(input.targetRoas ?? (targetCpa > 0 && aov > 0 ? Number((aov / targetCpa).toFixed(2)) : 2.5));
  const hardFloorRoas = Number(input.hardFloorRoas ?? (hardFloorCpa > 0 && aov > 0 ? Number((aov / hardFloorCpa).toFixed(2)) : 1.5));
  const monthlyBudget = Number(input.monthlyBudget ?? 0);
  const dailyBudget = Number(input.dailyBudget ?? (monthlyBudget > 0 ? Number((monthlyBudget / 30).toFixed(2)) : 0));

  const color = input.color || PRODUCT_COLORS[existingCount % PRODUCT_COLORS.length];

  db.prepare(`
    INSERT INTO products (
      id, slug, name, color, one_liner, description, category, product_type, business_model,
      price, aov, gross_margin_pct, target_cpa, hard_floor_cpa, target_roas, hard_floor_roas,
      monthly_budget, daily_budget, primary_platform, landing_page_url, approved_cta, account_state,
      target_audience, segments_json, jtbd_json, core_problem, alternatives_fall_short_json,
      emotional_tension, differentiators_json, direct_competitors_json, anti_persona, objections_json,
      customer_phrases_use_json, words_to_avoid_json, terms_we_own_json, voice_attributes_json,
      tone_social, compliance_notes, proof_points_json, conversion_action, doc_version, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `).run(
    id,
    slug,
    input.name.trim(),
    color,
    input.oneLiner.trim(),
    input.description ?? "",
    input.category ?? "",
    input.productType ?? "B2C",
    input.businessModel ?? "",
    Number(input.price ?? aov),
    aov,
    margin,
    targetCpa,
    hardFloorCpa,
    targetRoas,
    hardFloorRoas,
    monthlyBudget,
    dailyBudget,
    input.primaryPlatform ?? "instagram_reels",
    input.landingPageUrl ?? "",
    input.approvedCta ?? "",
    input.accountState ?? "exploration",
    input.targetAudience ?? "",
    JSON.stringify(input.segments ?? []),
    JSON.stringify(input.jtbd ?? []),
    input.coreProblem ?? "",
    JSON.stringify(input.alternativesFallShort ?? []),
    input.emotionalTension ?? "",
    JSON.stringify(input.differentiators ?? []),
    JSON.stringify(input.directCompetitors ?? []),
    input.antiPersona ?? "",
    JSON.stringify(input.objections ?? []),
    JSON.stringify(input.customerPhrasesUse ?? []),
    JSON.stringify(input.wordsToAvoid ?? []),
    JSON.stringify(input.termsWeOwn ?? []),
    JSON.stringify(input.voiceAttributes ?? []),
    input.toneSocial ?? "",
    input.complianceNotes ?? "",
    JSON.stringify(input.proofPoints ?? []),
    input.conversionAction ?? "purchase",
    now,
    now
  );

  db.prepare(`
    INSERT INTO changelog (id, product_id, doc_version, date, summary, created_at)
    VALUES (?, ?, 1, ?, ?, ?)
  `).run(uid("chg"), id, todayIso(), "Initial product marketing context created.", now);

  return getProduct(id)!;
}

export function updateProduct(
  id: string,
  patch: Partial<Omit<ProductProfile, "id" | "docVersion" | "createdAt" | "updatedAt">>,
  changeSummary = "Updated product profile."
): ProductProfile | null {
  const existing = getProduct(id);
  if (!existing) return null;
  const db = getDb();
  const nextVersion = existing.docVersion + 1;
  const now = new Date().toISOString();

  const merged: ProductProfile = {
    ...existing,
    ...patch,
    id: existing.id,
    slug: patch.slug ? slugify(patch.slug) || existing.slug : existing.slug,
    docVersion: nextVersion,
    updatedAt: now,
  };

  db.prepare(`
    UPDATE products SET
      slug = ?, name = ?, color = ?, one_liner = ?, description = ?, category = ?,
      product_type = ?, business_model = ?, price = ?, aov = ?, gross_margin_pct = ?,
      target_cpa = ?, hard_floor_cpa = ?, target_roas = ?, hard_floor_roas = ?,
      monthly_budget = ?, daily_budget = ?, primary_platform = ?, landing_page_url = ?,
      approved_cta = ?, account_state = ?, target_audience = ?, segments_json = ?,
      jtbd_json = ?, core_problem = ?, alternatives_fall_short_json = ?, emotional_tension = ?,
      differentiators_json = ?, direct_competitors_json = ?, anti_persona = ?, objections_json = ?,
      customer_phrases_use_json = ?, words_to_avoid_json = ?, terms_we_own_json = ?,
      voice_attributes_json = ?, tone_social = ?, compliance_notes = ?, proof_points_json = ?,
      conversion_action = ?, doc_version = ?, updated_at = ?
    WHERE id = ?
  `).run(
    merged.slug,
    merged.name,
    merged.color,
    merged.oneLiner,
    merged.description,
    merged.category,
    merged.productType,
    merged.businessModel,
    merged.price,
    merged.aov,
    merged.grossMarginPct,
    merged.targetCpa,
    merged.hardFloorCpa,
    merged.targetRoas,
    merged.hardFloorRoas,
    merged.monthlyBudget,
    merged.dailyBudget,
    merged.primaryPlatform,
    merged.landingPageUrl,
    merged.approvedCta,
    merged.accountState,
    merged.targetAudience,
    JSON.stringify(merged.segments),
    JSON.stringify(merged.jtbd),
    merged.coreProblem,
    JSON.stringify(merged.alternativesFallShort),
    merged.emotionalTension,
    JSON.stringify(merged.differentiators),
    JSON.stringify(merged.directCompetitors),
    merged.antiPersona,
    JSON.stringify(merged.objections),
    JSON.stringify(merged.customerPhrasesUse),
    JSON.stringify(merged.wordsToAvoid),
    JSON.stringify(merged.termsWeOwn),
    JSON.stringify(merged.voiceAttributes),
    merged.toneSocial,
    merged.complianceNotes,
    JSON.stringify(merged.proofPoints),
    merged.conversionAction,
    nextVersion,
    now,
    id
  );

  db.prepare(`
    INSERT INTO changelog (id, product_id, doc_version, date, summary, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(uid("chg"), id, nextVersion, todayIso(), changeSummary, now);

  return getProduct(id);
}

export function deleteProduct(id: string): boolean {
  const db = getDb();
  const res = db.prepare(`DELETE FROM products WHERE id = ?`).run(id);
  return Number(res.changes) > 0;
}

// ---------------- Grounded Inputs ----------------

export function listGroundedInputs(productId: string): GroundedInput[] {
  const db = getDb();
  return db
    .prepare(`SELECT * FROM grounded_inputs WHERE product_id = ? ORDER BY created_at DESC`)
    .all(productId)
    .map(rowToInput);
}

export function addGroundedInput(input: {
  productId: string;
  kind: GroundedInputKind;
  sourceLabel: string;
  content: string;
  tags?: string[];
}): GroundedInput {
  const db = getDb();
  const id = uid("inp");
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO grounded_inputs (id, product_id, kind, source_label, content, tags_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.productId,
    input.kind,
    input.sourceLabel.trim() || input.kind,
    input.content.trim(),
    JSON.stringify(input.tags ?? []),
    now
  );
  const row = db.prepare(`SELECT * FROM grounded_inputs WHERE id = ?`).get(id)!;
  return rowToInput(row);
}

export function deleteGroundedInput(id: string): boolean {
  const db = getDb();
  return Number(db.prepare(`DELETE FROM grounded_inputs WHERE id = ?`).run(id).changes) > 0;
}

// ---------------- Hooks ----------------

export function listHooks(productId: string, status?: HookStatus): UgcHook[] {
  const db = getDb();
  const rows = status
    ? db
        .prepare(`SELECT * FROM ugc_hooks WHERE product_id = ? AND status = ? ORDER BY created_at DESC`)
        .all(productId, status)
    : db
        .prepare(`SELECT * FROM ugc_hooks WHERE product_id = ? ORDER BY created_at DESC`)
        .all(productId);
  return rows.map(rowToHook);
}

export function getHook(id: string): UgcHook | null {
  const db = getDb();
  const row = db.prepare(`SELECT * FROM ugc_hooks WHERE id = ?`).get(id);
  return row ? rowToHook(row) : null;
}

export function createHook(
  input: Omit<UgcHook, "id" | "createdAt" | "updatedAt">
): UgcHook {
  const db = getDb();
  const id = uid("hook");
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO ugc_hooks (
      id, product_id, parent_hook_id, generation, mutation_axis, mutation_note,
      status, platform, format_id, format_tier, production_tier, evidence_tier,
      segment, motivation, angle_category, opening_move, source_ref_id, source_quote,
      visual_action, spoken_line, caption_text, on_ramp_script, full_script, cta_line,
      storyboard_json, test_hypothesis, ftc_disclosure, primary_metric, lint_score,
      lint_issues_json, discard_reason, failure_stage, retired_pattern_key, generated_by,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.productId,
    input.parentHookId,
    input.generation,
    input.mutationAxis,
    input.mutationNote,
    input.status,
    input.platform,
    input.formatId,
    input.formatTier,
    input.productionTier,
    input.evidenceTier,
    input.segment,
    input.motivation,
    input.angleCategory,
    input.openingMove,
    input.sourceRefId,
    input.sourceQuote,
    input.visualAction,
    input.spokenLine,
    input.captionText,
    input.onRampScript,
    input.fullScript,
    input.ctaLine,
    JSON.stringify(input.storyboard ?? []),
    input.testHypothesis,
    input.ftcDisclosure,
    input.primaryMetric,
    input.lintScore,
    JSON.stringify(input.lintIssues ?? []),
    input.discardReason,
    input.failureStage,
    input.retiredPatternKey,
    input.generatedBy,
    now,
    now
  );
  return getHook(id)!;
}

export function updateHookStatus(
  id: string,
  patch: {
    status?: HookStatus;
    discardReason?: string | null;
    failureStage?: FailureStage | null;
    retiredPatternKey?: string | null;
  }
): UgcHook | null {
  const existing = getHook(id);
  if (!existing) return null;
  const db = getDb();
  const now = new Date().toISOString();
  const status = patch.status ?? existing.status;
  const discardReason = patch.discardReason !== undefined ? patch.discardReason : existing.discardReason;
  const failureStage = patch.failureStage !== undefined ? patch.failureStage : existing.failureStage;
  const retiredKey =
    patch.retiredPatternKey !== undefined
      ? patch.retiredPatternKey
      : status === "discarded"
        ? `${existing.formatId}:${existing.openingMove}:${slugify(existing.angleCategory)}`
        : existing.retiredPatternKey;

  db.prepare(`
    UPDATE ugc_hooks
    SET status = ?, discard_reason = ?, failure_stage = ?, retired_pattern_key = ?, updated_at = ?
    WHERE id = ?
  `).run(status, discardReason, failureStage, retiredKey, now, id);

  return getHook(id);
}

export function deleteHook(id: string): boolean {
  const db = getDb();
  return Number(db.prepare(`DELETE FROM ugc_hooks WHERE id = ?`).run(id).changes) > 0;
}

export function listDiscardedPatterns(productId: string): string[] {
  const hooks = listHooks(productId, "discarded");
  const keys = new Set<string>();
  for (const h of hooks) {
    if (h.retiredPatternKey) keys.add(h.retiredPatternKey);
  }
  return [...keys];
}

// ---------------- Metric Snapshots ----------------

export function listMetricSnapshots(productId: string, hookId?: string): MetricSnapshot[] {
  const db = getDb();
  const rows = hookId
    ? db
        .prepare(`SELECT * FROM metric_snapshots WHERE product_id = ? AND hook_id = ? ORDER BY window_end DESC, created_at DESC`)
        .all(productId, hookId)
    : db
        .prepare(`SELECT * FROM metric_snapshots WHERE product_id = ? ORDER BY window_end DESC, created_at DESC`)
        .all(productId);
  return rows.map(rowToMetric);
}

export function addMetricSnapshot(
  input: Omit<MetricSnapshot, "id" | "createdAt">
): MetricSnapshot {
  const db = getDb();
  const id = uid("met");
  const now = new Date().toISOString();
  const frequency =
    input.frequency > 0
      ? input.frequency
      : input.reach > 0
        ? Number((input.impressions / input.reach).toFixed(2))
        : 1;

  db.prepare(`
    INSERT INTO metric_snapshots (
      id, product_id, hook_id, window_start, window_end, platform, spend, impressions,
      reach, views_3s, views_15s, clicks, landing_views, add_to_carts, purchases, revenue,
      refunds, frequency, is_simulated, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.productId,
    input.hookId,
    input.windowStart,
    input.windowEnd,
    input.platform,
    input.spend,
    input.impressions,
    input.reach,
    input.views3s,
    input.views15s,
    input.clicks,
    input.landingViews,
    input.addToCarts,
    input.purchases,
    input.revenue,
    input.refunds,
    frequency,
    input.isSimulated ? 1 : 0,
    input.notes ?? "",
    now
  );
  return rowToMetric(db.prepare(`SELECT * FROM metric_snapshots WHERE id = ?`).get(id)!);
}

export function clearSimulatedMetrics(productId: string): number {
  const db = getDb();
  return Number(
    db
      .prepare(`DELETE FROM metric_snapshots WHERE product_id = ? AND is_simulated = 1`)
      .run(productId).changes
  );
}

// ---------------- Experiments ----------------

export function listExperiments(productId: string): (Experiment & { variants: ExperimentVariant[] })[] {
  const db = getDb();
  const rows = db
    .prepare(`SELECT * FROM experiments WHERE product_id = ? ORDER BY created_at DESC`)
    .all(productId)
    .map(rowToExperiment);

  return rows.map((exp) => {
    const vars = db
      .prepare(`SELECT * FROM experiment_variants WHERE experiment_id = ? ORDER BY is_control DESC, id ASC`)
      .all(exp.id)
      .map((v) => ({
        id: String(v.id),
        experimentId: String(v.experiment_id),
        hookId: String(v.hook_id),
        label: String(v.label),
        isControl: Boolean(v.is_control),
        allocationPct: Number(v.allocation_pct ?? 50),
      }));
    return { ...exp, variants: vars };
  });
}

export function createExperiment(input: {
  productId: string;
  name: string;
  hypothesis: string;
  axisTested: Experiment["axisTested"];
  primaryMetric: Experiment["primaryMetric"];
  guardrailMetric?: string;
  baselineRate: number;
  mdeRelative: number;
  alpha?: number;
  power?: number;
  dailyTraffic: number;
  exposureFraction?: number;
  iceImpact: number;
  iceConfidence: number;
  iceEase: number;
  hookIds: string[];
}): Experiment & { variants: ExperimentVariant[] } {
  const db = getDb();
  const id = uid("exp");
  const now = new Date().toISOString();
  const numVariants = Math.max(2, input.hookIds.length);
  const reqPerArm = sampleSizePerVariant({
    baselineRate: input.baselineRate,
    mdeRelative: input.mdeRelative,
    alpha: input.alpha ?? 0.05,
    power: input.power ?? 0.8,
    numVariants,
  });
  const exposure = input.exposureFraction ?? 1;
  const estDays = estimatedDurationDays({
    samplePerVariant: reqPerArm,
    numVariants,
    dailyTraffic: input.dailyTraffic,
    exposureFraction: exposure,
  });
  const ice = iceScore(input.iceImpact, input.iceConfidence, input.iceEase);

  db.prepare(`
    INSERT INTO experiments (
      id, product_id, name, hypothesis, axis_tested, primary_metric, guardrail_metric,
      baseline_rate, mde_relative, alpha, power, required_sample_per_variant, daily_traffic,
      exposure_fraction, estimated_days, ice_impact, ice_confidence, ice_ease, ice_score,
      status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'running', ?)
  `).run(
    id,
    input.productId,
    input.name.trim(),
    input.hypothesis.trim(),
    input.axisTested,
    input.primaryMetric,
    input.guardrailMetric?.trim() || "CPA <= target CPA & refund rate flat",
    input.baselineRate,
    input.mdeRelative,
    input.alpha ?? 0.05,
    input.power ?? 0.8,
    reqPerArm,
    input.dailyTraffic,
    exposure,
    estDays,
    input.iceImpact,
    input.iceConfidence,
    input.iceEase,
    ice,
    now
  );

  const alloc = Number((100 / input.hookIds.length).toFixed(2));
  const insertVar = db.prepare(`
    INSERT INTO experiment_variants (id, experiment_id, hook_id, label, is_control, allocation_pct)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  input.hookIds.forEach((hookId, idx) => {
    const label = idx === 0 ? "Control (A)" : `Variant ${String.fromCharCode(65 + idx)}`;
    insertVar.run(uid("var"), id, hookId, label, idx === 0 ? 1 : 0, alloc);
    db.prepare(`UPDATE ugc_hooks SET status = 'testing', updated_at = ? WHERE id = ? AND status IN ('draft', 'staged')`).run(
      now,
      hookId
    );
  });

  return listExperiments(input.productId).find((e) => e.id === id)!;
}

export function concludeExperiment(input: {
  id: string;
  winningVariantId: string | null;
  conclusionSummary: string;
  promoteToPlaybook?: boolean;
}): Experiment | null {
  const db = getDb();
  const row = db.prepare(`SELECT * FROM experiments WHERE id = ?`).get(input.id);
  if (!row) return null;
  const exp = rowToExperiment(row);
  const now = new Date().toISOString();
  const status = input.promoteToPlaybook ? "promoted" : "concluded";

  db.prepare(`
    UPDATE experiments
    SET status = ?, winning_variant_id = ?, conclusion_summary = ?, concluded_at = ?
    WHERE id = ?
  `).run(status, input.winningVariantId, input.conclusionSummary, now, input.id);

  if (input.winningVariantId && input.promoteToPlaybook) {
    const vRow = db
      .prepare(`SELECT * FROM experiment_variants WHERE id = ?`)
      .get(input.winningVariantId);
    if (vRow) {
      updateHookStatus(String(vRow.hook_id), { status: "winner" });
    }
    addLearning({
      productId: exp.productId,
      learning: `Experiment "${exp.name}": ${input.conclusionSummary}`,
      evidence: `A/B test (${exp.primaryMetric}, required ${exp.requiredSamplePerVariant.toLocaleString()}/arm)`,
      appliesTo: `Axis: ${exp.axisTested}`,
      status: "active",
    });
  }

  return rowToExperiment(db.prepare(`SELECT * FROM experiments WHERE id = ?`).get(input.id)!);
}

// ---------------- Evolution Runs ----------------

export function listEvolutionRuns(productId: string): EvolutionRun[] {
  const db = getDb();
  return db
    .prepare(`SELECT * FROM evolution_runs WHERE product_id = ? ORDER BY created_at DESC LIMIT 30`)
    .all(productId)
    .map((r) => ({
      id: String(r.id),
      productId: String(r.product_id),
      mode: r.mode === "applied" ? "applied" : "dry_run",
      engine:
        r.engine === "claude"
          ? "claude"
          : r.engine === "gemini"
            ? "gemini"
            : "local_heuristic",
      evaluatedCount: Number(r.evaluated_count ?? 0),
      discardedHookIds: parseJson<string[]>(r.discarded_hook_ids_json, []),
      winnerHookIds: parseJson<string[]>(r.winner_hook_ids_json, []),
      createdHookIds: parseJson<string[]>(r.created_hook_ids_json, []),
      summary: String(r.summary ?? ""),
      details: parseJson<Record<string, unknown>>(r.details_json, {}),
      createdAt: String(r.created_at),
    }));
}

export function recordEvolutionRun(input: Omit<EvolutionRun, "id" | "createdAt">): EvolutionRun {
  const db = getDb();
  const id = uid("evo");
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO evolution_runs (
      id, product_id, mode, engine, evaluated_count, discarded_hook_ids_json,
      winner_hook_ids_json, created_hook_ids_json, summary, details_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.productId,
    input.mode,
    input.engine,
    input.evaluatedCount,
    JSON.stringify(input.discardedHookIds),
    JSON.stringify(input.winnerHookIds),
    JSON.stringify(input.createdHookIds),
    input.summary,
    JSON.stringify(input.details),
    now
  );
  return listEvolutionRuns(input.productId).find((r) => r.id === id)!;
}

// ---------------- Learnings & Changelog ----------------

export function listLearnings(productId: string): LearningEntry[] {
  const db = getDb();
  return db
    .prepare(`SELECT * FROM learnings WHERE product_id = ? ORDER BY created_at DESC`)
    .all(productId)
    .map((r) => ({
      id: String(r.id),
      productId: String(r.product_id),
      learning: String(r.learning),
      evidence: String(r.evidence),
      appliesTo: String(r.applies_to),
      status: String(r.status) as LearningEntry["status"],
      retireReason: r.retire_reason ? String(r.retire_reason) : null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }));
}

export function addLearning(input: {
  productId: string;
  learning: string;
  evidence: string;
  appliesTo?: string;
  status?: LearningEntry["status"];
}): LearningEntry {
  const db = getDb();
  const id = uid("lrn");
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO learnings (id, product_id, learning, evidence, applies_to, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.productId,
    input.learning.trim(),
    input.evidence.trim(),
    input.appliesTo?.trim() || "UGC & paid creative",
    input.status ?? "active",
    now,
    now
  );
  return listLearnings(input.productId).find((l) => l.id === id)!;
}

export function updateLearningStatus(
  id: string,
  status: LearningEntry["status"],
  retireReason?: string
): boolean {
  const db = getDb();
  const now = new Date().toISOString();
  const res = db
    .prepare(`UPDATE learnings SET status = ?, retire_reason = ?, updated_at = ? WHERE id = ?`)
    .run(status, retireReason ?? null, now, id);
  return Number(res.changes) > 0;
}

export function listChangelog(productId: string): ChangelogEntry[] {
  const db = getDb();
  return db
    .prepare(`SELECT * FROM changelog WHERE product_id = ? ORDER BY doc_version DESC, created_at DESC`)
    .all(productId)
    .map((r) => ({
      id: String(r.id),
      productId: String(r.product_id),
      docVersion: Number(r.doc_version),
      date: String(r.date),
      summary: String(r.summary),
      createdAt: String(r.created_at),
    }));
}

// ---------------- MCP Logs & Settings ----------------

export function logMcpCall(input: Omit<McpLogEntry, "id" | "createdAt">) {
  const db = getDb();
  db.prepare(`
    INSERT INTO mcp_logs (id, tool_name, transport, product_id, status, duration_ms, summary, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    uid("mcp"),
    input.toolName,
    input.transport,
    input.productId,
    input.status,
    Math.max(0, Math.round(input.durationMs)),
    input.summary.slice(0, 240),
    new Date().toISOString()
  );
}

export function listMcpLogs(limit = 40): McpLogEntry[] {
  const db = getDb();
  return db
    .prepare(`SELECT * FROM mcp_logs ORDER BY created_at DESC LIMIT ?`)
    .all(limit)
    .map((r) => ({
      id: String(r.id),
      toolName: String(r.tool_name),
      transport: String(r.transport) as McpLogEntry["transport"],
      productId: r.product_id ? String(r.product_id) : null,
      status: r.status === "error" ? "error" : "ok",
      durationMs: Number(r.duration_ms ?? 0),
      summary: String(r.summary ?? ""),
      createdAt: String(r.created_at),
    }));
}

export function getAppSettings(): AppSettings {
  const db = getDb();
  const r = db.prepare(`SELECT * FROM app_settings WHERE id = 1`).get()!;
  return {
    claudeModel: String(r.claude_model ?? "claude-sonnet-5-6"),
    killSwitchActive: Boolean(r.kill_switch_active),
    requireApprovalForTier2: Boolean(r.require_approval_for_tier2),
    minImpressionsToJudge: Number(r.min_impressions_to_judge ?? 1000),
    maxIterationsPerRun: Number(r.max_iterations_per_run ?? 3),
    updatedAt: String(r.updated_at),
  };
}

export function updateAppSettings(patch: Partial<Omit<AppSettings, "updatedAt">>): AppSettings {
  const cur = getAppSettings();
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE app_settings SET
      claude_model = ?,
      kill_switch_active = ?,
      require_approval_for_tier2 = ?,
      min_impressions_to_judge = ?,
      max_iterations_per_run = ?,
      updated_at = ?
    WHERE id = 1
  `).run(
    patch.claudeModel ?? cur.claudeModel,
    (patch.killSwitchActive ?? cur.killSwitchActive) ? 1 : 0,
    (patch.requireApprovalForTier2 ?? cur.requireApprovalForTier2) ? 1 : 0,
    patch.minImpressionsToJudge ?? cur.minImpressionsToJudge,
    patch.maxIterationsPerRun ?? cur.maxIterationsPerRun,
    now
  );
  return getAppSettings();
}

// ---------------- Overview & Export ----------------

export function getWorkspaceOverview() {
  const products = listProducts();
  const summaries = products.map((p) => {
    const hooks = listHooks(p.id);
    const metrics = listMetricSnapshots(p.id);
    const exps = listExperiments(p.id);
    const inputs = listGroundedInputs(p.id);
    const agg = aggregateFunnelMetrics(metrics);
    return {
      product: p,
      counts: {
        groundedInputs: inputs.length,
        totalHooks: hooks.length,
        activeHooks: hooks.filter((h) => h.status === "testing" || h.status === "staged").length,
        winners: hooks.filter((h) => h.status === "winner" || h.status === "scaled").length,
        discarded: hooks.filter((h) => h.status === "discarded").length,
        runningExperiments: exps.filter((e) => e.status === "running").length,
      },
      metrics: agg,
    };
  });
  return {
    productCount: products.length,
    summaries,
    settings: getAppSettings(),
    recentMcpLogs: listMcpLogs(10),
  };
}

/**
 * Generates a canonical marketingskills .agents/brands/<slug>/product-marketing.md export.
 */
export function exportProductMarketingMarkdown(productId: string): string | null {
  const p = getProduct(productId);
  if (!p) return null;
  const inputs = listGroundedInputs(p.id);
  const learnings = listLearnings(p.id);
  const changelog = listChangelog(p.id);

  const list = (items: string[]) => (items.length ? items.map((i) => `- ${i}`).join("\n") : "- [MISSING]");
  const reviews = inputs.filter((i) => i.kind === "review" || i.kind === "ad_comment");

  return `# Product Marketing Context — ${p.name}

**Document version:** v${p.docVersion}
**Last updated:** ${p.updatedAt.slice(0, 10)}
**Brand slug:** \`${p.slug}\`

## Product Overview
**One-liner:** ${p.oneLiner}
**What it does:** ${p.description || "[MISSING]"}
**Product category:** ${p.category || "[MISSING]"}
**Product type:** ${p.productType}
**Business model:** ${p.businessModel || "[MISSING]"} (Price: $${p.price.toFixed(2)}, AOV: $${p.aov.toFixed(2)}, Margin: ${p.grossMarginPct}%)

## Target Audience
**Primary audience:** ${p.targetAudience || "[MISSING]"}
**Segments:**
${list(p.segments)}
**Jobs to be done:**
${list(p.jtbd)}

## Problems & Pain Points
**Core problem:** ${p.coreProblem || "[MISSING]"}
**Why alternatives fall short:**
${list(p.alternativesFallShort)}
**Emotional tension:** ${p.emotionalTension || "[MISSING]"}

## Competitive Landscape
**Direct:** ${p.directCompetitors.length ? p.directCompetitors.join(", ") : "[MISSING]"}

## Differentiation
${list(p.differentiators)}

## Objections
| Objection | Response |
|---|---|
${p.objections.length ? p.objections.map((o) => `| ${o.objection} | ${o.response} |`).join("\n") : "| [MISSING] | [MISSING] |"}

**Anti-persona:** ${p.antiPersona || "[MISSING]"}

## Customer Language
**Verbatim phrases & inputs:**
${reviews.length ? reviews.slice(0, 15).map((r) => `- "${r.content}" (${r.sourceLabel})`).join("\n") : list(p.customerPhrasesUse)}
**Words to avoid:** ${p.wordsToAvoid.length ? p.wordsToAvoid.join(", ") : "[NONE]"}
**Terms we own:** ${p.termsWeOwn.length ? p.termsWeOwn.join(", ") : "[NONE]"}

## Brand Voice
**Social tone:** ${p.toneSocial || "[MISSING]"}
**Approved CTA:** ${p.approvedCta || "[MISSING]"}
**Compliance / FTC notes:** ${p.complianceNotes || "Disclose material connections (#ad / paid partnership) on creator content."}

## Proof Points
${list(p.proofPoints)}

## Paid Ads
**Target CPA / ROAS:** $${p.targetCpa.toFixed(2)} / ${p.targetRoas.toFixed(2)}×
**Hard floor:** $${p.hardFloorCpa.toFixed(2)} / ${p.hardFloorRoas.toFixed(2)}×
**Monthly budget:** $${p.monthlyBudget.toFixed(0)} (~$${p.dailyBudget.toFixed(0)}/day)
**Account state:** ${p.accountState}
**Primary platform:** ${p.primaryPlatform}
**Landing page:** ${p.landingPageUrl || "[MISSING]"}
**Conversion action:** ${p.conversionAction}
**Agent may:** read, compare, flag, draft, stage test hooks and experiments
**Agent may not (without approval):** change budgets or bids, publish live ads, delete records

## Learnings
| Date | Learning | Evidence | Applies to | Status |
|---|---|---|---|---|
${learnings.length ? learnings.map((l) => `| ${l.createdAt.slice(0, 10)} | ${l.learning} | ${l.evidence} | ${l.appliesTo} | ${l.status} |`).join("\n") : "| — | No learnings recorded yet | — | — | — |"}

## Changelog
${changelog.map((c) => `- v${c.docVersion} (${c.date}) — ${c.summary}`).join("\n")}
`;
}

// -------------------------
// GeeLark Profiles & Tasks
// -------------------------

function rowToGeelarkProfile(r: Record<string, unknown>): GeelarkProfile {
  return {
    id: String(r.id),
    productId: String(r.product_id),
    platform: String(r.platform ?? "instagram_reels") as Platform,
    phoneId: String(r.phone_id),
    phoneName: String(r.phone_name ?? ""),
    proxyRegion: String(r.proxy_region ?? ""),
    isActive: Boolean(r.is_active),
    lastSyncedAt: String(r.last_synced_at),
  };
}

function rowToGeelarkTask(r: Record<string, unknown>): GeelarkTask {
  return {
    id: String(r.id),
    productId: String(r.product_id),
    hookId: String(r.hook_id),
    phoneId: String(r.phone_id),
    platform: String(r.platform ?? "instagram_reels") as Platform,
    endpointPath: String(r.endpoint_path ?? ""),
    taskId: r.task_id ? String(r.task_id) : null,
    traceId: String(r.trace_id),
    resourceUrl: String(r.resource_url ?? ""),
    width: r.width === null || r.width === undefined ? null : Number(r.width),
    height: r.height === null || r.height === undefined ? null : Number(r.height),
    codec: r.codec ? String(r.codec) : null,
    fileSizeBytes:
      r.file_size_bytes === null || r.file_size_bytes === undefined
        ? null
        : Number(r.file_size_bytes),
    durationSec:
      r.duration_sec === null || r.duration_sec === undefined
        ? null
        : Number(r.duration_sec),
    caption: String(r.caption ?? ""),
    ftcDisclosure: String(r.ftc_disclosure ?? ""),
    scheduledAt: r.scheduled_at ? String(r.scheduled_at) : null,
    status: String(r.status ?? "draft") as GeelarkTaskStatus,
    dryRun: Boolean(r.dry_run),
    lastError: r.last_error ? String(r.last_error) : null,
    rawResponse: parseJson<Record<string, unknown>>(r.raw_response_json, {}),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

export function listGeelarkProfiles(productId?: string): GeelarkProfile[] {
  const db = getDb();
  const rows = productId
    ? (db
        .prepare("SELECT * FROM geelark_profiles WHERE product_id = ? ORDER BY last_synced_at DESC")
        .all(productId) as Record<string, unknown>[])
    : (db
        .prepare("SELECT * FROM geelark_profiles ORDER BY last_synced_at DESC")
        .all() as Record<string, unknown>[]);
  return rows.map(rowToGeelarkProfile);
}

export function upsertGeelarkProfile(input: {
  productId: string;
  platform: Platform;
  phoneId: string;
  phoneName?: string;
  proxyRegion?: string;
  isActive?: boolean;
}): GeelarkProfile {
  const db = getDb();
  const now = new Date().toISOString();
  const existing = db
    .prepare("SELECT id FROM geelark_profiles WHERE phone_id = ?")
    .get(input.phoneId) as Record<string, unknown> | undefined;
  const id = existing ? String(existing.id) : uid("glp");

  if (existing) {
    db.prepare(`
      UPDATE geelark_profiles
      SET product_id = ?, platform = ?, phone_name = ?, proxy_region = ?, is_active = ?, last_synced_at = ?
      WHERE phone_id = ?
    `).run(
      input.productId,
      input.platform,
      input.phoneName ?? "",
      input.proxyRegion ?? "",
      input.isActive === false ? 0 : 1,
      now,
      input.phoneId
    );
  } else {
    db.prepare(`
      INSERT INTO geelark_profiles (id, product_id, platform, phone_id, phone_name, proxy_region, is_active, last_synced_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      input.productId,
      input.platform,
      input.phoneId,
      input.phoneName ?? "",
      input.proxyRegion ?? "",
      input.isActive === false ? 0 : 1,
      now
    );
  }

  const row = db
    .prepare("SELECT * FROM geelark_profiles WHERE phone_id = ?")
    .get(input.phoneId) as Record<string, unknown>;
  return rowToGeelarkProfile(row);
}

export function deleteGeelarkProfile(phoneId: string): boolean {
  const db = getDb();
  const res = db.prepare("DELETE FROM geelark_profiles WHERE phone_id = ?").run(phoneId);
  return Number(res.changes ?? 0) > 0;
}

export function listGeelarkTasks(filters?: {
  productId?: string;
  hookId?: string;
  limit?: number;
}): GeelarkTask[] {
  const db = getDb();
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (filters?.productId) {
    where.push("product_id = ?");
    params.push(filters.productId);
  }
  if (filters?.hookId) {
    where.push("hook_id = ?");
    params.push(filters.hookId);
  }
  const limit = Math.min(Math.max(1, filters?.limit ?? 50), 200);
  const sql = `SELECT * FROM geelark_tasks${where.length ? ` WHERE ${where.join(" AND ")}` : ""} ORDER BY created_at DESC LIMIT ?`;
  params.push(limit);
  const rows = db.prepare(sql).all(...params) as Record<string, unknown>[];
  return rows.map(rowToGeelarkTask);
}

export function getGeelarkTaskByExternalId(taskId: string): GeelarkTask | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM geelark_tasks WHERE task_id = ?")
    .get(taskId) as Record<string, unknown> | undefined;
  return row ? rowToGeelarkTask(row) : null;
}

export function createGeelarkTask(input: {
  productId: string;
  hookId: string;
  phoneId: string;
  platform: Platform;
  endpointPath: string;
  taskId?: string | null;
  traceId: string;
  resourceUrl: string;
  width?: number | null;
  height?: number | null;
  codec?: string | null;
  fileSizeBytes?: number | null;
  durationSec?: number | null;
  caption: string;
  ftcDisclosure?: string;
  scheduledAt?: string | null;
  status: GeelarkTaskStatus;
  dryRun: boolean;
  lastError?: string | null;
  rawResponse?: Record<string, unknown>;
}): GeelarkTask {
  const db = getDb();
  const id = uid("glt");
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO geelark_tasks (
      id, product_id, hook_id, phone_id, platform, endpoint_path, task_id, trace_id,
      resource_url, width, height, codec, file_size_bytes, duration_sec,
      caption, ftc_disclosure, scheduled_at, status, dry_run, last_error,
      raw_response_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.productId,
    input.hookId,
    input.phoneId,
    input.platform,
    input.endpointPath,
    input.taskId ?? null,
    input.traceId,
    input.resourceUrl,
    input.width ?? null,
    input.height ?? null,
    input.codec ?? null,
    input.fileSizeBytes ?? null,
    input.durationSec ?? null,
    input.caption,
    input.ftcDisclosure ?? "",
    input.scheduledAt ?? null,
    input.status,
    input.dryRun ? 1 : 0,
    input.lastError ?? null,
    JSON.stringify(input.rawResponse ?? {}),
    now,
    now
  );
  const row = db
    .prepare("SELECT * FROM geelark_tasks WHERE id = ?")
    .get(id) as Record<string, unknown>;
  return rowToGeelarkTask(row);
}

export function updateGeelarkTask(
  id: string,
  patch: Partial<{
    taskId: string | null;
    status: GeelarkTaskStatus;
    lastError: string | null;
    resourceUrl: string;
    rawResponse: Record<string, unknown>;
  }>
): GeelarkTask | null {
  const db = getDb();
  const current = db
    .prepare("SELECT * FROM geelark_tasks WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;
  if (!current) return null;

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE geelark_tasks
    SET task_id = ?, status = ?, last_error = ?, resource_url = ?, raw_response_json = ?, updated_at = ?
    WHERE id = ?
  `).run(
    patch.taskId !== undefined ? patch.taskId : (current.task_id as string | null),
    patch.status ?? String(current.status),
    patch.lastError !== undefined ? patch.lastError : (current.last_error as string | null),
    patch.resourceUrl ?? String(current.resource_url ?? ""),
    patch.rawResponse !== undefined
      ? JSON.stringify(patch.rawResponse)
      : String(current.raw_response_json ?? "{}"),
    now,
    id
  );

  const row = db
    .prepare("SELECT * FROM geelark_tasks WHERE id = ?")
    .get(id) as Record<string, unknown>;
  return rowToGeelarkTask(row);
}
