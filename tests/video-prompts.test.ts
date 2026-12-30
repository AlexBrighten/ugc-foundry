import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  generateVideoPromptBundle,
  type VideoPromptTarget,
} from "../src/lib/ai/video-prompts";
import { resetDbConnectionForTests } from "../src/lib/db";
import { createHook, createProduct } from "../src/lib/db/repository";
import { invokeMcpToolDirect } from "../src/lib/mcp/server-factory";
import type { UgcHook } from "../src/lib/types";

const sampleHook: UgcHook = {
  id: "hook_demo",
  productId: "prod_demo",
  parentHookId: null,
  generation: 1,
  mutationAxis: "none",
  mutationNote: "",
  status: "staged",
  platform: "tiktok",
  formatId: "reaction_demo",
  formatTier: "A",
  productionTier: "T1",
  evidenceTier: 2,
  segment: "Remote workers",
  motivation: "Stay focused past 3pm",
  angleCategory: "Pain point",
  openingMove: "relatability_pov",
  sourceRefId: null,
  sourceQuote: "My afternoon crash vanished",
  visualAction: "Creator sighs at laptop clock showing 3:02pm, then pours cold glass",
  spokenLine: "Three coffees deep and my focus still tanked.",
  captionText: "3pm slump swap",
  onRampScript: "Caffeine kept jittering without helping me hydrate.",
  fullScript: "Hook + on-ramp + demo + CTA",
  ctaLine: "Try starter kit",
  storyboard: [
    {
      timeRange: "0–3s",
      beat: "hook",
      visual: "Creator glances at 3:02pm clock and pushes coffee aside",
      spoken: "Three coffees deep and my focus still tanked.",
      caption: "3pm slump swap",
      editorNote: "",
    },
    {
      timeRange: "3–12s",
      beat: "mechanism",
      visual: "Close-up of packet dissolving cleanly in cold glass on desk",
      spoken: "Swapping in electrolytes changed my afternoon energy.",
      caption: "Zero-sugar dissolve",
      editorNote: "",
    },
  ],
  testHypothesis: "Lifts thumbstop +15%",
  ftcDisclosure: "#ad · Paid creator partnership",
  primaryMetric: "thumbstopRate",
  lintScore: 100,
  lintIssues: [],
  discardReason: null,
  failureStage: null,
  retiredPatternKey: null,
  generatedBy: "local_heuristic",
  createdAt: "2026-12-30T00:00:00Z",
  updatedAt: "2026-12-30T00:00:00Z",
};

const sampleProduct = {
  name: "ClearSip",
  category: "Hydration",
  oneLiner: "Zero-sugar afternoon electrolyte sticks.",
  targetAudience: "Remote workers",
};

test("generateVideoPromptBundle produces 1080x1920 9:16 prompts across all targets", () => {
  const targets: VideoPromptTarget[] = ["geelark_aigc", "kling", "seedance", "veo"];
  for (const target of targets) {
    const bundle = generateVideoPromptBundle({
      hook: sampleHook,
      product: sampleProduct,
      target,
      mode: "image_to_video",
    });
    assert.equal(bundle.aspectRatio, "9:16");
    assert.equal(bundle.resolution, "1080x1920");
    assert.equal(bundle.clips.length, 2);
    assert.equal(bundle.clips[0].clipDurationSec, 5);
    assert.equal(bundle.clips[1].clipDurationSec, 10);
    assert.ok(bundle.firstFrameImagePrompt.includes("1080x1920"));
    assert.ok(bundle.clips[0].prompt.includes("1080x1920"));
    assert.ok(bundle.clips[0].prompt.includes("Do NOT render any on-screen text"));
    assert.ok(bundle.clips[0].prompt.includes("Animate smoothly from the reference start frame"));
    assert.ok(bundle.markdown.includes("Clip 1"));
    assert.ok(bundle.markdown.includes("ClearSip"));
    assert.ok(bundle.negativePrompt.includes("720p"));
    assert.ok(bundle.negativePrompt.includes("garbled text"));
  }

  const t2v = generateVideoPromptBundle({
    hook: sampleHook,
    product: sampleProduct,
    target: "kling",
    mode: "text_to_video",
  });
  assert.ok(!t2v.clips[0].prompt.includes("Animate smoothly from the reference start frame"));
});

test("generate_video_prompts MCP tool works end-to-end", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ugc-prompts-test-"));
  process.env.UGC_DB_PATH = path.join(tmpDir, "test.db");
  resetDbConnectionForTests();

  try {
    const product = createProduct({
      name: "ClearSip",
      oneLiner: "Zero-sugar hydration sticks.",
      category: "Hydration",
    });
    const hook = createHook({
      productId: product.id,
      parentHookId: null,
      generation: 1,
      mutationAxis: "none",
      mutationNote: "",
      status: "draft",
      platform: "tiktok",
      formatId: "founder_story",
      formatTier: "S",
      productionTier: "T1",
      evidenceTier: 2,
      segment: "Remote workers",
      motivation: "Focus",
      angleCategory: "Story",
      openingMove: "first_person_confession",
      sourceRefId: null,
      sourceQuote: "",
      visualAction: "Founder holding packet at desk in daylight",
      spokenLine: "I built this after my fifth crash.",
      captionText: "Why I made ClearSip",
      onRampScript: "Afternoon dehydration felt like burnout.",
      fullScript: "Hook + story + CTA",
      ctaLine: "Try ClearSip",
      storyboard: [],
      testHypothesis: "Beats control",
      ftcDisclosure: "#ad",
      primaryMetric: "thumbstopRate",
      lintScore: 100,
      lintIssues: [],
      discardReason: null,
      failureStage: null,
      retiredPatternKey: null,
      generatedBy: "local_heuristic",
    });

    const res = await invokeMcpToolDirect("generate_video_prompts", {
      hookId: hook.id,
      target: "veo",
      mode: "text_to_video",
    });
    assert.equal(res.isError, false);
    const payload = res.payload as { target: string; clips: { prompt: string }[] };
    assert.equal(payload.target, "veo");
    assert.equal(payload.clips.length, 3); // fallback beats
    assert.ok(payload.clips[0].prompt.includes("Audio cue:"));
  } finally {
    resetDbConnectionForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    delete process.env.UGC_DB_PATH;
  }
});
