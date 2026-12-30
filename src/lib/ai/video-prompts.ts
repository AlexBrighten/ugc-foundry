import { FORMAT_BY_ID, SAFE_ZONE_9_16, VIDEO_EXPORT_SPEC_1080P } from "@/lib/marketing/catalog";
import type { ProductProfile, StoryboardBeat, UgcHook } from "@/lib/types";

export type VideoPromptTarget = "geelark_aigc" | "kling" | "seedance" | "veo";
export type VideoPromptMode = "text_to_video" | "image_to_video";

export interface VideoClipPrompt {
  index: number;
  beat: StoryboardBeat["beat"];
  timeRange: string;
  clipDurationSec: 5 | 10;
  cameraMovement: string;
  lightingStyle: string;
  prompt: string;
  negativePrompt: string;
  voiceoverLine: string;
  captionOverlay: string;
}

export interface VideoPromptBundle {
  hookId: string;
  productName: string;
  formatId: string;
  formatName: string;
  target: VideoPromptTarget;
  targetLabel: string;
  mode: VideoPromptMode;
  aspectRatio: "9:16";
  resolution: "1080x1920";
  firstFrameImagePrompt: string;
  globalStyleNote: string;
  negativePrompt: string;
  clips: VideoClipPrompt[];
  markdown: string;
}

export const VIDEO_PROMPT_TARGET_META: Record<
  VideoPromptTarget,
  { label: string; hint: string; supportsAudioHint: boolean; supportsNegative: boolean }
> = {
  geelark_aigc: {
    label: "GeeLark AIGC",
    hint: "Clean model-agnostic prompts for Seedance, Kling, Veo, or MiniMax inside GeeLark.",
    supportsAudioHint: true,
    supportsNegative: true,
  },
  kling: {
    label: "Kling AI",
    hint: "Structured Subject + Action + Environment + Camera + Lighting with explicit negative prompt.",
    supportsAudioHint: false,
    supportsNegative: true,
  },
  seedance: {
    label: "Seedance 2.0/2.5",
    hint: "Motion-forward framing with start/end frame continuity cues for smooth transitions.",
    supportsAudioHint: false,
    supportsNegative: true,
  },
  veo: {
    label: "Google Veo",
    hint: "Natural cinematic prose with explicit ambient/dialogue cues and clean vertical composition.",
    supportsAudioHint: true,
    supportsNegative: false,
  },
};

const FORMAT_LOOK: Record<
  string,
  { setting: string; cameraHook: string; cameraBody: string; lighting: string; vibe: string }
