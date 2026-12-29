import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  sampleSizePerVariant,
  twoProportionZTest,
  iceScore,
  aggregateFunnelMetrics,
  computeAdCountCeiling,
} from "../src/lib/marketing/stats";
import { lintHookComponents } from "../src/lib/marketing/ai-tells";
import { evaluateHookPerformance } from "../src/lib/marketing/decision-engine";
import { VIDEO_EXPORT_SPEC_1080P, format1080pBriefBlock } from "../src/lib/marketing/catalog";
import { resetDbConnectionForTests } from "../src/lib/db";
import {
  createProduct,
  createHook,
  addMetricSnapshot,
  addGroundedInput,
  exportProductMarketingMarkdown,
  listProducts,
} from "../src/lib/db/repository";

test("sampleSizePerVariant matches marketingskills reference ballpark", () => {
  // 5% baseline, 20% relative lift -> ~8,200/variant per ab-testing SKILL.md
  const n = sampleSizePerVariant({ baselineRate: 0.05, mdeRelative: 0.2, numVariants: 2 });
  assert.ok(n >= 7500 && n <= 8800, `Expected ~8200, got ${n}`);

  // Bonferroni adjustment increases required sample for 3 variants
  const n3 = sampleSizePerVariant({ baselineRate: 0.05, mdeRelative: 0.2, numVariants: 3 });
  assert.ok(n3 > n, `Expected 3-variant sample (${n3}) > 2-variant (${n})`);
});

test("twoProportionZTest distinguishes significant winner from low sample", () => {
  const low = twoProportionZTest({
    controlSuccesses: 2,
    controlTotal: 40,
    variantSuccesses: 6,
    variantTotal: 40,
  });
  assert.equal(low.verdict, "insufficient_sample");

  const win = twoProportionZTest({
    controlSuccesses: 50,
    controlTotal: 1000,
    variantSuccesses: 85,
    variantTotal: 1000,
  });
  assert.equal(win.verdict, "significant_winner");
  assert.ok(win.pValue < 0.05);
  assert.ok(win.ci95Low > 0);
});

test("iceScore and adCountCeiling compute accurately", () => {
  assert.equal(iceScore(9, 6, 9), 8);
  assert.equal(computeAdCountCeiling(1000, 500), 14);
});

test("lintHookComponents flags AI tells, duplication, and clean copy", () => {
  const bad = lintHookComponents({
    visualAction: "Shows product box on table",
    spokenLine: "Stop scrolling. It's not a serum, it's a game-changer — the result? Clear skin.",
    captionText: "It's not a serum, it's a game-changer",
    ctaLine: "Get started today",
    platform: "tiktok",
    bannedBrandWords: ["miracle"],
  });
  assert.equal(bad.passed, false);
  assert.ok(bad.issues.some((i) => i.rule.includes("Contrast reveal")));
  assert.ok(bad.issues.some((i) => i.rule.includes("Em dash")));
  assert.ok(bad.issues.some((i) => i.rule.includes("Hook slop")));
  assert.ok(bad.issues.some((i) => i.rule.includes("duplicate")));

  const good = lintHookComponents({
    visualAction: "Close-up of empty morning coffee mug next to bathroom counter timer at 7:05am",
    spokenLine: "I threw out three half-used tubes before testing one drop a night for 14 days.",
    captionText: "14-day tracker inside",
    ctaLine: "Try the 14-day kit",
    platform: "tiktok",
    approvedCta: "Try the 14-day kit",
  });
  assert.equal(good.passed, true);
  assert.equal(good.score, 100);
});

test("aggregateFunnelMetrics sums counts instead of averaging rates", () => {
  const agg = aggregateFunnelMetrics([
    {
      id: "m1",
      productId: "p1",
      hookId: "h1",
      windowStart: "2026-12-01",
      windowEnd: "2026-12-07",
      platform: "tiktok",
      spend: 100,
      impressions: 1000,
      reach: 500,
      views3s: 500,
      views15s: 200,
      clicks: 50,
      landingViews: 40,
      addToCarts: 10,
      purchases: 4,
      revenue: 240,
      refunds: 40,
      frequency: 2,
      isSimulated: false,
      notes: "",
      createdAt: "2026-12-08T00:00:00Z",
    },
    {
      id: "m2",
      productId: "p1",
      hookId: "h1",
      windowStart: "2026-12-08",
      windowEnd: "2026-12-14",
      platform: "tiktok",
      spend: 200,
      impressions: 9000,
      reach: 4500,
      views3s: 1500,
      views15s: 300,
      clicks: 150,
      landingViews: 120,
      addToCarts: 20,
      purchases: 6,
      revenue: 360,
      refunds: 0,
      frequency: 2,
      isSimulated: false,
      notes: "",
      createdAt: "2026-12-15T00:00:00Z",
    },
  ]);

  assert.equal(agg.impressions, 10000);
  assert.equal(agg.thumbstopRate, 0.2); // 2000 / 10000, NOT mean(0.5, 0.166)
  assert.equal(agg.netRevenue, 560);
  assert.equal(agg.cpa, 30);
  assert.equal(agg.rpv, 560 / 160);
});

