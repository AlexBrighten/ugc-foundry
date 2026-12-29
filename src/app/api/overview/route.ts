import { NextResponse } from "next/server";
import { connection } from "next/server";
import { getWorkspaceOverview } from "@/lib/db/repository";

export async function GET() {
  await connection();
  const overview = getWorkspaceOverview();
  const hasGateway = Boolean(process.env.AI_GATEWAY_API_KEY?.trim());
  const hasAnthropic = Boolean(process.env.ANTHROPIC_API_KEY?.trim());
  return NextResponse.json({
    ...overview,
    aiStatus: {
      live: hasGateway || hasAnthropic,
      provider: hasGateway ? "vercel_ai_gateway" : hasAnthropic ? "anthropic_direct" : "local_heuristic",
      model: overview.settings.claudeModel,
    },
  });
}