> = {
  founder_story: {
    setting: "authentic sunlit home office / studio desk with subtle depth of field",
    cameraHook: "static eye-level selfie tripod shot with subtle natural hand gesture",
    cameraBody: "medium close-up steady framing with gentle push-in on product reveal",
    lighting: "soft window key light from 45 degrees, natural skin tones, balanced SDR Rec.709",
    vibe: "grounded candid founder vlog, realistic texture, zero glossy commercial polish",
  },
  partnership_ad: {
    setting: "lived-in modern bedroom mirror or kitchen counter with tidy everyday props",
    cameraHook: "handheld front-camera vertical POV with slight organic micro-movement",
    cameraBody: "tight cut to over-the-shoulder product demo in crisp focus",
    lighting: "clean morning daylight, even facial exposure, crisp product highlights",
    vibe: "native creator recommendation, authentic skin and hair texture",
  },
  vsl_mini: {
    setting: "clean minimalist room or desk backdrop with uncluttered upper-middle frame",
    cameraHook: "chest-up locked tripod shot, crisp focus on eyes and upper torso",
    cameraBody: "alternating clean macro product B-roll and steady talking-head shots",
    lighting: "diffused softbox daylight look, neutral white balance, zero flicker",
    vibe: "clear educational short-form explainer, high readability",
  },
  reaction_demo: {
    setting: "bright everyday bathroom, desk, or kitchen counter in natural light",
    cameraHook: "tight handheld reaction close-up with fast expressive eye movement",
    cameraBody: "hard cut to crisp close-up of hands using the product in real time",
    lighting: "bright natural daylight, sharp edge detail, zero motion blur",
    vibe: "snappy native Reels/Shorts UGC, raw handheld realism",
  },
  yapper: {
    setting: "parked car interior in overcast daylight or bright neighborhood sidewalk",
    cameraHook: "arm's-length handheld selfie angle, energetic conversational posture",
    cameraBody: "slight framing shift as creator brings product into chest-height safe zone",
    lighting: "even natural outdoor/car window light, clean skin tones, low noise",
    vibe: "spontaneous creator storytime, natural facial expressions",
  },
  amateur_investigation: {
    setting: "kitchen counter side-by-side comparison surface in clean overhead light",
    cameraHook: "medium vertical shot showing creator presenting two options side by side",
    cameraBody: "top-down or 45-degree macro angle showing close comparison details",
    lighting: "bright neutral overhead + side window fill for accurate colors",
    vibe: "honest consumer test, documentary clarity, zero staged studio gloss",
  },
  david_goliath: {
    setting: "authentic workspace or household counter contrasting old bulky habit vs product",
    cameraHook: "punchy medium close-up with strong subject-background separation",
    cameraBody: "quick whip-pan reveal focusing sharply on the product solution",
    lighting: "high-clarity daylight, clean contrast, crisp textures",
    vibe: "sharp editorial creator take, authentic handheld feel",
  },
  authority: {
    setting: "tidy professional workspace / shelf backdrop with soft natural depth",
    cameraHook: "composed eye-level vertical medium close-up, steady tripod",
    cameraBody: "clean macro B-roll illustrating ingredient, interface, or mechanism",
    lighting: "soft balanced diffused light, neutral skin tones, crisp eye catchlight",
    vibe: "calm trustworthy expert breakdown, crisp documentary realism",
  },
  greenscreen_commentary: {
    setting: "clean neutral wall leaving wide unobstructed space behind subject for overlay",
    cameraHook: "creator framed lower-left third, pointing upward toward safe overlay zone",
    cameraBody: "steady lower-third presenter posture leaving center frame uncluttered",
    lighting: "even bright front light for clean subject edge separation",
    vibe: "native commentary clip designed for real review/screenshot background",
  },
  no_yapping_split: {
    setting: "minimal clean tabletop with high visual contrast around the product",
    cameraHook: "dynamic overhead close-up of action starting immediately on frame 1",
    cameraBody: "smooth steady close-up demonstrating clear visual before/after steps",
    lighting: "bright diffused daylight, sharp micro-contrast on textures",
    vibe: "silent tactile visual how-to, crisp ASMR-like framing",
  },
  objection_faq: {
    setting: "everyday home setting with empty upper band (y=220..520) for comment sticker",
    cameraHook: "eye-level creator centered slightly lower so top sticker band stays clean",
    cameraBody: "close-up product proof shot directly addressing the objection visually",
    lighting: "bright natural daylight, zero harsh backlight shadows",
    vibe: "direct honest comment reply, casual handheld authenticity",
  },
  asmr_sensory: {
    setting: "clean minimalist matte countertop, neutral tones highlighting product texture",
    cameraHook: "extreme macro close-up with shallow depth of field and crisp focus pull",
    cameraBody: "slow steady macro pan across packaging, pour, or texture application",
    lighting: "soft directional window light catching texture and sheen",
    vibe: "tactile sensory unboxing, sharp 1080p surface detail",
  },
};

const DEFAULT_LOOK = FORMAT_LOOK.reaction_demo;

const BASE_NEGATIVE_PROMPT = [
  "low resolution",
  "720p",
  "blurry",
  "soft focus",
  "compression artifacts",
  "heavy film grain",
  "motion smear",
  "overexposed HDR glow",
  "neon color cast",
  "warped hands",
  "extra fingers",
  "distorted face",
  "garbled text",
  "random subtitles",
  "watermarks",
  "fake UI overlays",
  "stock studio gloss",
  "plastic skin",
  "cropped product",
].join(", ");

function parseDurationSec(timeRange: string): 5 | 10 {
  const nums = timeRange.match(/\d+/g)?.map(Number) ?? [];
  if (nums.length >= 2) {
    const span = Math.max(1, nums[1] - nums[0]);
    return span <= 5 ? 5 : 10;
  }
  return 5;
}

function cleanSentence(text: string): string {
  return text.replace(/\s+/g, " ").trim().replace(/\.+$/, "");
}

