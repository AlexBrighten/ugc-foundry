# GeeLark Integration Guide for UGC Foundry

> **Status:** Implemented (`src/lib/geelark/`, `/geelark`, `/api/geelark/*`, and 3 MCP tools). Add `GEELARK_API_TOKEN` to `.env.local` and click **Test & Sync Phones** on `/geelark` to verify whether your GeeLark **Base** plan enables Open API access (some automation/API endpoints may require **Pro**).

This guide explains how to connect **UGC Foundry** to [GeeLark](https://www.geelark.com/) via GeeLark's Open API so approved UGC hooks can be published through isolated Android cloud phones (e.g., TikTok, Instagram Reels, YouTube Shorts) while preserving **native 1080p (`1080×1920`) clarity** end-to-end.

---

## 1. Prerequisites

| Requirement | Details |
| --- | --- |
| **GeeLark Plan** | API access requires at least a **Base** or **Pro** subscription (API is **not** available on the Free tier). Active cloud phones incur metered runtime billing when powered on (typically per minute, subject to plan daily caps/rental options). |
| **API Credentials** | Retrieve a Bearer token in the GeeLark desktop client (**GeeHub -> API**), or use Key-mode signing (`appId`, `ts`, `nonce`, `sign`). |
| **Cloud Phone Profiles** | Pre-create Android cloud phone profiles assigned to clean residential/mobile proxies and already logged into the target TikTok / Instagram / YouTube accounts. |
| **Node.js 24+ & Repo Setup** | Same runtime as UGC Foundry (`node:sqlite`, `next@16`, `zod@4`). |
| **`ffmpeg` / `ffprobe` (Recommended)** | Used before upload to normalize and verify `1080×1920` H.264 clarity, audio loudness, and file size. |
| **Finished `.mp4` Media** | UGC Foundry outputs text scripts, storyboards, briefs, and copy-paste **AI Video Prompts** (in `/studio` and via `generate_video_prompts` / `GET /api/hooks/[id]/prompts`) — generate or shoot the actual `.mp4` before calling GeeLark. |

---

## 2. Current Gaps & Guardrails

1. **Text creative vs. rendered video:** `ugc-foundry` stores `visualAction`, `spokenLine`, `captionText`, `onRampScript`, `storyboard`, `fullScript`, and `ctaLine` (`src/lib/types.ts`). It does **not** render `.mp4` binaries itself. Attach a creator-shot, editor-exported, or AI-generated `.mp4` per hook before scheduling a GeeLark task.
2. **Closed-loop performance metrics:** GeeLark automates device orchestration and publishing tasks; it does **not** replace ad-platform conversion reporting (`spend`, `impressions`, `views3s`, `views15s`, `clicks`, `landingViews`, `purchases`, `revenue`). Continue feeding closed-window snapshots into `POST /api/metrics` (or the `record_metrics` MCP tool) so `get_funnel_diagnostics` and `run_evolution_cycle` stay accurate.
3. **Approval & kill-switch guardrail:** Exported brand policy (`src/lib/db/repository.ts`) forbids agents from publishing live without approval. Implement GeeLark publishing as a `tier2_gated` MCP tool that defaults to `dryRun: true`, honors `killSwitchActive`, and checks `requireApprovalForTier2` from `app_settings`.
4. **Rate limits:** GeeLark limits requests to **200 requests/minute** and **24,000 requests/hour** per API (exceeding the limit can trigger a temporary 2-hour lock).
5. **Cloud Library retention:** Files staged in GeeLark's Cloud Library share a **100 GB** quota and are automatically deleted after **30 days** — store long-term master `.mp4` files outside GeeLark (e.g., S3, R2, Drive, or local archive).

---

## 3. End-to-End Architecture

```mermaid
flowchart LR
  Hook["UGC Hook (staged / winner)"] --> Brief["1080×1920 Brief (Studio / generate_ugc_brief)"]
  Brief --> Render["External Capture or Render (.mp4)"]
  Render --> Gate["ffprobe / ffmpeg 1080p Clarity Gate"]
  Gate --> GetUrl["POST /open/v1/upload/getUrl"]
  GetUrl --> Upload["Upload MP4 to uploadUrl"]
  Upload --> Dispatch["POST /open/v1/rpa/task/... (resourceUrl + caption + phone id)"]
  Dispatch --> Phone["GeeLark Cloud Phone (App Upload)"]
  Phone --> Poll["POST /open/v1/task/query or Webhook"]
  Poll --> DB["SQLite: geelark_tasks"]
  DB -. "ad-platform / organic analytics sync" .-> Metrics["POST /api/metrics -> run_evolution_cycle"]
```

---

## 4. 1080p Clarity & Anti-Compression Pipeline

Because social apps aggressively re-encode uploads that deviate from their preferred specs—and cloud phones upload directly through native mobile apps—pre-encoding clean masters is the single biggest lever for keeping hooks crisp.

### Target Export Specification (Mirrors `VIDEO_EXPORT_SPEC_1080P` in `src/lib/marketing/catalog.ts`)

| Field | 1080p30 Standard (Recommended) | 1080p60 High-Motion |
| --- | --- | --- |
| **Resolution / Aspect** | `1080×1920` (`9:16`) | `1080×1920` (`9:16`) |
| **Container** | `.mp4` (`+faststart`) | `.mp4` (`+faststart`) |
| **Video Codec** | `H.264` (`libx264`, `High@L4.1`) | `H.264` (`libx264`, `High@L4.2`) |
| **Pixel Format** | `yuv420p` | `yuv420p` |
| **Color Space** | `Rec. 709` (`bt709` SDR) | `Rec. 709` (`bt709` SDR) |
| **Target Video Bitrate** | `8–12 Mbps` VBR (`maxrate 15M`, `bufsize 24M`) | `12–15 Mbps` VBR (`maxrate 18M`, `bufsize 30M`) |
| **Keyframe Interval (GOP)** | `60` frames (2 s at 30 fps) | `120` frames (2 s at 60 fps) |
| **Audio** | `AAC-LC`, stereo, `48 kHz`, `192 kbps` | `AAC-LC`, stereo, `48 kHz`, `192 kbps` |
| **Loudness Target** | `-14 LUFS` integrated, true peak `<= -1 dBTP` | `-14 LUFS` integrated, true peak `<= -1 dBTP` |
| **Safe Zone Band** | `720×1200` (`x=180..900`, `y=220..1420`) | `720×1200` (`x=180..900`, `y=220..1420`) |
| **GeeLark Limits** | `<= 500 MB`, `<= 6 min` (360 s) | `<= 500 MB`, `<= 6 min` (360 s) |

### Normalize Any Master Clip with `ffmpeg` (1080p30)

```bash
ffmpeg -i input.mov \
  -vf "scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920,setsar=1,format=yuv420p" \
  -c:v libx264 -profile:v high -level:v 4.1 -preset slow \
  -b:v 10M -maxrate 15M -bufsize 24M -r 30 -g 60 -keyint_min 30 -sc_threshold 0 \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -c:a aac -b:a 192k -ar 48000 -ac 2 \
  -af "loudnorm=I=-14:TP=-1:LRA=11" \
  -movflags +faststart \
  output-1080p.mp4
```

*For 60 fps source footage, change `-r 30 -g 60 -keyint_min 30 -b:v 10M -maxrate 15M -bufsize 24M -level:v 4.1` to `-r 60 -g 120 -keyint_min 60 -b:v 14M -maxrate 18M -bufsize 30M -level:v 4.2`.*

### Pre-Upload Validation Gate with `ffprobe`

Before requesting `/open/v1/upload/getUrl`, enforce a hard validation check in your upload script or `/api/geelark/publish` handler:

```bash
ffprobe -v error -select_streams v:0 \
  -show_entries stream=width,height,codec_name,pix_fmt,avg_frame_rate,bit_rate \
  -show_entries format=duration,size \
  -of json output-1080p.mp4
```

Reject (or auto-transcode) any clip failing these checks:
- `width !== 1080` or `height !== 1920` (non-9:16 or sub-1080p).
- `codec_name !== "h264"` or `pix_fmt !== "yuv420p"`.
- `format.size > 500 * 1024 * 1024` (500 MB GeeLark ceiling).
- `Number(format.duration) > 360` (6-minute GeeLark ceiling).
- Video bitrate far below `6 Mbps` (soft/blocky source — re-export from original master instead of upscaling).

### Why Videos Look Blurry & How to Fix It

| Symptom | Root Cause | Fix |
| --- | --- | --- |
| Soft / mushy details | Source shot at `720p`, screen-recorded, or sent through WhatsApp/Telegram | Transfer original camera/editor export directly; shoot `1080p`/`4K` native. |
| Blocky banding on gradients/dark scenes | Bitrate too low (`< 5 Mbps`) or double re-encoding | Export once at `10–14 Mbps` VBR (`H.264 High`), clean key light. |
| Washed-out / neon skin tones | iPhone HDR (`HLG` / `PQ` 10-bit) uploaded directly to SDR pipeline | Tone-map to `Rec. 709` SDR (`yuv420p`) during export. |
| Fuzzy / clipped captions | Text rendered outside `720×1200`, thin font, or low contrast | Bold white sans-serif with dark outline/box strictly inside `y=220..1420`. |
| Low-res upload on TikTok/IG app | App data-saver / HD-upload toggle turned off on cloud phone | Enable **Allow high-quality uploads** (TikTok) / **Upload at highest quality** (Instagram) once on each cloud phone profile. |
| Audio distortion / echo | Auto-gain clipping or mismatched 44.1/48 kHz re-encodes | Export `AAC-LC 48 kHz 192 kbps`, normalized to `-14 LUFS`, peak `<= -1 dBTP`. |

### Creator Capture Checklist (Attach to Every Shoot)
- [ ] Clean camera lens before rolling; lock AE/AF on subject or product.
- [ ] Shoot rear camera `1080p` (`30` or `60` fps) or `4K` downscaled to `1080×1920` (avoid heavy digital pinch-zoom).
- [ ] Natural window light or diffused key light facing the subject (avoid harsh backlight noise).
- [ ] Disable HDR if editing in an SDR workflow, or convert cleanly to `Rec. 709` before export.
- [ ] Keep hero product, hands, and baked captions inside `x=180..900`, `y=220..1420`.
- [ ] Export master once as `.mp4` (`H.264`, `yuv420p`, `+faststart`, `AAC 48 kHz`) and upload via Drive/USB/S3 — never via chat apps.

---

## 5. GeeLark Open API Reference

- **Base URL:** `https://openapi.geelark.com`
- **Method & Format:** `POST` with `Content-Type: application/json`
- **Official Docs:** [`GeeLark/geelark-openapi`](https://github.com/GeeLark/geelark-openapi)
  - Core infrastructure routes are defined in `openapi.yaml`.
  - **Important:** RPA automation endpoints under `/open/v1/rpa/task/...` are documented as individual Markdown files under `docs/en/` (and `docs/zh_cn/`) in that repo — always check the exact Markdown doc for your target platform task before hardcoding its request body.

### Authentication Modes

Every request requires a fresh UUID v4 `traceId` header plus **one** of these auth modes:

**Mode 1 — Bearer Token (Recommended for quick setup):**
```http
Content-Type: application/json
traceId: 9F49062C-8DB3-40D8-E94B-4DFA37BDF890
Authorization: Bearer YOUR_GEELARK_API_TOKEN
```

**Mode 2 — Key / Signature Mode:**
```http
Content-Type: application/json
traceId: 9F49062C-8DB3-40D8-E94B-4DFA37BDF890
appId: YOUR_APP_ID
ts: UNIX_TIMESTAMP_MS
nonce: RANDOM_NONCE
sign: COMPUTED_SIGNATURE
```
*(Follow the exact signing formula documented in `GeeLark/geelark-openapi` if using Key mode.)*

### Step-by-Step Endpoint Sequence

| Step | Endpoint | Request Highlights | Response Fields |
| --- | --- | --- | --- |
| **1. List cloud phones** | `POST /open/v1/phone/list` | Pagination / filter options | Cloud phone IDs, names, status, group info |
| **2. Request upload URL** | `POST /open/v1/upload/getUrl` | `{"fileType": "mp4"}` | `data.uploadUrl` (temporary upload target), `data.resourceUrl` (asset reference) |
| **3. Upload `.mp4` binary** | `PUT` (per storage URL contract) to `data.uploadUrl` | Raw `.mp4` bytes (`Content-Type: video/mp4`) | HTTP `200`/`204` success |
| **4. Dispatch RPA publish task** | `POST /open/v1/rpa/task/...` | `id` (phone ID), `name`, `remark`, `scheduleAt` (unix sec), caption (`captionText` + `ftcDisclosure`), `resourceUrl` | `data.taskId` |
| **5. Track execution** | `POST /open/v1/task/query` | `{"ids": ["<taskId>"]}` | Task status, timestamps, logs/error reason |

*Common RPA task paths in `GeeLark/geelark-openapi` include `/open/v1/rpa/task/multiPlatformVideoDistribution` and platform-specific tasks such as TikTok and Facebook/Instagram workflows under `docs/en/`.*

### Example cURL Calls

**1. List cloud phones:**
```bash
curl -X POST "https://openapi.geelark.com/open/v1/phone/list" \
  -H "Authorization: Bearer $GEELARK_API_TOKEN" \
  -H "traceId: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data '{"page":1,"pageSize":50}'
```

**2. Get a temporary upload URL for an `.mp4`:**
```bash
curl -X POST "https://openapi.geelark.com/open/v1/upload/getUrl" \
  -H "Authorization: Bearer $GEELARK_API_TOKEN" \
  -H "traceId: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data '{"fileType":"mp4"}'
```

**3. Upload the verified 1080p `.mp4` binary:**
```bash
curl -X PUT "$UPLOAD_URL" \
  -H "Content-Type: video/mp4" \
  --data-binary @output-1080p.mp4
```

**4. Query task status:**
```bash
curl -X POST "https://openapi.geelark.com/open/v1/task/query" \
  -H "Authorization: Bearer $GEELARK_API_TOKEN" \
  -H "traceId: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data '{"ids":["574376043897425896"]}'
```

### Standard Response Shape & Retry Policy
- Success returns `"code": 0`, `"msg": "success"`, `"traceId": "..."`, and `"data": { ... }`.
- Log `traceId` on every failed call for GeeLark support debugging.
- Retry transient network / `5xx` errors with exponential backoff (`1s -> 2s -> 4s`, max 3 tries) — **do not** blindly retry non-idempotent task-creation requests unless you first verify no duplicate task was scheduled.
- Keep batch polling spaced cleanly (e.g., batch up to multiple IDs inside one `/open/v1/task/query` call every 15–30 seconds) to stay well under the 200 req/min limit.

---

## 6. Planned Integration Design in This Repo

### Environment Variables (`.env.example` / `.env.local`)

```env
# Optional: GeeLark Open API Bearer token (GeeHub -> API on Base/Pro plan)
# GEELARK_API_TOKEN=

# Optional: Override GeeLark Open API base URL
# GEELARK_BASE_URL=https://openapi.geelark.com

# Optional: Shared secret / token for verifying inbound GeeLark webhooks
# GEELARK_WEBHOOK_SECRET=

# Optional: Minimum video checks before uploading (default strict 1080x1920)
# GEELARK_ENFORCE_1080P=true
```

### Proposed SQLite Schema (`src/lib/db/index.ts`)

```sql
CREATE TABLE IF NOT EXISTS geelark_profiles (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  platform TEXT NOT NULL,                -- tiktok | instagram_reels | youtube_shorts
  phone_id TEXT NOT NULL UNIQUE,         -- GeeLark cloud phone ID
  phone_name TEXT NOT NULL DEFAULT '',
  proxy_region TEXT NOT NULL DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1,
  last_synced_at TEXT NOT NULL,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS geelark_tasks (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  hook_id TEXT NOT NULL,
  phone_id TEXT NOT NULL,
  platform TEXT NOT NULL,
  task_id TEXT,                          -- Returned by GeeLark RPA endpoint
  trace_id TEXT NOT NULL,                -- UUID v4 sent on dispatch
  resource_url TEXT NOT NULL,            -- Temporary asset URL from upload/getUrl
  width INTEGER,                         -- Verified via ffprobe (target: 1080)
  height INTEGER,                        -- Verified via ffprobe (target: 1920)
  file_size_bytes INTEGER,
  duration_sec REAL,
  caption TEXT NOT NULL,
  ftc_disclosure TEXT NOT NULL DEFAULT '',
  scheduled_at TEXT,                     -- ISO timestamp (converted to unix sec)
  status TEXT NOT NULL DEFAULT 'draft',  -- draft | uploading | queued | running | succeeded | failed
  last_error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  FOREIGN KEY (hook_id) REFERENCES ugc_hooks(id) ON DELETE CASCADE
);
```

### Planned Modules & API Routes

- **`src/lib/geelark/client.ts`** — Typed wrapper around `fetch` injecting `Authorization`, `traceId` (`crypto.randomUUID()`), error parsing (`code !== 0`), and conservative rate-limit guards.
- **`src/lib/geelark/media-check.ts`** — Optional `ffprobe` helper checking `1080×1920`, `h264`, `yuv420p`, `<= 500 MB`, and `<= 360 s` before uploading.
- **`GET /api/geelark/phones`** — Sync phones via `POST /open/v1/phone/list` and return mappings per `productId`.
- **`POST /api/geelark/phones`** — Bind a `phone_id` to a `(productId, platform)` pair.
- **`POST /api/geelark/publish`** — Validate body with `zod`, check `killSwitchActive`, enforce 1080p media check, upload `.mp4` via `upload/getUrl`, compose caption with `ftcDisclosure`, dispatch RPA task, and insert `geelark_tasks` row.
- **`GET /api/geelark/tasks`** — List tasks by `productId`/`hookId` and refresh active tasks in batch using `/open/v1/task/query`.
- **`POST /api/geelark/webhook`** *(optional)* — Verify `GEELARK_WEBHOOK_SECRET`, update `geelark_tasks.status` and `last_error`, and record idempotently.

### Planned MCP Tools (`src/lib/mcp/server-factory.ts`)

| Tool | Tier | Guardrails & Behavior |
| --- | --- | --- |
| `list_geelark_phones` | `read` | Returns mapped cloud phone profiles (never exposes tokens). |
| `publish_hook_to_geelark` | `tier2_gated` | Defaults to `dryRun: true`. Checks `killSwitchActive` and `requireApprovalForTier2`, verifies `1080×1920` spec metadata, and schedules only after explicit approval. |
| `get_geelark_task_status` | `read` | Polls `/open/v1/task/query` and returns live execution status & `traceId`. |

### UI Touchpoints
- **`/products/[id]`** — Add a **GeeLark Cloud Phones** panel to map phone profiles per platform (`tiktok`, `instagram_reels`, `youtube_shorts`).
- **`/studio`** — Add an **Attach 1080p MP4 & Schedule** modal on `staged` / `winner` hooks displaying the ffprobe verification badge (`1080×1920 · H.264 · size · duration`), caption + FTC disclosure preview, target cloud phone, schedule time, and live task status pill.

---

## 7. Troubleshooting

| Issue | Likely Cause | Resolution |
| --- | --- | --- |
| `401` / auth error | Missing/expired Bearer token or account is on Free tier | Confirm Base/Pro plan, regenerate token in **GeeHub -> API**, check `.env.local`. |
| Rate-limit error / temporary lock | Exceeded 200 req/min or 24,000 req/hr | Batch task IDs into one `/open/v1/task/query` call and increase polling interval. |
| Task fails immediately after dispatch | Phone offline, app logged out, expired `resourceUrl`, or wrong RPA payload | Check exact `docs/en/` schema in `GeeLark/geelark-openapi`, verify phone is logged in, re-upload if `resourceUrl` expired. |
| Video rejected or upload times out | File exceeds `500 MB`, `> 6 min`, or unsupported codec | Re-encode using the `ffmpeg` 1080p30 command above (`+faststart`, `H.264`, `yuv420p`). |
| Published video looks soft | Upscaled `720p`, low bitrate, HDR tone-map issue, or HD upload disabled in app | Follow the [1080p Clarity Checklist](#why-videos-look-blurry--how-to-fix-it) and enable HD uploads inside TikTok/IG on the cloud phone. |

---

## 8. Implementation Checklist

- [x] Add `GEELARK_*` env vars to `.env.example` (set `GEELARK_API_TOKEN` in `.env.local`).
- [x] Add `src/lib/geelark/client.ts` (with mocked `fetch` unit tests in `tests/geelark.test.ts`).
- [x] Add `src/lib/geelark/media-check.ts` enforcing `VIDEO_EXPORT_SPEC_1080P` (`1080×1920`, `h264`, `yuv420p`, `<= 500 MB`, `<= 360 s`; degrades gracefully when `ffprobe` is not installed).
- [x] Add `geelark_profiles` and `geelark_tasks` tables in `src/lib/db/index.ts` and repository helpers in `src/lib/db/repository.ts`.
- [x] Implement `/api/geelark/phones`, `/api/geelark/publish`, `/api/geelark/tasks`, and `/api/geelark/webhook`.
- [x] Register `list_geelark_phones`, `publish_hook_to_geelark` (`tier2_gated`), and `get_geelark_task_status` in `src/lib/mcp/server-factory.ts`.
- [x] Add `/geelark` console UI (phone sync/binding, dry-run/live publish, task history) and **Send to GeeLark** button on `/studio`.
- [ ] Put your live `GEELARK_API_TOKEN` in `.env.local`, click **Test & Sync Phones** on `/geelark`, and confirm exact RPA endpoint paths match your GeeLark plan/workspace.
- [ ] Install `ffmpeg`/`ffprobe` locally if you want automatic pre-upload `1080×1920` probing.
- [ ] Enable **high-quality / HD uploads** inside TikTok and Instagram on every target cloud phone profile.
- [ ] Decide how post-publish performance metrics sync back into `POST /api/metrics`.
