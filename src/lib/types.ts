export type Platform = "tiktok" | "instagram_reels" | "meta_feed" | "youtube_shorts";

export type FormatTier = "S" | "A" | "B" | "C" | "D" | "E" | "F";

export type ProductionTier = "T1" | "T2" | "T3";

export type AccountState = "exploration" | "scaling";

export type GroundedInputKind =
  | "review"
  | "ad_comment"
  | "winning_ad"
  | "organic_trend"
  | "objection"
  | "founder_note";

export type HookOpeningMove =
  | "curiosity_gap"
  | "bold_claim"
  | "first_person_confession"
  | "contrast_before_after"
  | "relatability_pov"
  | "question"
  | "countdown_gamified"
  | "proof_first"
  | "choice"
  | "old_vs_new"
  | "us_vs_them"
  | "false_assumption"
  | "declaration_then_question";

export type HookStatus =
  | "draft"
  | "staged"
  | "testing"
  | "winner"
  | "scaled"
  | "discarded";

export type MutationAxis =
  | "visual_action"
  | "spoken_line"
  | "caption_text"
  | "on_ramp"
  | "opening_move"
  | "format"
  | "cta"
  | "angle"
  | "none";

export type FailureStage =
  | "delivery"
  | "stop_visual"
  | "stay_onramp"
  | "click_offer"
  | "convert_lp"
  | "cost_efficiency"
  | "fatigue"
  | "manual";

export type DecisionAction =
  | "WAIT"
  | "DISCARD"
  | "FIX_VISUAL"
  | "FIX_ONRAMP"
  | "FIX_OFFER"
  | "FIX_LP"
  | "MONITOR"
  | "GRADUATE"
  | "FATIGUE_REFRESH"
  | "SCALE";

export interface ProductVoiceAttribute {
  attribute: string;
  means: string;
  doesntMean: string;
  exampleLine: string;
}

export interface ProductObjection {
  objection: string;
  response: string;
}

export interface ProductProfile {
  id: string;
  slug: string;
  name: string;
  color: string;
  oneLiner: string;
  description: string;
  category: string;
  productType: string;
  businessModel: string;
  price: number;
  aov: number;
  grossMarginPct: number;
  targetCpa: number;
  hardFloorCpa: number;
  targetRoas: number;
  hardFloorRoas: number;
  monthlyBudget: number;
  dailyBudget: number;
  primaryPlatform: Platform;
  landingPageUrl: string;
  approvedCta: string;
  accountState: AccountState;
  // Audience & positioning
  targetAudience: string;
  segments: string[];
  jtbd: string[];
  coreProblem: string;
  alternativesFallShort: string[];
  emotionalTension: string;
  differentiators: string[];
  directCompetitors: string[];
  antiPersona: string;
  objections: ProductObjection[];
  // Language & voice
  customerPhrasesUse: string[];
  wordsToAvoid: string[];
  termsWeOwn: string[];
  voiceAttributes: ProductVoiceAttribute[];
  toneSocial: string;
  complianceNotes: string;
  proofPoints: string[];
  conversionAction: string;
  // Versioning
  docVersion: number;
  createdAt: string;
  updatedAt: string;
}

export interface GroundedInput {
  id: string;
  productId: string;
  kind: GroundedInputKind;
  sourceLabel: string;
  content: string;
  tags: string[];
  createdAt: string;
}

export interface StoryboardBeat {
  timeRange: string;
  beat: "hook" | "on_ramp" | "agitate" | "mechanism" | "proof" | "cta";
  visual: string;
  spoken: string;
  caption: string;
  editorNote: string;
}

export interface LintIssue {
  severity: "ban" | "cap" | "spec" | "duplication";
  rule: string;
  excerpt: string;
  suggestion: string;
}

export interface LintReport {
  score: number;
  passed: boolean;
  issues: LintIssue[];
}

export interface UgcHook {
  id: string;
  productId: string;
  parentHookId: string | null;
  generation: number;
  mutationAxis: MutationAxis;
  mutationNote: string;
  status: HookStatus;
  platform: Platform;
  formatId: string;
  formatTier: FormatTier;
  productionTier: ProductionTier;
  evidenceTier: number;
  segment: string;
  motivation: string;
  angleCategory: string;
  openingMove: HookOpeningMove;
  sourceRefId: string | null;
  sourceQuote: string;
  // Three-component hook (no-duplication rule)
  visualAction: string;
  spokenLine: string;
  captionText: string;
  onRampScript: string;
  fullScript: string;
  ctaLine: string;
  storyboard: StoryboardBeat[];
  testHypothesis: string;
  ftcDisclosure: string;
  primaryMetric: string;
  lintScore: number;
  lintIssues: LintIssue[];
  // Lifecycle
  discardReason: string | null;
  failureStage: FailureStage | null;
  retiredPatternKey: string | null;
  generatedBy: "claude" | "gemini" | "local_heuristic" | "manual";
  createdAt: string;
  updatedAt: string;
}

