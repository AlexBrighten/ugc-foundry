import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createUgcMcpServer } from "../src/lib/mcp/server-factory";

async function main() {
  const server = createUgcMcpServer("stdio");
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("[ugc-foundry-mcp] Connected via stdio transport.");
}

main().catch((err) => {
  console.error("[ugc-foundry-mcp] Fatal startup error:", err);
  process.exit(1);
});
