import { NextResponse } from "next/server";
import { connection } from "next/server";
import { getWorkspaceOverview } from "@/lib/db/repository";
import { getClaudeRuntimeInfo } from "@/lib/ai/claude-engine";

export async function GET() {
  await connection();
  const overview = getWorkspaceOverview();
  const runtime = getClaudeRuntimeInfo(overview.settings.claudeModel);
  return NextResponse.json({
    ...overview,
    aiStatus: {
      live: runtime.live,
      provider: runtime.provider,
      engine: runtime.engine,
      model: runtime.modelId,
    },
  });
}