test("SQLite repository + decision engine lifecycle works end-to-end", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ugc-foundry-test-"));
  process.env.UGC_DB_PATH = path.join(tmpDir, "test.db");
  resetDbConnectionForTests();

  try {
    assert.equal(listProducts().length, 0);

    const product = createProduct({
      name: "ClearSip Electrolytes",
      oneLiner: "Zero-sugar hydration sticks built for afternoon desk slumps.",
      aov: 48,
      grossMarginPct: 75,
      targetCpa: 20,
      hardFloorCpa: 32,
      targetRoas: 2.4,
      hardFloorRoas: 1.5,
      monthlyBudget: 9000,
      dailyBudget: 300,
      approvedCta: "Claim starter pack",
    });

    addGroundedInput({
      productId: product.id,
      kind: "review",
      sourceLabel: "Verified Buyer #12",
      content: "My 3pm headache stopped the second week I swapped afternoon coffee.",
    });

    const hook = createHook({
      productId: product.id,
      parentHookId: null,
      generation: 1,
      mutationAxis: "none",
      mutationNote: "",
      status: "testing",
      platform: "tiktok",
      formatId: "reaction_demo",
      formatTier: "A",
      productionTier: "T2",
      evidenceTier: 2,
      segment: "Remote workers",
      motivation: "Stop 3pm energy crash",
      angleCategory: "Pain point",
      openingMove: "relatability_pov",
      sourceRefId: null,
      sourceQuote: "My 3pm headache stopped the second week",
      visualAction: "Pouring stick into cold glass next to laptop clock at 3:02pm",
      spokenLine: "Three coffees deep and my head was still pounding until I tested this.",
      captionText: "3pm slump swap",
      onRampScript: "Turns out afternoon fog hits harder when you only drink caffeine.",
      fullScript: "Hook + on-ramp + dissolve shot + CTA",
      ctaLine: "Claim starter pack",
      storyboard: [],
      testHypothesis: "Beats control on thumbstop rate among remote workers",
      ftcDisclosure: "#ad paid creator partnership",
      primaryMetric: "thumbstopRate",
      lintScore: 100,
      lintIssues: [],
      discardReason: null,
      failureStage: null,
      retiredPatternKey: null,
      generatedBy: "local_heuristic",
    });

    // Under data gate -> WAIT
    const evalWait = evaluateHookPerformance({ hook, product, snapshots: [] });
    assert.equal(evalWait.action, "WAIT");

    // 3x CPA spend ($60+) with 0 purchases -> DISCARD
    const killSnap = addMetricSnapshot({
      productId: product.id,
      hookId: hook.id,
      windowStart: "2026-12-01",
      windowEnd: "2026-12-07",
      platform: "tiktok",
      spend: 75,
      impressions: 3500,
      reach: 2800,
      views3s: 600,
      views15s: 120,
      clicks: 25,
      landingViews: 20,
      addToCarts: 1,
      purchases: 0,
      revenue: 0,
      refunds: 0,
      frequency: 1.25,
      isSimulated: true,
      notes: "test",
    });
    const evalKill = evaluateHookPerformance({ hook, product, snapshots: [killSnap] });
    assert.equal(evalKill.action, "DISCARD");

    const md = exportProductMarketingMarkdown(product.id);
    assert.ok(md && md.includes("ClearSip Electrolytes") && md.includes("My 3pm headache stopped"));
  } finally {
    resetDbConnectionForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    delete process.env.UGC_DB_PATH;
  }
});

test("1080p delivery spec enforces vertical 1080x1920 clarity requirements", () => {
  assert.equal(VIDEO_EXPORT_SPEC_1080P.width, 1080);
  assert.equal(VIDEO_EXPORT_SPEC_1080P.height, 1920);
  assert.equal(VIDEO_EXPORT_SPEC_1080P.pixelFormat, "yuv420p");
  const block = format1080pBriefBlock();
  assert.ok(block.includes("1080×1920"));
  assert.ok(block.includes("H.264"));
  assert.ok(block.includes("720×1200"));
  assert.ok(block.includes("500 MB"));
});
