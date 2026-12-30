# UGC Foundry

Claude-powered **MCP + Next.js** UGC creative studio for managing up to 3 B2C product profiles (starting empty with a guided onboarding wizard), generating grounded 3-component hooks and **1080p vertical (`1080×1920`) creator briefs**, diagnosing funnel bottlenecks, running statistically rigorous A/B/n experiments, and driving an autonomous **discard losers -> improve winners** evolution loop.

> **Important scope note:** UGC Foundry generates and validates **text creative, scripts, storyboards, and production briefs** enforcing strict `1080×1920` clarity standards. It does **not** render `.mp4` video files natively yet—creators, editors, or an external video generator produce the final `.mp4` using the exported brief specs before publishing (e.g., via GeeLark; see [docs/geelark/README.md](docs/geelark/README.md)).

---

## How the System Works

```mermaid
flowchart LR
  P["1. Product Profile + Grounded Inputs"] --> G["2. Generate 3-Component Hooks (Claude / Local Engine)"]
  G --> L["3. AI-Tell Lint + 1080×1920 Safe-Zone Brief"]
  L --> Prod["4. Shoot / Render 1080p MP4 (External)"]
  Prod --> Pub["5. Publish (Manual or Planned GeeLark API)"]
  Pub --> M["6. Record Closed-Window Metrics"]
  M --> D["7. Funnel Diagnostics + A/B/n Tests"]
  D --> E["8. Evolution Cycle (Discard Losers -> Mutate Winners)"]
  E --> G
```

---

## Frameworks Codified