function getFallbackBeats(hook: UgcHook): StoryboardBeat[] {
  if (hook.storyboard.length > 0) return hook.storyboard;
  return [
    {
      timeRange: "0–3s",
      beat: "hook",
      visual: hook.visualAction,
      spoken: hook.spokenLine,
      caption: hook.captionText,
      editorNote: "",
    },
    {
      timeRange: "3–10s",
      beat: "on_ramp",
      visual: `Continue same setting; show the everyday friction before introducing the product.`,
      spoken: hook.onRampScript,
      caption: "Exact friction point",
      editorNote: "",
    },
    {
      timeRange: "10–15s",
      beat: "cta",
      visual: `Hold product cleanly in upper-middle safe zone (${SAFE_ZONE_9_16.safeWidth}x${SAFE_ZONE_9_16.safeHeight}).`,
      spoken: hook.ctaLine,
      caption: hook.ctaLine,
      editorNote: "",
    },
  ];
}

function buildClipPrompt(params: {
  target: VideoPromptTarget;
  mode: VideoPromptMode;
  beat: StoryboardBeat;
  productName: string;
  look: (typeof FORMAT_LOOK)[string];
  camera: string;
  clipDurationSec: 5 | 10;
}): string {
  const visual = cleanSentence(params.beat.visual);
  const spoken = cleanSentence(params.beat.spoken);
  const safeBandNote =
    "Keep hero subject and product strictly inside the central 9:16 safe band (clear margins at top 12%, sides 16%, bottom 26% for native app UI and captions). Do NOT render any on-screen text, captions, or watermarks inside the generated pixels.";
  const techSuffix =
    "Native 1080x1920 vertical 9:16, crisp 1080p clarity, Rec.709 SDR natural color, sharp focus, authentic smartphone creator realism.";
  const i2vLead =
    params.mode === "image_to_video"
      ? "Animate smoothly from the reference start frame while preserving exact subject identity, clothing, setting, and product packaging. "
      : "";

  switch (params.target) {
    case "kling":
      return [
        `${i2vLead}Subject & Action: ${visual}.`,
        `Product: ${params.productName} kept sharp and legible.`,
        `Environment: ${params.look.setting}.`,
        `Camera: ${params.camera}, ${params.clipDurationSec}s shot, smooth real-time speed.`,
        `Lighting & Look: ${params.look.lighting}; ${params.look.vibe}.`,
        safeBandNote,
        techSuffix,
      ].join(" ");

    case "seedance":
      return [
        `${i2vLead}[${params.clipDurationSec}s vertical motion clip] ${visual}.`,
        `Maintain natural continuous motion, consistent hands and ${params.productName} geometry across start-to-end frames.`,
        `Setting: ${params.look.setting}. Camera: ${params.camera}. Lighting: ${params.look.lighting}.`,
        safeBandNote,
        techSuffix,
      ].join(" ");

    case "veo":
      return [
        `${i2vLead}A candid vertical 9:16 smartphone video shot in ${params.look.setting}.`,
        `Over ${params.clipDurationSec} seconds, ${visual.charAt(0).toLowerCase()}${visual.slice(1)}.`,
        `Captured with ${params.camera}, ${params.look.lighting}, ${params.look.vibe}.`,
        spoken
          ? `Audio cue: Natural close-mic creator voice saying "${spoken}" with quiet realistic room tone and zero music bloat.`
          : `Audio cue: Clean natural room tone and subtle product foley.`,
        safeBandNote,
        techSuffix,
      ].join(" ");

    case "geelark_aigc":
    default:
      return [
        `${i2vLead}Vertical 9:16 UGC (${params.clipDurationSec}s): ${visual}.`,
        `Product in focus: ${params.productName}.`,
        `Scene: ${params.look.setting}. Camera: ${params.camera}. Lighting: ${params.look.lighting}. Style: ${params.look.vibe}.`,
        spoken ? `Voiceover / lip-sync cue: "${spoken}".` : "",
        safeBandNote,
        techSuffix,
      ]
        .filter(Boolean)
        .join(" ");
  }
}

