import type { FormatTier, HookOpeningMove, Platform } from "@/lib/types";

export interface CreativeFormatSpec {
  id: string;
  name: string;
  tier: FormatTier;
  funnelRole: "cold_scaler" | "supporting_cast" | "situational" | "skip";
  complexity: "Low" | "Med" | "High";
  idealLengthSec: string;
  structure: string;
  whenToUse: string;
  mechanics: string;
  requiresDisclosure?: boolean;
}

/**
 * Curated from marketingskills/skills/ad-creative/references/short-form-video-specs.md
 * and meta-creative-formats.md.
 */
export const CREATIVE_FORMATS: CreativeFormatSpec[] = [
  {
    id: "founder_story",
    name: "Founder Content",
    tier: "S",
    funnelRole: "cold_scaler",
    complexity: "Low",
    idealLengthSec: "25–60s",
    structure: "Hook (why you built it) → Attempt/Failure → Breakthrough → Proof → CTA",
    whenToUse: "Reliable first cold winner at any production level; strongest before proven ads exist.",
    mechanics: "Telling why you built the product auto-connects with same-problem buyers. Keep setting low-fi and real.",
  },
  {
    id: "partnership_ad",
    name: "Creator Partnership Ad",
    tier: "S",
    funnelRole: "cold_scaler",
    complexity: "Med",
    idealLengthSec: "20–45s",
    structure: "Native creator hook → Personal story/demo → Outcome → Soft handoff CTA",
    whenToUse: "Highest-leverage cold scaler on persona-based feeds. Deploy when rolling reach drops.",
    mechanics: "Whitelisted from creator handle to inherit their seed persona. Pair with low-fi story statics.",
    requiresDisclosure: true,
  },
  {
    id: "vsl_mini",
    name: "Mini VSL (Educate First)",
    tier: "S",
    funnelRole: "cold_scaler",
    complexity: "High",
    idealLengthSec: "45–90s",
    structure: "Problem hook → Mechanism (why it happens) → Solution + proof → Offer + CTA",
    whenToUse: "Products needing upfront education (wellness, skincare, routines, tools) before conversion.",
    mechanics: "Script quality carries the ad. Use open loops and mid-script factual turns to hold retention.",
  },
  {
    id: "reaction_demo",
    name: "Reaction + Demo (Hard Cut)",
    tier: "A",
    funnelRole: "cold_scaler",
    complexity: "Low",
    idealLengthSec: "9–15s",
    structure: "[0–3s] Creator reaction + inner-monologue caption → HARD CUT → Product demo + payoff",
    whenToUse: "Fast workhorse UGC format for B2C apps, consumables, and visual problem-solvers.",
    mechanics: "No transition between reaction and demo. Caption carries the hook; hard cut delivers the payoff.",
  },
  {
    id: "yapper",
    name: "Yapper (Walk/Car Story)",
    tier: "A",
    funnelRole: "cold_scaler",
    complexity: "Med",
    idealLengthSec: "20–60s",
    structure: "Strong personal take/story hook → Narrative tension → Product as the turn → CTA",
    whenToUse: "Cold scaling when paired with an expressive creator and lived-in setting (car, walk, kitchen).",
    mechanics: "No feature list. Product enters as the resolution to the story. Flat energy kills hold rate.",
  },
  {
    id: "amateur_investigation",
    name: "Amateur Investigation",
    tier: "A",
    funnelRole: "cold_scaler",
    complexity: "Med",
    idealLengthSec: "30–60s",
    structure: "Genuine question → Testing options on camera → Product surfaces as the finding",
    whenToUse: "Skeptical categories where comparison and scrutiny earn trust faster than claims.",
    mechanics: "Frame an honest investigation question. Real footage and receipt comparisons power retention.",
  },
  {
    id: "david_goliath",
    name: "David vs. Goliath",
    tier: "A",
    funnelRole: "cold_scaler",
    complexity: "Low",
    idealLengthSec: "20–45s",
    structure: "Name broken category default → Why it hurts buyers → How your product fights it",
    whenToUse: "When a concrete incumbent norm or overpriced habit frustrates your buyer.",
    mechanics: "Keep the antagonist real and specific. Root-for-you storytelling drives shares and saves.",
  },
  {
    id: "authority",
    name: "Credentialed Authority",
    tier: "A",
    funnelRole: "cold_scaler",
    complexity: "Med",
    idealLengthSec: "20–45s",
    structure: "Real credential cue → Domain explanation → Mechanism → Substantiated endorsement",
    whenToUse: "Trust-gated niches (skincare, supplements, health, personal finance).",
    mechanics: "Never fabricate credentials. Substantiate every claim and route regulated claims for review.",
    requiresDisclosure: true,
  },
  {
    id: "greenscreen_commentary",
    name: "Greenscreen Commentary",
    tier: "A",
    funnelRole: "cold_scaler",
    complexity: "Med",
    idealLengthSec: "20–45s",
    structure: "Creator cutout over real screenshot/review/chart → Educational breakdown → CTA",
    whenToUse: "Showing real proof, ingredients, comments, or pricing math while teaching.",
    mechanics: "Swap background imagery on every beat so the screen always illustrates the spoken point.",
  },
  {
    id: "no_yapping_split",
    name: "No-Yapping Split-Screen",
    tier: "B",
    funnelRole: "supporting_cast",
    complexity: "Low",
    idealLengthSec: "12–25s",
    structure: "Fullscreen hook → 50/50 split (action vs. result) → Step captions at seam",
    whenToUse: "Visual how-tos where silent showing outperforms talking.",
    mechanics: "Music-only, tight cuts, static captions placed at the split seam for sound-off scrollers.",
  },
  {
    id: "objection_faq",
    name: "Objection / Comment Reply",
    tier: "B",
    funnelRole: "supporting_cast",
    complexity: "Low",
    idealLengthSec: "15–30s",
    structure: "Verbatim comment sticker → Direct answer + demo proof → Offer reassurance",
    whenToUse: "Mid/low funnel retargeting built directly from top ad comments and support objections.",
    mechanics: "Use verbatim objections from your Grounded Inputs corpus. Convert warm skeptics fast.",
  },
  {
    id: "asmr_sensory",
    name: "ASMR Unboxing / Texture",
    tier: "C",
    funnelRole: "situational",
    complexity: "Med",
    idealLengthSec: "10–25s",
    structure: "Close-up sensory sound → Unboxing/application → Minimal caption payoff",
    whenToUse: "Tactile beauty, food, beverage, or pet products where sound/texture is the desire.",
    mechanics: "Clean native audio carries the clip; avoid heavy VO or crowded text overlays.",
  },
  {
    id: "fake_notes_app",
    name: "Notes-App Fake-Native (Discouraged)",
    tier: "F",
    funnelRole: "skip",
    complexity: "Low",
    idealLengthSec: "10–20s",
    structure: "Poses as an iPhone note or system alert to trick the viewer into stopping.",
    whenToUse: "Avoid. Included so the engine flags F-tier fake-native traps instead of scaling them.",
    mechanics: "Fails to qualify buyers and confuses platform delivery algorithms with clickbait stops.",
  },
];