Based on [`coreyhaines31/marketingskills`](https://github.com/coreyhaines31/marketingskills):

- **`product-marketing`** — Multi-brand context schema, versioned changelog, learnings ledger, and `.agents/brands/<slug>/product-marketing.md` export.
- **`ad-creative` + `hook-system.md` + `short-form-video-specs.md` + `meta-creative-formats.md`** — 3-component non-duplicating hooks (`visualAction` + `spokenLine` + `captionText`), 13 tiered creator formats (`S`–`F`), 13 opening moves, and `1080×1920` safe-zone preview (`720×1200` band, `y=220..1420`).
- **`ai-tells.md`** — Live copy linter (`src/lib/marketing/ai-tells.ts`) flagging contrast reveals, negation lists, em dashes in short copy, hook slop, CTA slop, banned brand words, and caption/spoken duplication.
- **`ads` / `meta-decision-system.md`** — TCPL/CPA-anchored ad-count ceiling, data gates (`>= 1,000 impr` or `>= 3x target CPA`), fatigue bands, and `WAIT` / `DISCARD` / `FIX_VISUAL` / `FIX_ONRAMP` / `FIX_OFFER` / `FIX_LP` / `MONITOR` / `GRADUATE` / `FATIGUE_REFRESH` / `SCALE` rules.
- **`ab-testing` / `sample-size-guide.md`** — Structured hypotheses, ICE scoring, Bonferroni-adjusted sample sizes, two-proportion z-tests, and 95% confidence intervals.
- **`analytics`** — Sums raw counts across matched closed windows instead of averaging row rates.
- **`marketing-loops` / `loop-guardrails.md`** — Tier 1 (draft / read) vs. Tier 2 (gated apply / `dryRun=true` default) with a global kill switch.

---

## App Pages & Workflows

| Route | Page | What you do there |
| --- | --- | --- |
| `/` | **Overview** | Cross-product KPI snapshot, active hook status, recent evolution runs, and quick links. |
| `/onboarding` | **3-Product Wizard** | Set up a B2C product profile (economics, target CPA/ROAS, audience, objections, voice, compliance, approved CTA). |
| `/products` | **Product Profiles** | Switch between products and manage active slots (`0–3` slots shown in sidebar). |
| `/products/[id]` | **Product Detail** | Edit profile (auto-bumps `docVersion` & changelog), add verbatim grounded inputs (reviews, ad comments, winning ads, objections, trends), track learnings, and export `product-marketing.md`. |
| `/studio` | **UGC Studio** | Generate 3-component hook matrices, inspect AI-tell lint scores, scrub storyboards inside the `9:16` safe-zone preview (`SafeZonePreview`), copy `1080×1920` briefs, generate copy-paste **AI Video Prompts** (GeeLark AIGC, Kling, Seedance, Veo), mutate winners, and send hooks to `/geelark`. |
| `/funnel` | **Funnel Diagnostics** | Record or simulate closed-window metrics (`impressions`, `3s`, `15s`, `clicks`, `LP views`, `ATCs`, `purchases`, `revenue`) and diagnose Stop / Stay / Click / LP / Cost / Fatigue bottlenecks. |
| `/experiments` | **Experiments Lab** | Create ICE-scored A/B/n experiments with Bonferroni sample-size commitments, run two-proportion z-tests, and conclude winners. |
| `/engine` | **Evolution Engine** | Preview (`dry_run`) or apply autonomous evolution cycles: discard losers into the retired blocklist, promote winners, and spawn Gen `N+1` mutations. Respects the global kill switch and Tier 2 approval toggle. |
| `/geelark` | **GeeLark** | Test & sync GeeLark cloud phones, bind phone IDs to product platforms, validate `1080×1920` `.mp4` uploads (`ffprobe` when available), run dry-run/live publishes, and refresh task statuses. |
| `/mcp` | **MCP & Claude** | Inspect Claude runtime status (Gateway / Direct / Local Engine), change default model, toggle guardrails, inspect the 17-tool catalog, run test calls, and view call logs. |

---

## 1080p Clarity & Vertical Video Standards

Every brief produced by **UGC Studio** (`Copy Brief`) and the **`generate_ugc_brief`** MCP tool includes the standardized `1080×1920` delivery spec defined in `VIDEO_EXPORT_SPEC_1080P` (`src/lib/marketing/catalog.ts`) so shoots and external renders stay sharp across TikTok, Instagram Reels, YouTube Shorts, and GeeLark cloud phones:

| Parameter | Standard | Why it protects clarity |
| --- | --- | --- |
| **Resolution / Aspect** | `1080×1920` (`9:16`) | Native full-HD vertical; avoids blurry platform upscaling or unwanted cropping. |
| **Container** | `.mp4` with `-movflags +faststart` | Fast mobile/cloud-phone playback start and universal compatibility. |
| **Video Codec** | `H.264` (AVC `High@L4.1`) | Reliable hardware decode on Android cloud phones and minimal re-encode loss. |
| **Pixel Format / Color** | `yuv420p`, `Rec. 709 (SDR)` | Prevents washed-out HDR tone-mapping glitches on Android and social feeds. |
| **Frame Rate** | `30 fps` (default) or `60 fps` (high motion) | Matches native feed cadence without wasted bitrate per frame. |
| **Video Bitrate** | `8–12 Mbps` (30 fps) / `12–15 Mbps` (60 fps) VBR | Crisp detail and sharp text edges while avoiding aggressive platform re-compression. |
| **Audio** | `AAC-LC`, stereo, `48 kHz`, `192 kbps` (`~-14 LUFS`, peak `<= -1 dBTP`) | Clean voiceover clarity with zero clipping or mobile loudness pumping. |
| **Safe Zone** | `720×1200` (`x=180..900`, `y=220..1420`) | Keeps captions and product proof clear of top tabs (`220px`), side rails (`180px`), and bottom UI (`500px`). |
| **GeeLark Upload Ceiling** | `<= 500 MB`, `<= 6 min` (30-day Cloud Library retention) | Keeps batch uploads and RPA publishing tasks reliable without timeouts. |

### Capture & Anti-Blur Checklist
- Shoot natively at `1080×1920` (or `4K` downscaled cleanly to `1080×1920`); **never** upscale `720p` clips.
- Wipe the camera lens, use daylight or diffused key light, and lock exposure/focus before recording.
- Transfer masters directly (Drive / AirDrop / USB / S3) — **never** round-trip video through WhatsApp, Messenger, or Telegram before uploading.
- Render **once** from source timelines; style captions in crisp white bold with a dark stroke/box inside `y=220..1420`.

For ready-to-run `ffmpeg` transcode and `ffprobe` validation commands, see [docs/geelark/README.md#1080p-clarity--anti-compression-pipeline](docs/geelark/README.md#1080p-clarity--anti-compression-pipeline).

---

## Quick Start

### Prerequisites
- **Node.js 24+** (required for built-in `node:sqlite` used by `src/lib/db/index.ts`).
- `npm` (bundled with Node.js).

### Install & Run

```bash
npm install
cp .env.example .env.local   # optional: add AI_GATEWAY_API_KEY or ANTHROPIC_API_KEY
npm run dev
```

Open `http://localhost:3000`. The SQLite database (`data/ugc-foundry.db`) initializes automatically in WAL mode with zero products so you can onboard your 3 B2C products cleanly.

### Environment Variables (`.env.example`)

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `AI_GATEWAY_API_KEY` | No | — | Routes Claude or Gemini calls through Vercel AI Gateway (preferred when set). |
| `GEMINI_API_KEY` | No | — | Direct Google Gemini API key (`GOOGLE_GENERATIVE_AI_API_KEY` also supported). Auto-activates `gemini-4-hydrogen` if no Claude key is set. |
| `GEMINI_MODEL` | No | `gemini-4-hydrogen` | Default Gemini model ID when auto-switching to Gemini (auto-falls back to `gemini-3.5-flash` on transient errors). |
| `ANTHROPIC_API_KEY` | No | — | Direct Anthropic API key (used for Claude models if `AI_GATEWAY_API_KEY` is unset). |
| `CLAUDE_MODEL` | No | `claude-sonnet-5-6` | Default Claude model ID (also switchable from `/mcp`). |
| `UGC_DB_PATH` | No | `./data/ugc-foundry.db` | Override SQLite database file path (useful for tests/staging). |
| `MCP_API_TOKEN` | No | — | Require `Authorization: Bearer <token>` on `POST /api/mcp` (recommended if exposed beyond localhost). |
| `GEELARK_API_TOKEN` | No | — | GeeLark Open API Bearer token (GeeHub -> API) for `/geelark` and GeeLark MCP tools. |
| `GEELARK_BASE_URL` | No | `https://openapi.geelark.com` | Override GeeLark Open API base URL. |
| `GEELARK_WEBHOOK_SECRET` | No | — | Authenticate inbound `POST /api/geelark/webhook` task callbacks. |
| `GEELARK_ENFORCE_1080P` | No | `true` | Enforce strict `1080×1920` H.264 `yuv420p` checks when `ffprobe` is installed. |

### AI Engine Modes
- **Google Gemini** (`GEMINI_API_KEY` or `GOOGLE_GENERATIVE_AI_API_KEY` set) — Live Gemini (`gemini-4-hydrogen` default on free tier, plus `gemini-4-helium`, `gemini-3.8-flash`, `gemini-3.5-flash` fallback) via `@ai-sdk/google`. Auto-activates if no Claude key is configured.
- **Vercel AI Gateway** (`AI_GATEWAY_API_KEY` set) — Live Claude (`anthropic/<modelId>`) or Gemini (`google/<modelId>`).
- **Direct Anthropic** (`ANTHROPIC_API_KEY` set) — Live Claude via `@ai-sdk/anthropic`.
- **Local Grounded Engine** (no key set) — Deterministic local generator so every workflow works immediately offline. If a live AI call fails, the engine logs a warning and gracefully falls back to the local grounded engine.

---

## Connecting the MCP Server (17 Tools)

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

Set `MCP_API_TOKEN` in `.env.local` to require `Authorization: Bearer <token>` on `POST /api/mcp`.

### Tool Catalog

| Tool | Tier | Purpose |
| --- | --- | --- |
| `list_products` | `read` | List all B2C product profiles with economics and hook counts. |
| `get_product_context` | `read` | Return full product profile, grounded inputs, learnings, and retired hooks. |
| `create_or_update_product` | `tier1_draft` | Create a new product or update an existing one (bumps version & changelog). |
| `add_grounded_input` | `tier1_draft` | Ingest verbatim review, ad comment, objection, trend, or winning ad note. |
| `generate_hook_matrix` | `tier1_draft` | Generate grounded 3-component hooks linted for AI tells and retired patterns. |
| `generate_ugc_brief` | `read` | Format a hook into a production-ready `1080×1920` creator brief & storyboard. |
| `generate_video_prompts` | `read` | Convert a hook & storyboard into ready-to-paste `9:16` `1080×1920` AI video prompts (GeeLark AIGC, Kling, Seedance, Veo) with reference start-frame & negative prompts. |
| `record_metrics` | `tier1_draft` | Record closed-window funnel metrics for a hook. |
| `get_funnel_diagnostics` | `read` | Compute matched-window funnel, hook leaderboard, and bottleneck diagnosis. |
| `create_experiment` | `tier1_draft` | Create an A/B/n experiment with ICE score and Bonferroni sample size. |
| `evaluate_experiment` | `read` | Run two-proportion z-test with Bonferroni alpha and 95% CIs. |
| `run_evolution_cycle` | `tier2_gated` | Discard losers, promote winners, and create Gen `N+1` mutations (`dryRun=true` default). |
| `get_discard_log` | `read` | List discarded/retired hooks, failure stages, and kill reasons. |
| `export_product_marketing_md` | `read` | Export canonical `product-marketing.md` for a product. |
| `list_geelark_phones` | `read` | Return GeeLark config status and mapped cloud phone profiles (never leaks tokens). |
| `publish_hook_to_geelark` | `tier2_gated` | Preview (`dryRun=true` default) or schedule an approved hook + `1080×1920` video to GeeLark. |
| `get_geelark_task_status` | `read` | List GeeLark publish tasks and optionally refresh active statuses via `/open/v1/task/query`. |

---

## REST API & Storage Overview

### Key API Routes (`src/app/api/`)
- **Products:** `/api/products`, `/api/products/[id]`, `/api/products/[id]/inputs`, `/api/products/[id]/learnings`, `/api/products/[id]/export`
- **Hooks:** `/api/hooks` (`GET`, `POST` generate), `/api/hooks/[id]` (`GET`, `PATCH`, `DELETE`), `/api/hooks/[id]/mutate`, `/api/hooks/[id]/prompts`
- **Metrics & Overview:** `/api/overview`, `/api/funnel`, `/api/metrics`, `/api/metrics/simulate`
- **Experiments & Evolution:** `/api/experiments`, `/api/experiments/[id]/conclude`, `/api/evolution`
- **Settings & MCP:** `/api/settings`, `/api/mcp`, `/api/mcp/test`
- **GeeLark:** `/api/geelark/phones`, `/api/geelark/publish`, `/api/geelark/tasks`, `/api/geelark/webhook`

### SQLite Tables (`src/lib/db/index.ts`)
`products`, `grounded_inputs`, `ugc_hooks`, `metric_snapshots`, `experiments`, `experiment_variants`, `evolution_runs`, `learnings`, `changelog`, `mcp_logs`, `app_settings`, `geelark_profiles`, and `geelark_tasks`.

---

## GeeLark Integration

GeeLark cloud-phone publishing is **built in** with a safe dry-run default (`src/lib/geelark/`, `/geelark`, `/api/geelark/*`, and 3 MCP tools). Add `GEELARK_API_TOKEN` to `.env.local` and open `/geelark` to click **Test & Sync Phones**. See **[docs/geelark/README.md](docs/geelark/README.md)** for:
- Base vs. Pro Open API check, auth modes, rate limits, and endpoint flow (`phone/list` -> `upload/getUrl` -> `/open/v1/rpa/task/...` -> `task/query`).
- Full **1080p Clarity & Anti-Compression Pipeline** with `ffmpeg` transcode & `ffprobe` validation commands before upload.
- Troubleshooting and operational guardrails.

---

## Scripts

- `npm run dev` — Start Next.js studio at `http://localhost:3000`
- `npm run build` — Production build
- `npm run start` — Serve production build
- `npm run lint` — ESLint check
- `npm run typecheck` — TypeScript check (`tsc --noEmit`)
- `npm test` — Run unit tests (`node --import tsx --test tests/*.test.ts`)
- `npm run mcp` — Start standalone stdio MCP server (`mcp-server/index.ts`)

---

## Project Layout

```text
src/
  app/                 Next.js App Router pages & REST API routes
  components/          AppShell, WorkspaceProvider, SafeZonePreview, shared UI
  lib/
    ai/claude-engine.ts      Claude / Local Grounded hook generation & mutation
    db/index.ts              node:sqlite schema & WAL connection
    db/repository.ts         CRUD helpers & product-marketing.md exporter
    marketing/catalog.ts     13 formats, opening moves, platform & 1080p specs
    marketing/ai-tells.ts    Copy linter & non-duplication validator
    marketing/stats.ts       Sample size, z-test, ICE, matched-window aggregator
    marketing/decision-engine.ts  Kill / fix / graduate / scale rules
    mcp/server-factory.ts    13-tool MCP server (stdio + Streamable HTTP)
    evolution.ts             Discard losers -> mutate winners loop
    simulator.ts             Simulated metric generator for dry testing
mcp-server/index.ts    Standalone stdio MCP entrypoint
tests/engine.test.ts   Unit & lifecycle tests
docs/geelark/README.md Detailed GeeLark + 1080p publishing integration guide
```
