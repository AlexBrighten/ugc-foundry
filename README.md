# UGC Foundry

Claude-powered **MCP + Next.js** UGC automation studio for managing multiple B2C products (starting empty with a guided 3-product onboarding wizard), grounded 3-component hook generation, diagnostic funnels, statistically rigorous A/B experiments, and an autonomous **discard losers → improve winners** evolution loop.

Frameworks codified from [`coreyhaines31/marketingskills`](https://github.com/coreyhaines31/marketingskills):
- `product-marketing` — Multi-brand context schema, versioned changelog, learnings ledger, and `.agents/brands/<slug>/product-marketing.md` export.
- `ad-creative` + `hook-system.md` + `short-form-video-specs.md` + `meta-creative-formats.md` — 3-component no-duplication hooks (`visualAction` + `spokenLine` + `captionText`), 13 tiered creator formats (S–F), and 1080×1920 safe-zone preview (`720×1200` band, y=220..1420).
- `ai-tells.md` — Live copy linter banning contrast reveals, negation lists, em dashes in short copy, hook slop, CTA slop, and duplicate caption/spoken text.
- `ads` / `meta-decision-system.md` — TCPL/CPA-anchored ad-count ceiling, data gates (`≥1,000 impr` or `≥3× target CPA`), fatigue bands, and kill/graduate/scale rules.
- `ab-testing` / `sample-size-guide.md` — Structured hypotheses, ICE scores, Bonferroni-adjusted sample sizes, two-proportion z-tests, and 95% confidence intervals.
- `analytics` — Sums raw counts over matched closed windows instead of averaging row rates.
- `marketing-loops` / `loop-guardrails.md` — Tier 1 (dry-run / draft) vs Tier 2 (gated apply) with a global kill switch.

## Quick Start

```bash
npm install
cp .env.example .env.local   # optional: add AI_GATEWAY_API_KEY or ANTHROPIC_API_KEY
npm run dev
```

Open `http://localhost:3000`. The local SQLite database (`data/ugc-foundry.db`, powered by Node 24 `node:sqlite`) initializes automatically with zero products so you can onboard your 3 B2C products cleanly.

Without an API key, UGC Foundry runs a clearly labeled **Local Grounded Engine** so you can test every workflow immediately. Adding `AI_GATEWAY_API_KEY` or `ANTHROPIC_API_KEY` enables live Claude (`claude-sonnet-5-6` by default, switchable in `/mcp`).

## Connecting the MCP Server (13 Tools)

### Option A: Claude Desktop / Claude Code (`stdio`)

```json
{
  "mcpServers": {
    "ugc-foundry": {
      "command": "npx",
      "args": ["tsx", "mcp-server/index.ts"],
      "cwd": "c:\\Users\\theal\\OneDrive\\Desktop\\ugc-foundry"
    }
  }
}
```

### Option B: Streamable HTTP (`/api/mcp`)

While `npm run dev` (or `npm start`) is running:

```json
{
  "mcpServers": {
    "ugc-foundry-http": {
      "type": "http",
      "url": "http://localhost:3000/api/mcp"
    }
  }
}
```

Set `MCP_API_TOKEN` in `.env.local` to require `Authorization: Bearer <token>` on `/api/mcp`.

## Scripts

- `npm run dev` — Start Next.js studio at `localhost:3000`
- `npm run build` — Production build
- `npm run typecheck` — TypeScript check
- `npm test` — Run unit tests (`tests/*.test.ts`)
- `npm run mcp` — Start standalone stdio MCP server