export const FORMAT_BY_ID = new Map(CREATIVE_FORMATS.map((f) => [f.id, f]));

export interface OpeningMoveSpec {
  id: HookOpeningMove;
  label: string;
  shape: string;
  watchOut: string;
}

export const HOOK_OPENING_MOVES: OpeningMoveSpec[] = [
  { id: "curiosity_gap", label: "Curiosity gap", shape: "Withhold the noun behind the surprise", watchOut: "Must pay off inside 15s or CVR drops." },
  { id: "bold_claim", label: "Bold claim", shape: "Specific, falsifiable result statement", watchOut: "Substantiate immediately on screen." },
  { id: "first_person_confession", label: "First-person confession", shape: "Admit a specific habit done wrong", watchOut: "Include lived-in detail or it reads scripted." },
  { id: "contrast_before_after", label: "Contrast / before-after", shape: "Two honest states side by side", watchOut: "Keep visual transformation compliant and real." },
  { id: "relatability_pov", label: "Hyper-specific POV", shape: "Mirror an exact moment, time, or frustration", watchOut: "Generic POV is invisible; add concrete context." },
  { id: "question", label: "Buyer question", shape: "Exact phrasing buyers ask in search or comments", watchOut: "Pull verbatim from reviews/comments corpus." },
  { id: "countdown_gamified", label: "Countdown / timer", shape: "On-screen challenge promising an end payoff", watchOut: "Hold rate collapses if the ending cheats." },
  { id: "proof_first", label: "Proof-first", shape: "Lead with the receipt, result, or demo money-shot", watchOut: "Works best when proof speaks for itself." },
  { id: "choice", label: "Forced choice", shape: "Compare two options the buyer genuinely weighs", watchOut: "Both options must be realistic alternatives." },
  { id: "old_vs_new", label: "Old vs. new", shape: "Compare category habit against newer approach", watchOut: "Take a substantiated stance in the body." },
  { id: "us_vs_them", label: "Us vs. them", shape: "Contrast what most buyers do vs. better way", watchOut: "Name recognizable real behavior." },
  { id: "false_assumption", label: "False assumption", shape: "Challenge a tool or habit buyers think they need", watchOut: "Keep comparisons fair and legally compliant." },
  { id: "declaration_then_question", label: "Declaration + doubt", shape: "State accepted belief, then ask if it holds", watchOut: "Answer the doubt with concrete evidence." },
];

export const OPENING_MOVE_BY_ID = new Map(HOOK_OPENING_MOVES.map((m) => [m.id, m]));

export const PLATFORM_SPECS: Record<
  Platform,
  {
    label: string;
    aspect: string;
    captionRecommended: number;
    captionMax: number;
    headlineMax: number;
    idealSec: string;
    audioNote: string;
  }