export interface MetricSnapshot {
  id: string;
  productId: string;
  hookId: string;
  windowStart: string;
  windowEnd: string;
  platform: Platform;
  spend: number;
  impressions: number;
  reach: number;
  views3s: number;
  views15s: number;
  clicks: number;
  landingViews: number;
  addToCarts: number;
  purchases: number;
  revenue: number;
  refunds: number;
  frequency: number;
  isSimulated: boolean;
  notes: string;
  createdAt: string;
}

export interface FunnelMetrics {
  spend: number;
  impressions: number;
  reach: number;
  views3s: number;
  views15s: number;
  clicks: number;
  landingViews: number;
  addToCarts: number;
  purchases: number;
  netRevenue: number;
  frequency: number;
  cpm: number | null;
  cpc: number | null;
  thumbstopRate: number | null; // views3s / impressions
  holdRate: number | null; // views15s / views3s
  ctr: number | null; // clicks / impressions
  lpConnectRate: number | null; // landingViews / clicks
  atcRate: number | null; // addToCarts / landingViews
  lpCvr: number | null; // purchases / landingViews
  clickCvr: number | null; // purchases / clicks
  cpa: number | null; // spend / purchases
  roas: number | null; // netRevenue / spend
  rpv: number | null; // netRevenue / landingViews
  windowStart: string | null;
  windowEnd: string | null;
  hasSimulated: boolean;
  snapshotCount: number;
}

export interface HookEvaluation {
  hookId: string;
  action: DecisionAction;
  severity: "positive" | "neutral" | "warning" | "critical";
  headline: string;
  reason: string;
  failureStage: FailureStage | null;
  recommendedMutationAxis: MutationAxis;
  dataGateMet: boolean;
  compositeScore: number;
  metrics: FunnelMetrics;
  winningSignals: string[];
  weakSignals: string[];
}

export interface Experiment {
  id: string;
  productId: string;
  name: string;
  hypothesis: string;
  axisTested: MutationAxis;
  primaryMetric: "thumbstopRate" | "holdRate" | "ctr" | "lpCvr" | "clickCvr";
  guardrailMetric: string;
  baselineRate: number;
  mdeRelative: number;
  alpha: number;
  power: number;
  requiredSamplePerVariant: number;
  dailyTraffic: number;
  exposureFraction: number;
  estimatedDays: number;
  iceImpact: number;
  iceConfidence: number;
  iceEase: number;
  iceScore: number;
  status: "draft" | "running" | "concluded" | "promoted";
  winningVariantId: string | null;
  conclusionSummary: string | null;
  createdAt: string;
  concludedAt: string | null;
}

export interface ExperimentVariant {
  id: string;
  experimentId: string;
  hookId: string;
  label: string;
  isControl: boolean;
  allocationPct: number;
}

export interface EvolutionRun {
  id: string;
  productId: string;
  mode: "dry_run" | "applied";
  engine: "claude" | "gemini" | "local_heuristic";
  evaluatedCount: number;
  discardedHookIds: string[];
  winnerHookIds: string[];
  createdHookIds: string[];
  summary: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface LearningEntry {
  id: string;
  productId: string;
  learning: string;
  evidence: string;
  appliesTo: string;
  status: "active" | "watch" | "retired";
  retireReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChangelogEntry {
  id: string;
  productId: string;
  docVersion: number;
  date: string;
  summary: string;
  createdAt: string;
}

export interface McpLogEntry {
  id: string;
  toolName: string;
  transport: "stdio" | "http" | "ui";
  productId: string | null;
  status: "ok" | "error";
  durationMs: number;
  summary: string;
  createdAt: string;
}

export interface AppSettings {
  claudeModel: string;
  killSwitchActive: boolean;
  requireApprovalForTier2: boolean;
  minImpressionsToJudge: number;
  maxIterationsPerRun: number;
  updatedAt: string;
}

export type GeelarkTaskStatus =
  | "draft"
  | "dry_run"
  | "uploading"
  | "waiting"
  | "executing"
  | "succeeded"
  | "failed"
  | "canceled";

export interface GeelarkProfile {
  id: string;
  productId: string;
  platform: Platform;
  phoneId: string;
  phoneName: string;
  proxyRegion: string;
  isActive: boolean;
  lastSyncedAt: string;
}

export interface GeelarkTask {
  id: string;
  productId: string;
  hookId: string;
  phoneId: string;
  platform: Platform;
  endpointPath: string;
  taskId: string | null;
  traceId: string;
  resourceUrl: string;
  width: number | null;
  height: number | null;
  codec: string | null;
  fileSizeBytes: number | null;
  durationSec: number | null;
  caption: string;
  ftcDisclosure: string;
  scheduledAt: string | null;
  status: GeelarkTaskStatus;
  dryRun: boolean;
  lastError: string | null;
  rawResponse: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface GeelarkMediaCheck {
  ok: boolean;
  probed: boolean;
  width: number | null;
  height: number | null;
  codec: string | null;
  pixelFormat: string | null;
  durationSec: number | null;
  fileSizeBytes: number | null;
  bitrateMbps: number | null;
  errors: string[];
  warnings: string[];
}
