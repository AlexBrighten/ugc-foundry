import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  GeelarkApiError,
  buildGeelarkPublishPayload,
  listGeelarkPhones,
  mapGeelarkNumericStatus,
  queryGeelarkTasks,
  requestGeelarkUploadUrl,
} from "../src/lib/geelark/client";
import { evaluateProbeJson, hasMp4FtypHeader } from "../src/lib/geelark/media-check";
import { composeGeelarkCaption, publishHookToGeelark } from "../src/lib/geelark/publish-service";
import { resetDbConnectionForTests } from "../src/lib/db";
import {
  createHook,
  createProduct,
  updateAppSettings,
  upsertGeelarkProfile,
} from "../src/lib/db/repository";
import { invokeMcpToolDirect } from "../src/lib/mcp/server-factory";

test("mapGeelarkNumericStatus maps GeeLark status codes accurately", () => {
  assert.equal(mapGeelarkNumericStatus(1), "waiting");
  assert.equal(mapGeelarkNumericStatus(2), "executing");
  assert.equal(mapGeelarkNumericStatus(3), "succeeded");
  assert.equal(mapGeelarkNumericStatus(4), "failed");
  assert.equal(mapGeelarkNumericStatus(7), "canceled");
});

test("buildGeelarkPublishPayload routes TikTok and Instagram Reels properly", () => {
  const tt = buildGeelarkPublishPayload({
    platform: "tiktok",
    phoneId: "phone_1",
    name: "task-tt",
    scheduleAtUnix: 1741846843,
    caption: "Check this out",
    videoUrl: "https://example.com/v.mp4",
  });
  assert.equal(tt.endpointPath, "/open/v1/rpa/task/multiPlatformVideoDistribution");
  assert.equal(tt.body.tiktokTitle, "Check this out");
  assert.deepEqual(tt.body.video, ["https://example.com/v.mp4"]);

  const ig = buildGeelarkPublishPayload({
    platform: "instagram_reels",
    phoneId: "phone_2",
    name: "task-ig",
    scheduleAtUnix: 1741846843,
    caption: "Reels caption",
    videoUrl: "https://example.com/r.mp4",
  });
  assert.equal(ig.endpointPath, "/open/v1/rpa/task/instagramPubReelsVideo");
  assert.equal(ig.body.description, "Reels caption");
});

test("media-check validates ftyp MP4 header and ffprobe 1080x1920 constraints", () => {
  const fakeMp4 = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]);
  assert.equal(hasMp4FtypHeader(fakeMp4), true);
  assert.equal(hasMp4FtypHeader(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])), false);

  const good = evaluateProbeJson(
    {
      streams: [
        {
          codec_type: "video",
          codec_name: "h264",
          width: 1080,
          height: 1920,
          pix_fmt: "yuv420p",
          bit_rate: "10000000",
        },
      ],
      format: { duration: "24.5" },
    },
    18 * 1024 * 1024
  );
  assert.equal(good.ok, true);
  assert.equal(good.errors.length, 0);

  const bad = evaluateProbeJson(
    {
      streams: [
        {
          codec_type: "video",
          codec_name: "hevc",
          width: 720,
          height: 1280,
          pix_fmt: "yuv420p10le",
          bit_rate: "3000000",
        },
      ],
      format: { duration: "400" },
    },
    520 * 1024 * 1024
  );
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.length >= 4);
  assert.ok(bad.warnings.some((w) => w.includes("Bitrate")));
});

test("composeGeelarkCaption appends #ad without duplicating disclosure", () => {
  assert.equal(
    composeGeelarkCaption({ captionText: "Morning swap", ftcDisclosure: "#ad · Paid creator" }),
    "Morning swap\n\n#ad"
  );
  assert.equal(
    composeGeelarkCaption({ captionText: "Morning swap #ad", ftcDisclosure: "#ad · Paid creator" }),
    "Morning swap #ad"
  );
});

test("GeeLark client wraps phones, uploadUrl, task query, and auth errors via mocked fetch", async () => {
  const prevToken = process.env.GEELARK_API_TOKEN;
  const prevFetch = globalThis.fetch;
  process.env.GEELARK_API_TOKEN = "test-token";

  try {
    globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      const target = String(url);
      const headers = init?.headers as Record<string, string>;
      assert.equal(headers.Authorization, "Bearer test-token");
      assert.ok(headers.traceId && headers.traceId.length > 10);

      if (target.endsWith("/open/v1/phone/list")) {
        return new Response(
          JSON.stringify({
            traceId: "T1",
            code: 0,
            msg: "success",
            data: { total: 1, items: [{ id: "p_1", serialName: "Phone-A", proxy: { country: "US" } }] },
          }),
          { status: 200 }
        );
      }
      if (target.endsWith("/open/v1/upload/getUrl")) {
        return new Response(
          JSON.stringify({
            traceId: "T2",
            code: 0,
            msg: "success",
            data: { uploadUrl: "https://upload.test/signed", resourceUrl: "https://cdn.test/v.mp4" },
          }),
          { status: 200 }
        );
      }
      if (target.endsWith("/open/v1/task/query")) {
        return new Response(
          JSON.stringify({
            traceId: "T3",
            code: 0,
            msg: "success",
            data: { items: [{ id: "tk_1", status: 3 }] },
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ code: 40001, msg: "No API permission", traceId: "ERR1" }), {
        status: 403,
      });
    }) as typeof fetch;

    const phones = await listGeelarkPhones();
    assert.equal(phones.items[0].id, "p_1");
    assert.equal(phones.items[0].proxyRegion, "US");

    const up = await requestGeelarkUploadUrl("mp4");
    assert.equal(up.resourceUrl, "https://cdn.test/v.mp4");

    const qt = await queryGeelarkTasks(["tk_1"]);
    assert.equal(qt.items[0].status, "succeeded");

    // Verify 403 produces helpful Base/Pro hint
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ code: 40001, msg: "No API permission", traceId: "ERR2" }), {
        status: 403,
      })) as typeof fetch;
    await assert.rejects(
      () => listGeelarkPhones(),
      (err: unknown) => err instanceof GeelarkApiError && Boolean(err.hint?.includes("Base"))
    );
  } finally {
    globalThis.fetch = prevFetch;
    if (prevToken === undefined) delete process.env.GEELARK_API_TOKEN;
    else process.env.GEELARK_API_TOKEN = prevToken;
  }
});