export function generateVideoPromptBundle(params: {
  hook: UgcHook;
  product: Pick<ProductProfile, "name" | "category" | "oneLiner" | "targetAudience">;
  target?: VideoPromptTarget;
  mode?: VideoPromptMode;
}): VideoPromptBundle {
  const target: VideoPromptTarget = params.target ?? "geelark_aigc";
  const mode: VideoPromptMode = params.mode ?? "image_to_video";
  const targetMeta = VIDEO_PROMPT_TARGET_META[target];
  const format = FORMAT_BY_ID.get(params.hook.formatId);
  const look = FORMAT_LOOK[params.hook.formatId] ?? DEFAULT_LOOK;
  const beats = getFallbackBeats(params.hook);

  const firstFrameImagePrompt = [
    `Photorealistic vertical 9:16 smartphone photo (1080x1920) for a native UGC ad featuring ${params.product.name} (${params.product.category || "B2C product"}).`,
    `Opening composition: ${cleanSentence(params.hook.visualAction)}.`,
    `Setting: ${look.setting}. Lighting: ${look.lighting}. Style: ${look.vibe}.`,
    `Keep subject face, hands, and ${params.product.name} centered inside the 720x1200 safe band (leave clean breathing room at top 220px, sides 180px, bottom 500px).`,
    `Sharp focus, natural skin texture, zero overlaid text, zero logos added, zero watermarks, Rec.709 SDR natural color.`,
  ].join(" ");

  const clips: VideoClipPrompt[] = beats.map((beat, index) => {
    const clipDurationSec = parseDurationSec(beat.timeRange);
    const camera = beat.beat === "hook" ? look.cameraHook : look.cameraBody;
    return {
      index: index + 1,
      beat: beat.beat,
      timeRange: beat.timeRange,
      clipDurationSec,
      cameraMovement: camera,
      lightingStyle: look.lighting,
      prompt: buildClipPrompt({
        target,
        mode,
        beat,
        productName: params.product.name,
        look,
        camera,
        clipDurationSec,
      }),
      negativePrompt: BASE_NEGATIVE_PROMPT,
      voiceoverLine: beat.spoken,
      captionOverlay: beat.caption || params.hook.captionText,
    };
  });

  const globalStyleNote = `${VIDEO_EXPORT_SPEC_1080P.resolution} (${VIDEO_EXPORT_SPEC_1080P.aspectRatio}) · ${VIDEO_EXPORT_SPEC_1080P.videoCodec} · ${VIDEO_EXPORT_SPEC_1080P.pixelFormat} · ${VIDEO_EXPORT_SPEC_1080P.colorSpace} · 30/60 fps · Overlay captions cleanly in editor inside y=220..1420 (never rely on AI video models to render text).`;

  const markdown = [
    `# AI Video Prompts — ${params.product.name} (Hook ${params.hook.id}, Gen ${params.hook.generation})`,
    `- **Target:** ${targetMeta.label} (\`${mode}\`)`,
    `- **Format:** ${format?.name ?? params.hook.formatId} (${params.hook.formatTier}-tier)`,
    `- **Output Spec:** ${globalStyleNote}`,
    `- **Hook Caption (overlay in editor):** ${params.hook.captionText}`,
    `- **Hook Spoken Line (VO / lip-sync):** "${params.hook.spokenLine}"`,
    `- **FTC Disclosure:** ${params.hook.ftcDisclosure}`,
    "",
    "## Reference First-Frame Image Prompt (Use for Image-to-Video consistency)",
    firstFrameImagePrompt,
    "",
    ...(targetMeta.supportsNegative
      ? ["## Negative Prompt (Apply to every clip)", BASE_NEGATIVE_PROMPT, ""]
      : []),
    "## Per-Beat Clip Prompts",
    ...clips.flatMap((c) => [
      `### Clip ${c.index} — ${c.timeRange} (${c.beat}, ${c.clipDurationSec}s)`,
      `- **Prompt:** ${c.prompt}`,
      `- **VO / Spoken:** "${c.voiceoverLine}"`,
      `- **Safe-Band Caption Overlay (add in editor):** ${c.captionOverlay}`,
      "",
    ]),
  ].join("\n");

  return {
    hookId: params.hook.id,
    productName: params.product.name,
    formatId: params.hook.formatId,
    formatName: format?.name ?? params.hook.formatId,
    target,
    targetLabel: targetMeta.label,
    mode,
    aspectRatio: "9:16",
    resolution: "1080x1920",
    firstFrameImagePrompt,
    globalStyleNote,
    negativePrompt: BASE_NEGATIVE_PROMPT,
    clips,
    markdown,
  };
}
