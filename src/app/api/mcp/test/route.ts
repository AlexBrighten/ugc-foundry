import { NextResponse } from "next/server";
import { connection } from "next/server";
import { listMcpLogs } from "@/lib/db/repository";
import { invokeMcpToolDirect, MCP_TOOL_CATALOG } from "@/lib/mcp/server-factory";

export async function GET() {
  await connection();
  return NextResponse.json({
    tools: MCP_TOOL_CATALOG,
    logs: listMcpLogs(30),
  });
}

export async function POST(req: Request) {
  const body = (await req.json()) as { toolName?: string; args?: Record<string, unknown> };
  if (!body.toolName) {
    return NextResponse.json({ error: "toolName required" }, { status: 400 });
  }
  const result = await invokeMcpToolDirect(body.toolName, body.args ?? {}, "ui");
  return NextResponse.json(result, { status: result.isError ? 400 : 200 });
}
