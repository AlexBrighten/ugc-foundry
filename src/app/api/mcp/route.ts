import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createUgcMcpServer } from "@/lib/mcp/server-factory";

function isAuthorized(req: Request): boolean {
  const expected = process.env.MCP_API_TOKEN?.trim();
  if (!expected) return true;
  const header = req.headers.get("authorization") ?? "";
  return header === `Bearer ${expected}`;
}

export async function POST(req: Request) {
  if (!isAuthorized(req)) {
    return new Response(JSON.stringify({ error: "Unauthorized MCP request" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const server = createUgcMcpServer("http");
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  await server.connect(transport);
  try {
    return await transport.handleRequest(req);
  } finally {
    await server.close();
  }
}

export async function GET() {
  return new Response(
    JSON.stringify({
      name: "ugc-foundry",
      version: "1.0.0",
      transport: "streamable-http",
      endpoint: "/api/mcp",
      note: "Send MCP JSON-RPC requests via POST /api/mcp",
    }),
    { headers: { "Content-Type": "application/json" } }
  );
}
