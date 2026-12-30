import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  addGroundedInput,
  addMetricSnapshot,
  createExperiment,
  createHook,
  createProduct,
  exportProductMarketingMarkdown,
  getAppSettings,
  getHook,
  getProduct,
  listExperiments,
  listGeelarkProfiles,
  listGeelarkTasks,
  listGroundedInputs,
  listHooks,
  listLearnings,
  listMetricSnapshots,
  listProducts,
  logMcpCall,
  updateGeelarkTask,
  updateProduct,
} from "@/lib/db/repository";
import { generateHookBatch } from "@/lib/ai/claude-engine";
import { aggregateFunnelMetrics, twoProportionZTest } from "@/lib/marketing/stats";
import { evaluateHookPerformance } from "@/lib/marketing/decision-engine";
import { buildEvolutionPlan, executeEvolutionCycle } from "@/lib/evolution";
import { FORMAT_BY_ID, format1080pBriefBlock } from "@/lib/marketing/catalog";
import { getGeelarkConfigStatus, queryGeelarkTasks } from "@/lib/geelark/client";
import { publishHookToGeelark } from "@/lib/geelark/publish-service";
import { generateVideoPromptBundle } from "@/lib/ai/video-prompts";

export interface McpToolMeta {
  name: string;
  tier: "read" | "tier1_draft" | "tier2_gated";
  description: string;
  sampleArgs: Record<string, unknown>;
}

export const MCP_TOOL_CATALOG: McpToolMeta[] = [
  {
    name: "list_products",
    tier: "read",
    description: "List all B2C product profiles with economics and hook counts.",
    sampleArgs: {},
  },
  {
    name: "get_product_context",
    tier: "read",
    description: "Return full product-marketing context, grounded inputs, learnings, and retired patterns.",
    sampleArgs: { productId: "prod_..." },
  },
  {
    name: "create_or_update_product",
    tier: "tier1_draft",
    description: "Create a new B2C product profile or update an existing one (bumps version & changelog).",
    sampleArgs: {
      name: "My B2C Product",
      oneLiner: "Short concrete positioning line",
      aov: 49,
      targetCpa: 22,
      primaryPlatform: "instagram_reels",
    },
  },
  {
    name: "add_grounded_input",
    tier: "tier1_draft",
    description: "Ingest verbatim customer review, ad comment, objection, or winning ad note.",
    sampleArgs: {
      productId: "prod_...",
      kind: "review",
      sourceLabel: "Verified Buyer",
      content: "Verbatim quote here...",
    },
  },
  {
    name: "generate_hook_matrix",
    tier: "tier1_draft",
    description: "Generate grounded 3-component UGC hooks (Visual + Spoken + Safe-Zone Caption), linted for AI tells and retired blocklist.",
    sampleArgs: { productId: "prod_...", count: 4, platform: "instagram_reels" },
  },
  {
    name: "generate_ugc_brief",
    tier: "read",
    description: "Format a hook into a production-ready 9:16 creator brief & storyboard.",
    sampleArgs: { hookId: "hook_..." },
  },
  {
    name: "generate_video_prompts",
    tier: "read",
    description: "Convert a hook and its storyboard into ready-to-paste 9:16 1080x1920 AI video prompts (GeeLark AIGC, Kling, Seedance, Veo) plus reference frame & negative prompts.",
    sampleArgs: { hookId: "hook_...", target: "geelark_aigc", mode: "image_to_video" },
  },
  {
    name: "record_metrics",
    tier: "tier1_draft",
    description: "Record closed-window funnel metrics (impressions, 3s, 15s, clicks, LP, sales, revenue).",
    sampleArgs: {
      productId: "prod_...",
      hookId: "hook_...",
      windowStart: "2026-12-15",
      windowEnd: "2026-12-29",
      spend: 120,
      impressions: 5000,
      views3s: 1600,
      views15s: 420,
      clicks: 90,
      landingViews: 78,
      purchases: 6,
      revenue: 294,
      isSimulated: false,
    },
  },
  {
    name: "get_funnel_diagnostics",
    tier: "read",
    description: "Compute matched-window funnel, hook leaderboard, and Stop/Stay/Click/LP diagnosis.",
    sampleArgs: { productId: "prod_..." },
  },
  {
    name: "create_experiment",
    tier: "tier1_draft",
    description: "Create an A/B/n experiment with ICE score and Bonferroni sample-size commitment.",
    sampleArgs: {
      productId: "prod_...",
      name: "Opening move test",
      hypothesis: "Because reviews highlight speed, proof-first lifts thumbstop +20%.",
      axisTested: "opening_move",
      primaryMetric: "thumbstopRate",
      baselineRate: 0.25,
      mdeRelative: 0.2,
      dailyTraffic: 2000,
      iceImpact: 8,
      iceConfidence: 7,
      iceEase: 8,
      hookIds: ["hook_a", "hook_b"],
    },
  },
  {
    name: "evaluate_experiment",
    tier: "read",
    description: "Run two-proportion z-test with Bonferroni alpha and 95% CIs on an experiment.",
    sampleArgs: { productId: "prod_...", experimentId: "exp_..." },
  },
  {
    name: "run_evolution_cycle",
    tier: "tier2_gated",
    description: "Evaluate hooks, discard losers into retired blocklist, promote winners, and generate Gen N+1 mutations. Defaults to dryRun=true.",
    sampleArgs: { productId: "prod_...", dryRun: true },
  },
  {
    name: "get_discard_log",
    tier: "read",
    description: "List discarded/retired hooks, their failure stage, and why they were killed.",
    sampleArgs: { productId: "prod_..." },
  },
  {
    name: "export_product_marketing_md",
    tier: "read",
    description: "Export canonical marketingskills .agents/brands/<slug>/product-marketing.md content.",
    sampleArgs: { productId: "prod_..." },
  },
  {
    name: "list_geelark_phones",
    tier: "read",
    description: "Return GeeLark configuration status and cloud phone mappings (never exposes API tokens).",
    sampleArgs: { productId: "prod_..." },
  },
  {
    name: "publish_hook_to_geelark",
    tier: "tier2_gated",
    description: "Preview (dryRun=true default) or schedule an approved hook + 1080x1920 video URL to a GeeLark cloud phone.",
    sampleArgs: {
      productId: "prod_...",
      hookId: "hook_...",
      videoUrl: "https://example.com/hook-1080p.mp4",
      dryRun: true,
    },
  },
  {
    name: "get_geelark_task_status",
    tier: "read",
    description: "List GeeLark publish tasks and optionally refresh active statuses via /open/v1/task/query.",
    sampleArgs: { productId: "prod_...", refresh: false },
  },
];