> = {
  tiktok: {
    label: "TikTok",
    aspect: "9:16 (1080×1920)",
    captionRecommended: 80,
    captionMax: 100,
    headlineMax: 40,
    idealSec: "15–45s",
    audioNote: "Organic: skip baked music and attach trending sound in-app. Paid: bake music with 0.8s fade-out.",
  },
  instagram_reels: {
    label: "Instagram Reels",
    aspect: "9:16 (1080×1920)",
    captionRecommended: 125,
    captionMax: 2200,
    headlineMax: 40,
    idealSec: "15–30s",
    audioNote: "Keep all key text inside y=220..1420 (720×1200 safe band). Native voiceover + subtle music.",
  },
  meta_feed: {
    label: "Meta Feed (FB/IG)",
    aspect: "9:16 or 4:5",
    captionRecommended: 125,
    captionMax: 2200,
    headlineMax: 40,
    idealSec: "15–35s",
    audioNote: "Front-load the hook inside 125 visible chars. Always bake captions for sound-off autoplay.",
  },
  youtube_shorts: {
    label: "YouTube Shorts",
    aspect: "9:16 (1080×1920)",
    captionRecommended: 70,
    captionMax: 100,
    headlineMax: 100,
    idealSec: "25–60s",
    audioNote: "Searchable title framing works well. Keep caption text clear of bottom 500px title/channel rail.",
  },
};

export const SAFE_ZONE_9_16 = {
  width: 1080,
  height: 1920,
  top: 220,
  bottom: 500,
  left: 180,
  right: 180,
  safeWidth: 720,
  safeHeight: 1200,
} as const;

export const VIDEO_EXPORT_SPEC_1080P = {
  resolution: "1080x1920",
  width: 1080,
  height: 1920,
  aspectRatio: "9:16",
  container: "mp4",
  videoCodec: "H.264 (AVC High@L4.1)",
  pixelFormat: "yuv420p",
  colorSpace: "Rec. 709 (SDR)",
  fpsOptions: [30, 60] as const,
  bitrateMbps30fps: "8-12 Mbps (VBR, maxrate 15 Mbps)",
  bitrateMbps60fps: "12-15 Mbps (VBR, maxrate 18 Mbps)",
  audioCodec: "AAC-LC stereo, 48 kHz, 192 kbps",
  fastStart: true,
  geelarkMaxFileSizeMb: 500,
  geelarkMaxDurationSec: 360,
  geelarkLibraryRetentionDays: 30,
  clarityRules: [
    "Capture natively at 1080x1920 (or 4K downscaled to 1080x1920); never upscale 720p footage.",
    "Export once with +faststart; avoid messaging-app roundtrips or double re-encoding.",
    "Keep captions crisp white bold with dark stroke/box inside the 720x1200 safe band (y=220..1420).",
    "Use clean daylight or diffused key light, locked exposure/focus, and wipe camera lens before shooting.",
    "Normalize dialogue cleanly (~-14 LUFS integrated, true peak <= -1 dBTP) with zero clipping.",
  ],
} as const;

export function format1080pBriefBlock(): string {
  const s = VIDEO_EXPORT_SPEC_1080P;
  return [
    "## 1080p Clarity & Delivery Spec",
    `- **Resolution / Aspect:** ${s.width}×${s.height} (${s.aspectRatio}), ${s.container.toUpperCase()} (\`+faststart\`)`,
    `- **Video Codec / Color:** ${s.videoCodec}, \`${s.pixelFormat}\`, ${s.colorSpace}`,
    `- **Frame Rate & Bitrate:** 30 fps (${s.bitrateMbps30fps}) or 60 fps (${s.bitrateMbps60fps})`,
    `- **Audio:** ${s.audioCodec}`,
    `- **Safe Zone:** ${SAFE_ZONE_9_16.safeWidth}×${SAFE_ZONE_9_16.safeHeight} (\`y=${SAFE_ZONE_9_16.top}..${SAFE_ZONE_9_16.height - SAFE_ZONE_9_16.bottom}\`, \`x=${SAFE_ZONE_9_16.left}..${SAFE_ZONE_9_16.width - SAFE_ZONE_9_16.right}\`)`,
    `- **GeeLark Upload Ceiling:** <= ${s.geelarkMaxFileSizeMb} MB, <= ${s.geelarkMaxDurationSec / 60} min`,
    ...s.clarityRules.map((rule) => `- ${rule}`),
  ].join("\n");
}

export const EVIDENCE_TIERS: Record<number, { label: string; description: string }> = {
  1: { label: "Tier 1 — Own Account", description: "Converting ad or proven metric win with the same angle/segment" },
  2: { label: "Tier 2 — Verbatim Customer", description: "Recurring review, ad comment, or objection quote from corpus" },
  3: { label: "Tier 3 — Competitor 60d+", description: "Competitor creative running 60+ days (adapt angle, never copy)" },
  4: { label: "Tier 4 — Niche Organic", description: "Unpaid views/saves on the theme inside organic feeds" },
  5: { label: "Tier 5 — Cross-Niche", description: "Worked in an adjacent B2C category; test cheaply first" },
  6: { label: "Tier 6 — Hunch", description: "No external signal yet; low-fi T1/T2 test only" },
};
