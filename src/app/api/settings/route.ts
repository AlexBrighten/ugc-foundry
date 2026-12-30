import { NextResponse } from "next/server";
import { connection } from "next/server";
import { z } from "zod";
import { getAppSettings, updateAppSettings } from "@/lib/db/repository";
import { getClaudeRuntimeInfo, getGeminiApiKey } from "@/lib/ai/claude-engine";

const schema = z.object({
  claudeModel: z.string().min(3).max(100).optional(),
  killSwitchActive: z.boolean().optional(),
  requireApprovalForTier2: z.boolean().optional(),
  minImpressionsToJudge: z.number().int().min(100).max(50000).optional(),
  maxIterationsPerRun: z.number().int().min(1).max(10).optional(),
});

export async function GET() {
  await connection();
  const settings = getAppSettings();
  const runtime = getClaudeRuntimeInfo(settings.claudeModel);
  return NextResponse.json({
    settings,
    aiStatus: {
      live: runtime.live,
      provider: runtime.provider,
      engine: runtime.engine,
      model: runtime.modelId,
      hasGeminiKey: Boolean(getGeminiApiKey()),
      hasAnthropicKey: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
      hasGatewayKey: Boolean(process.env.AI_GATEWAY_API_KEY?.trim()),
      hasMcpToken: Boolean(process.env.MCP_API_TOKEN?.trim()),
    },
  });
}

export async function PATCH(req: Request) {
  const parsed = schema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid settings", details: parsed.error.flatten() }, { status: 400 });
  }
  return NextResponse.json({ settings: updateAppSettings(parsed.data) });
}