function okJson(payload: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(payload, null, 2) }],
  };
}

function errJson(message: string) {
  return {
    isError: true as const,
    content: [{ type: "text" as const, text: JSON.stringify({ error: message }) }],
  };
}

async function runLogged<T>(
  toolName: string,
  transport: "stdio" | "http" | "ui",
  productId: string | null,
  fn: () => Promise<{ payload: T; summary: string }>
) {
  const start = Date.now();
  try {
    const { payload, summary } = await fn();
    logMcpCall({
      toolName,
      transport,
      productId,
      status: "ok",
      durationMs: Date.now() - start,
      summary,
    });
    return okJson(payload);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logMcpCall({
      toolName,
      transport,
      productId,
      status: "error",
      durationMs: Date.now() - start,
      summary: msg,
    });
    return errJson(msg);
  }
}

export async function invokeMcpToolDirect(
  toolName: string,
  args: Record<string, unknown>,
  transport: "stdio" | "http" | "ui" = "ui"
): Promise<{ payload: unknown; isError?: boolean }> {
  const productId = typeof args.productId === "string" ? args.productId : null;
  const start = Date.now();

  const finish = (payload: unknown, summary: string, isError = false) => {
    logMcpCall({
      toolName,
      transport,
      productId,
      status: isError ? "error" : "ok",
      durationMs: Date.now() - start,
      summary,
    });
    return { payload, isError };
  };

  try {
    switch (toolName) {
      case "list_products": {
        const products = listProducts().map((p) => ({
          id: p.id,
          slug: p.slug,
          name: p.name,
          oneLiner: p.oneLiner,
          platform: p.primaryPlatform,
          targetCpa: p.targetCpa,
          targetRoas: p.targetRoas,
          hooks: listHooks(p.id).length,
          discarded: listHooks(p.id, "discarded").length,
        }));
        return finish({ count: products.length, products }, `Listed ${products.length} product(s).`);
      }
      case "get_product_context": {
        const p = getProduct(String(args.productId ?? ""));
        if (!p) return finish({ error: "Product not found" }, "Product not found", true);
        return finish(
          {
            product: p,
            groundedInputs: listGroundedInputs(p.id),
            learnings: listLearnings(p.id),
            retiredHooks: listHooks(p.id, "discarded").map((h) => ({
              id: h.id,
              caption: h.captionText,
              key: h.retiredPatternKey,
              failureStage: h.failureStage,
              reason: h.discardReason,
            })),
          },
          `Loaded context for ${p.name}`
        );
      }
      case "create_or_update_product": {
        if (typeof args.productId === "string" && args.productId) {
          const updated = updateProduct(
            args.productId,
            args as Partial<Parameters<typeof updateProduct>[1]>,
            "Updated via MCP tool."
          );
          if (!updated) return finish({ error: "Product not found" }, "Product not found", true);
          return finish({ product: updated }, `Updated ${updated.name} (v${updated.docVersion})`);
        }
        const name = String(args.name ?? "").trim();
        const oneLiner = String(args.oneLiner ?? "").trim();
        if (!name || !oneLiner) {
          return finish({ error: "name and oneLiner are required" }, "Missing fields", true);
        }
        const created = createProduct({
          name,
          oneLiner,
          category: typeof args.category === "string" ? args.category : undefined,
          aov: typeof args.aov === "number" ? args.aov : undefined,
          targetCpa: typeof args.targetCpa === "number" ? args.targetCpa : undefined,
          primaryPlatform: (args.primaryPlatform as never) || "instagram_reels",
          approvedCta: typeof args.approvedCta === "string" ? args.approvedCta : undefined,
        });
        return finish({ product: created }, `Created product ${created.name}`);
      }
      case "add_grounded_input": {
        const p = getProduct(String(args.productId ?? ""));
        if (!p) return finish({ error: "Product not found" }, "Product not found", true);
        const inp = addGroundedInput({
          productId: p.id,
          kind: (args.kind as never) || "review",
          sourceLabel: String(args.sourceLabel ?? "MCP input"),
          content: String(args.content ?? ""),
        });
        return finish({ input: inp }, `Added ${inp.kind} to ${p.name}`);
      }
      case "generate_hook_matrix": {
        const p = getProduct(String(args.productId ?? ""));
        if (!p) return finish({ error: "Product not found" }, "Product not found", true);
        const settings = getAppSettings();
        const { hooks: drafts, engine } = await generateHookBatch({
          product: p,
          inputs: listGroundedInputs(p.id),
          learnings: listLearnings(p.id),
          discardedHooks: listHooks(p.id, "discarded"),
          count: Number(args.count ?? 4),
          platform: (args.platform as never) || p.primaryPlatform,
          modelId: settings.claudeModel,
        });
        const created = drafts.map((d) => createHook(d));
        return finish(
          { engine, createdCount: created.length, hooks: created },
          `Generated ${created.length} hooks via ${engine} for ${p.name}`
        );
      }
      case "generate_ugc_brief": {
        const hook = getHook(String(args.hookId ?? ""));
        if (!hook) return finish({ error: "Hook not found" }, "Hook not found", true);
        const p = getProduct(hook.productId);
        const fmt = FORMAT_BY_ID.get(hook.formatId);
        const markdown = [
          `# UGC Brief — ${p?.name ?? hook.productId} (Gen ${hook.generation})`,
          `- **Format:** ${fmt?.name ?? hook.formatId} (${hook.formatTier}-tier)`,
          `- **Platform:** ${hook.platform} (1080×1920, safe band 720×1200 y=220..1420)`,
          `- **FTC Disclosure:** ${hook.ftcDisclosure}`,
          `- **Visual (0–3s):** ${hook.visualAction}`,
          `- **Spoken (0–3s):** "${hook.spokenLine}"`,
          `- **Caption (safe band):** ${hook.captionText}`,
          `- **On-Ramp (3–15s):** ${hook.onRampScript}`,
          `- **CTA:** ${hook.ctaLine}`,
          `- **Hypothesis:** ${hook.testHypothesis}`,
          "",
          "## Beat Sheet",
          ...hook.storyboard.map(
            (b) => `- **${b.timeRange} (${b.beat}):** ${b.visual} | VO: "${b.spoken}" | Cap: "${b.caption}"`
          ),
          "",
          format1080pBriefBlock(),
        ].join("\n");
        return finish({ hookId: hook.id, markdown }, `Formatted UGC brief for ${hook.id}`);
      }
      case "generate_video_prompts": {
        const hook = getHook(String(args.hookId ?? ""));
        if (!hook) return finish({ error: "Hook not found" }, "Hook not found", true);
        const p = getProduct(hook.productId);
        if (!p) return finish({ error: "Product not found" }, "Product not found", true);
        const bundle = generateVideoPromptBundle({
          hook,
          product: p,
          target: (args.target as never) || "geelark_aigc",
          mode: (args.mode as never) || "image_to_video",
        });
        return finish(
          bundle,
          `Generated ${bundle.clips.length} ${bundle.targetLabel} video prompt(s) for ${hook.id}`
        );
      }
      case "record_metrics": {
        const p = getProduct(String(args.productId ?? ""));
        const hook = getHook(String(args.hookId ?? ""));
        if (!p || !hook) return finish({ error: "Product or hook not found" }, "Missing entity", true);
        const snap = addMetricSnapshot({
          productId: p.id,
          hookId: hook.id,
          windowStart: String(args.windowStart ?? new Date().toISOString().slice(0, 10)),
          windowEnd: String(args.windowEnd ?? new Date().toISOString().slice(0, 10)),
          platform: (args.platform as never) || hook.platform,
          spend: Number(args.spend ?? 0),
          impressions: Number(args.impressions ?? 0),
          reach: Number(args.reach ?? Math.max(1, Math.round(Number(args.impressions ?? 0) / 1.4))),
          views3s: Number(args.views3s ?? 0),
          views15s: Number(args.views15s ?? 0),
          clicks: Number(args.clicks ?? 0),
          landingViews: Number(args.landingViews ?? 0),
          addToCarts: Number(args.addToCarts ?? 0),
          purchases: Number(args.purchases ?? 0),
          revenue: Number(args.revenue ?? 0),
          refunds: Number(args.refunds ?? 0),
          frequency: Number(args.frequency ?? 0),
          isSimulated: Boolean(args.isSimulated ?? false),
          notes: typeof args.notes === "string" ? args.notes : "Recorded via MCP",
        });
        return finish({ snapshot: snap }, `Recorded metrics for ${hook.id}`);
      }
      case "get_funnel_diagnostics": {
        const p = getProduct(String(args.productId ?? ""));
        if (!p) return finish({ error: "Product not found" }, "Product not found", true);
        const settings = getAppSettings();
        const snaps = listMetricSnapshots(p.id);
        const aggregate = aggregateFunnelMetrics(snaps);
        const hooks = listHooks(p.id).map((hook) => ({
          hookId: hook.id,
          caption: hook.captionText,
          status: hook.status,
          generation: hook.generation,
          evaluation: evaluateHookPerformance({
            hook,
            product: p,
            snapshots: snaps.filter((s) => s.hookId === hook.id),
            minImpressions: settings.minImpressionsToJudge,
          }),
        }));
        return finish(
          { product: p.name, aggregate, leaderboard: hooks },
          `Computed funnel diagnostics for ${p.name}`
        );
      }
      case "create_experiment": {
        const p = getProduct(String(args.productId ?? ""));
        if (!p) return finish({ error: "Product not found" }, "Product not found", true);
        const hookIds = Array.isArray(args.hookIds) ? args.hookIds.map(String) : [];
        if (hookIds.length < 2) {
          return finish({ error: "Need at least 2 hookIds" }, "Insufficient variants", true);
        }
        const exp = createExperiment({
          productId: p.id,
          name: String(args.name ?? "MCP Hook Test"),
          hypothesis: String(args.hypothesis ?? "Beats control on primary metric."),
          axisTested: (args.axisTested as never) || "opening_move",
          primaryMetric: (args.primaryMetric as never) || "thumbstopRate",
          baselineRate: Number(args.baselineRate ?? 0.25),
          mdeRelative: Number(args.mdeRelative ?? 0.2),
          dailyTraffic: Number(args.dailyTraffic ?? 2000),
          iceImpact: Number(args.iceImpact ?? 7),
          iceConfidence: Number(args.iceConfidence ?? 6),
          iceEase: Number(args.iceEase ?? 8),
          hookIds,
        });
        return finish({ experiment: exp }, `Created experiment ${exp.name}`);
      }
      case "evaluate_experiment": {
        const p = getProduct(String(args.productId ?? ""));
        if (!p) return finish({ error: "Product not found" }, "Product not found", true);
        const exp = listExperiments(p.id).find((e) => e.id === args.experimentId);
        if (!exp) return finish({ error: "Experiment not found" }, "Experiment not found", true);
        const snaps = listMetricSnapshots(p.id);
        const ctrl = exp.variants.find((v) => v.isControl) ?? exp.variants[0];
        const ctrlAgg = aggregateFunnelMetrics(snaps.filter((s) => s.hookId === ctrl.hookId));
        const pick = (agg: typeof ctrlAgg) => {
          if (exp.primaryMetric === "thumbstopRate") return [agg.views3s, agg.impressions];
          if (exp.primaryMetric === "holdRate") return [agg.views15s, agg.views3s];
          if (exp.primaryMetric === "ctr") return [agg.clicks, agg.impressions];
          if (exp.primaryMetric === "lpCvr") return [agg.purchases, agg.landingViews];
          return [agg.purchases, agg.clicks];
        };
        const [cSuc, cTot] = pick(ctrlAgg);
        const alpha = exp.alpha / Math.max(1, exp.variants.length - 1);
        const results = exp.variants.map((v) => {
          const [vSuc, vTot] = pick(aggregateFunnelMetrics(snaps.filter((s) => s.hookId === v.hookId)));
          return {
            label: v.label,
            hookId: v.hookId,
            successes: vSuc,
            total: vTot,
            test: v.isControl
              ? null
              : twoProportionZTest({
                  controlSuccesses: cSuc,
                  controlTotal: cTot,
                  variantSuccesses: vSuc,
                  variantTotal: vTot,
                  alpha,
                }),
          };
        });
        return finish({ experimentId: exp.id, alpha, results }, `Evaluated experiment ${exp.name}`);
      }
      case "run_evolution_cycle": {
        const pid = String(args.productId ?? "");
        const dryRun = args.dryRun !== false; // Default safe dryRun=true
        const res = await executeEvolutionCycle({ productId: pid, dryRun });
        return finish(res, res.run.summary);
      }
      case "get_discard_log": {
        const p = getProduct(String(args.productId ?? ""));
        if (!p) return finish({ error: "Product not found" }, "Product not found", true);
        const discarded = listHooks(p.id, "discarded").map((h) => ({
          id: h.id,
          caption: h.captionText,
          formatId: h.formatId,
          openingMove: h.openingMove,
          failureStage: h.failureStage,
          discardReason: h.discardReason,
          retiredPatternKey: h.retiredPatternKey,
        }));
        const plan = buildEvolutionPlan(p.id);
        return finish(
          { discardedCount: discarded.length, discarded, pendingKills: plan?.toDiscard.length ?? 0 },
          `Returned ${discarded.length} discarded hook(s)`
        );
      }
      case "export_product_marketing_md": {
        const md = exportProductMarketingMarkdown(String(args.productId ?? ""));
        if (!md) return finish({ error: "Product not found" }, "Product not found", true);
        return finish({ markdown: md }, "Exported product-marketing.md");
      }
      case "list_geelark_phones": {
        const pid = typeof args.productId === "string" && args.productId ? args.productId : undefined;
        const profiles = listGeelarkProfiles(pid);
        return finish(
          { config: getGeelarkConfigStatus(), count: profiles.length, profiles },
          `Listed ${profiles.length} GeeLark phone mapping(s)`
        );
      }
      case "publish_hook_to_geelark": {
        const res = await publishHookToGeelark({
          productId: String(args.productId ?? ""),
          hookId: String(args.hookId ?? ""),
          phoneId: typeof args.phoneId === "string" ? args.phoneId : undefined,
          platform: args.platform as never,
          videoUrl: typeof args.videoUrl === "string" ? args.videoUrl : undefined,
          captionOverride: typeof args.captionOverride === "string" ? args.captionOverride : undefined,
          scheduledAtIso: typeof args.scheduledAtIso === "string" ? args.scheduledAtIso : undefined,
          dryRun: args.dryRun !== false,
          approved: args.approved === true,
        });
        return finish(
          res,
          `${res.task.dryRun ? "Dry-run preview" : "Scheduled"} GeeLark task for hook ${res.task.hookId}`
        );
      }
      case "get_geelark_task_status": {
        const pid = typeof args.productId === "string" && args.productId ? args.productId : undefined;
        const hid = typeof args.hookId === "string" && args.hookId ? args.hookId : undefined;
        let tasks = listGeelarkTasks({ productId: pid, hookId: hid, limit: 50 });
        if (args.refresh === true) {
          const pollable = tasks.filter(
            (t) =>
              !t.dryRun &&
              Boolean(t.taskId) &&
              (t.status === "waiting" || t.status === "executing" || t.status === "uploading")
          );
          if (pollable.length > 0) {
            const { items } = await queryGeelarkTasks(pollable.map((t) => t.taskId!));
            for (const remote of items) {
              const local = pollable.find((t) => t.taskId === remote.taskId);
              if (!local) continue;
              const errText = remote.failDesc
                ? `${remote.failCode ? `[${remote.failCode}] ` : ""}${remote.failDesc}`
                : null;
              updateGeelarkTask(local.id, {
                status: remote.status,
                lastError: errText,
                rawResponse: remote.raw,
              });
            }
            tasks = listGeelarkTasks({ productId: pid, hookId: hid, limit: 50 });
          }
        }
        return finish({ count: tasks.length, tasks }, `Returned ${tasks.length} GeeLark task(s)`);
      }
      default:
        return finish({ error: `Unknown tool: ${toolName}` }, "Unknown tool", true);
    }
  } catch (err) {
    return finish(
      { error: err instanceof Error ? err.message : String(err) },
      err instanceof Error ? err.message : "Error",
      true
    );
  }
}