test("GeeLark publish service + MCP tools enforce dryRun, approval, and kill switch", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ugc-geelark-test-"));
  process.env.UGC_DB_PATH = path.join(tmpDir, "test.db");
  const prevToken = process.env.GEELARK_API_TOKEN;
  const prevFetch = globalThis.fetch;
  process.env.GEELARK_API_TOKEN = "test-token";
  resetDbConnectionForTests();

  try {
    const product = createProduct({
      name: "GlowDrop",
      oneLiner: "Daily hydration serum.",
      aov: 42,
      targetCpa: 18,
    });
    const hook = createHook({
      productId: product.id,
      parentHookId: null,
      generation: 1,
      mutationAxis: "none",
      mutationNote: "",
      status: "winner",
      platform: "tiktok",
      formatId: "reaction_demo",
      formatTier: "A",
      productionTier: "T1",
      evidenceTier: 2,
      segment: "Skincare starters",
      motivation: "Simpler routine",
      angleCategory: "Proof",
      openingMove: "proof_first",
      sourceRefId: null,
      sourceQuote: "Quote",
      visualAction: "Apply 2 drops in morning light",
      spokenLine: "I stopped layering five bottles.",
      captionText: "1-step morning swap",
      onRampScript: "Bridge",
      fullScript: "Full script",
      ctaLine: "Try GlowDrop",
      storyboard: [],
      testHypothesis: "Beats control",
      ftcDisclosure: "#ad paid partnership",
      primaryMetric: "thumbstopRate",
      lintScore: 100,
      lintIssues: [],
      discardReason: null,
      failureStage: null,
      retiredPatternKey: null,
      generatedBy: "local_heuristic",
    });

    upsertGeelarkProfile({
      productId: product.id,
      platform: "tiktok",
      phoneId: "phone_99",
      phoneName: "TikTok Phone 99",
    });

    const dryRes = await publishHookToGeelark({
      productId: product.id,
      hookId: hook.id,
      videoUrl: "https://cdn.example.com/glow-1080p.mp4",
    });
    assert.equal(dryRes.task.dryRun, true);
    assert.equal(dryRes.task.status, "dry_run");
    assert.equal(dryRes.task.phoneId, "phone_99");

    // Live call blocked by approval guardrail when approved !== true
    await assert.rejects(
      () =>
        publishHookToGeelark({
          productId: product.id,
          hookId: hook.id,
          videoUrl: "https://cdn.example.com/glow-1080p.mp4",
          dryRun: false,
        }),
      /approval guardrail/i
    );

    // Live call blocked by kill switch even if approved === true
    updateAppSettings({ killSwitchActive: true });
    await assert.rejects(
      () =>
        publishHookToGeelark({
          productId: product.id,
          hookId: hook.id,
          videoUrl: "https://cdn.example.com/glow-1080p.mp4",
          dryRun: false,
          approved: true,
        }),
      /kill switch/i
    );

    updateAppSettings({ killSwitchActive: false });
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          traceId: "LIVE_TRACE",
          code: 0,
          msg: "success",
          data: { taskId: "tk_live_1" },
        }),
        { status: 200 }
      )) as typeof fetch;

    const liveRes = await invokeMcpToolDirect("publish_hook_to_geelark", {
      productId: product.id,
      hookId: hook.id,
      videoUrl: "https://cdn.example.com/glow-1080p.mp4",
      dryRun: false,
      approved: true,
    });
    assert.equal(liveRes.isError, false);
    const payload = liveRes.payload as { task: { taskId: string; status: string } };
    assert.equal(payload.task.taskId, "tk_live_1");
    assert.equal(payload.task.status, "waiting");

    const listed = await invokeMcpToolDirect("list_geelark_phones", { productId: product.id });
    assert.equal((listed.payload as { count: number }).count, 1);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevToken === undefined) delete process.env.GEELARK_API_TOKEN;
    else process.env.GEELARK_API_TOKEN = prevToken;
    resetDbConnectionForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    delete process.env.UGC_DB_PATH;
  }
});