export function createUgcMcpServer(transport: "stdio" | "http" = "stdio"): McpServer {
  const server = new McpServer({
    name: "ugc-foundry",
    version: "1.0.0",
  });

  server.registerTool(
    "list_products",
    {
      description: "List all B2C product profiles with economics and hook counts.",
      inputSchema: {},
    },
    () =>
      runLogged("list_products", transport, null, async () => {
        const res = await invokeMcpToolDirect("list_products", {}, transport);
        return { payload: res.payload, summary: "Listed products" };
      })
  );

  server.registerTool(
    "get_product_context",
    {
      description: "Return full product-marketing context, grounded inputs, learnings, and retired hooks.",
      inputSchema: { productId: z.string() },
    },
    (args) =>
      runLogged("get_product_context", transport, args.productId, async () => {
        const res = await invokeMcpToolDirect("get_product_context", args, transport);
        if (res.isError) throw new Error(JSON.stringify(res.payload));
        return { payload: res.payload, summary: `Context for ${args.productId}` };
      })
  );

  server.registerTool(
    "create_or_update_product",
    {
      description: "Create a B2C product profile or update an existing one (bumps version & changelog).",
      inputSchema: {
        productId: z.string().optional(),
        name: z.string().optional(),
        oneLiner: z.string().optional(),
        category: z.string().optional(),
        aov: z.number().optional(),
        targetCpa: z.number().optional(),
        primaryPlatform: z.enum(["tiktok", "instagram_reels", "meta_feed", "youtube_shorts"]).optional(),
        approvedCta: z.string().optional(),
      },
    },
    (args) =>
      runLogged("create_or_update_product", transport, args.productId ?? null, async () => {
        const res = await invokeMcpToolDirect("create_or_update_product", args, transport);
        if (res.isError) throw new Error(JSON.stringify(res.payload));
        return { payload: res.payload, summary: "Upserted product" };
      })
  );

  server.registerTool(
    "add_grounded_input",
    {
      description: "Ingest verbatim customer review, ad comment, objection, or winning ad note.",
      inputSchema: {
        productId: z.string(),
        kind: z.enum(["review", "ad_comment", "winning_ad", "organic_trend", "objection", "founder_note"]),
        sourceLabel: z.string(),
        content: z.string(),
      },
    },
    (args) =>
      runLogged("add_grounded_input", transport, args.productId, async () => {
        const res = await invokeMcpToolDirect("add_grounded_input", args, transport);
        if (res.isError) throw new Error(JSON.stringify(res.payload));
        return { payload: res.payload, summary: `Added ${args.kind}` };
      })
  );

  server.registerTool(
    "generate_hook_matrix",
    {
      description: "Generate grounded 3-component UGC hooks avoiding AI tells and retired angles.",
      inputSchema: {
        productId: z.string(),
        count: z.number().int().min(1).max(8).optional(),
        platform: z.enum(["tiktok", "instagram_reels", "meta_feed", "youtube_shorts"]).optional(),
      },
    },
    (args) =>
      runLogged("generate_hook_matrix", transport, args.productId, async () => {
        const res = await invokeMcpToolDirect("generate_hook_matrix", args, transport);
        if (res.isError) throw new Error(JSON.stringify(res.payload));
        return { payload: res.payload, summary: "Generated hook matrix" };
      })
  );

  server.registerTool(
    "generate_ugc_brief",
    {
      description: "Format a hook into a production-ready 9:16 creator brief & storyboard.",
      inputSchema: { hookId: z.string() },
    },
    (args) =>
      runLogged("generate_ugc_brief", transport, null, async () => {
        const res = await invokeMcpToolDirect("generate_ugc_brief", args, transport);
        if (res.isError) throw new Error(JSON.stringify(res.payload));
        return { payload: res.payload, summary: `Brief for ${args.hookId}` };
      })
  );

  server.registerTool(
    "generate_video_prompts",
    {
      description: "Generate ready-to-paste 9:16 1080x1920 AI video prompts (GeeLark AIGC, Kling, Seedance, Veo) from a hook and storyboard.",
      inputSchema: {
        hookId: z.string(),
        target: z.enum(["geelark_aigc", "kling", "seedance", "veo"]).optional(),
        mode: z.enum(["text_to_video", "image_to_video"]).optional(),
      },
    },
    (args) =>
      runLogged("generate_video_prompts", transport, null, async () => {
        const res = await invokeMcpToolDirect("generate_video_prompts", args, transport);
        if (res.isError) throw new Error(JSON.stringify(res.payload));
        return { payload: res.payload, summary: `Video prompts for ${args.hookId}` };
      })
  );

  server.registerTool(
    "record_metrics",
    {
      description: "Record closed-window funnel metrics for a hook.",
      inputSchema: {
        productId: z.string(),
        hookId: z.string(),
        windowStart: z.string(),
        windowEnd: z.string(),
        spend: z.number(),
        impressions: z.number().int(),
        views3s: z.number().int(),
        views15s: z.number().int(),
        clicks: z.number().int(),
        landingViews: z.number().int(),
        purchases: z.number().int(),
        revenue: z.number(),
        isSimulated: z.boolean().optional(),
      },
    },
    (args) =>
      runLogged("record_metrics", transport, args.productId, async () => {
        const res = await invokeMcpToolDirect("record_metrics", args, transport);
        if (res.isError) throw new Error(JSON.stringify(res.payload));
        return { payload: res.payload, summary: `Metrics for ${args.hookId}` };
      })
  );

  server.registerTool(
    "get_funnel_diagnostics",
    {
      description: "Compute matched-window funnel, hook leaderboard, and bottleneck diagnosis.",
      inputSchema: { productId: z.string() },
    },
    (args) =>
      runLogged("get_funnel_diagnostics", transport, args.productId, async () => {
        const res = await invokeMcpToolDirect("get_funnel_diagnostics", args, transport);
        if (res.isError) throw new Error(JSON.stringify(res.payload));
        return { payload: res.payload, summary: "Funnel diagnostics" };
      })
  );

  server.registerTool(
    "create_experiment",
    {
      description: "Create an A/B/n experiment with ICE score and Bonferroni sample size.",
      inputSchema: {
        productId: z.string(),
        name: z.string(),
        hypothesis: z.string(),
        axisTested: z.enum(["visual_action", "spoken_line", "caption_text", "on_ramp", "opening_move", "format", "cta", "angle"]),
        primaryMetric: z.enum(["thumbstopRate", "holdRate", "ctr", "lpCvr", "clickCvr"]),
        baselineRate: z.number(),
        mdeRelative: z.number(),
        dailyTraffic: z.number().int(),
        iceImpact: z.number().int().optional(),
        iceConfidence: z.number().int().optional(),
        iceEase: z.number().int().optional(),
        hookIds: z.array(z.string()).min(2).max(4),
      },
    },
    (args) =>
      runLogged("create_experiment", transport, args.productId, async () => {
        const res = await invokeMcpToolDirect("create_experiment", args, transport);
        if (res.isError) throw new Error(JSON.stringify(res.payload));
        return { payload: res.payload, summary: `Experiment ${args.name}` };
      })
  );

  server.registerTool(
    "evaluate_experiment",
    {
      description: "Run two-proportion z-test with Bonferroni alpha and 95% confidence intervals.",
      inputSchema: { productId: z.string(), experimentId: z.string() },
    },
    (args) =>
      runLogged("evaluate_experiment", transport, args.productId, async () => {
        const res = await invokeMcpToolDirect("evaluate_experiment", args, transport);
        if (res.isError) throw new Error(JSON.stringify(res.payload));
        return { payload: res.payload, summary: `Evaluated ${args.experimentId}` };
      })
  );

  server.registerTool(
    "run_evolution_cycle",
    {
      description: "Evaluate hooks, discard losers into blocklist, promote winners, and generate Gen N+1 mutations. Defaults to dryRun=true.",
      inputSchema: {
        productId: z.string(),
        dryRun: z.boolean().optional(),
      },
    },
    (args) =>
      runLogged("run_evolution_cycle", transport, args.productId, async () => {
        const res = await invokeMcpToolDirect("run_evolution_cycle", args, transport);
        if (res.isError) throw new Error(JSON.stringify(res.payload));
        return { payload: res.payload, summary: `Evolution dryRun=${args.dryRun !== false}` };
      })
  );

  server.registerTool(
    "get_discard_log",
    {
      description: "Retrieve retired/discarded hooks and why each failed.",
      inputSchema: { productId: z.string() },
    },
    (args) =>
      runLogged("get_discard_log", transport, args.productId, async () => {
        const res = await invokeMcpToolDirect("get_discard_log", args, transport);
        if (res.isError) throw new Error(JSON.stringify(res.payload));
        return { payload: res.payload, summary: "Fetched discard log" };
      })
  );

  server.registerTool(
    "export_product_marketing_md",
    {
      description: "Export canonical marketingskills product-marketing.md markdown for a product.",
      inputSchema: { productId: z.string() },
    },
    (args) =>
      runLogged("export_product_marketing_md", transport, args.productId, async () => {
        const res = await invokeMcpToolDirect("export_product_marketing_md", args, transport);
        if (res.isError) throw new Error(JSON.stringify(res.payload));
        return { payload: res.payload, summary: "Exported markdown" };
      })
  );

  server.registerTool(
    "list_geelark_phones",
    {
      description: "Return GeeLark configuration status and mapped cloud phone profiles.",
      inputSchema: { productId: z.string().optional() },
    },
    (args) =>
      runLogged("list_geelark_phones", transport, args.productId ?? null, async () => {
        const res = await invokeMcpToolDirect("list_geelark_phones", args, transport);
        if (res.isError) throw new Error(JSON.stringify(res.payload));
        return { payload: res.payload, summary: "Listed GeeLark phones" };
      })
  );

  server.registerTool(
    "publish_hook_to_geelark",
    {
      description: "Preview (dryRun=true default) or schedule an approved hook video to a GeeLark cloud phone.",
      inputSchema: {
        productId: z.string(),
        hookId: z.string(),
        phoneId: z.string().optional(),
        platform: z.enum(["tiktok", "instagram_reels", "meta_feed", "youtube_shorts"]).optional(),
        videoUrl: z.string().optional(),
        captionOverride: z.string().optional(),
        scheduledAtIso: z.string().optional(),
        dryRun: z.boolean().optional(),
        approved: z.boolean().optional(),
      },
    },
    (args) =>
      runLogged("publish_hook_to_geelark", transport, args.productId, async () => {
        const res = await invokeMcpToolDirect("publish_hook_to_geelark", args, transport);
        if (res.isError) throw new Error(JSON.stringify(res.payload));
        return { payload: res.payload, summary: `GeeLark publish dryRun=${args.dryRun !== false}` };
      })
  );

  server.registerTool(
    "get_geelark_task_status",
    {
      description: "List GeeLark publish tasks and optionally refresh active statuses from GeeLark.",
      inputSchema: {
        productId: z.string().optional(),
        hookId: z.string().optional(),
        refresh: z.boolean().optional(),
      },
    },
    (args) =>
      runLogged("get_geelark_task_status", transport, args.productId ?? null, async () => {
        const res = await invokeMcpToolDirect("get_geelark_task_status", args, transport);
        if (res.isError) throw new Error(JSON.stringify(res.payload));
        return { payload: res.payload, summary: "Fetched GeeLark task statuses" };
      })
  );

  return server;
}
