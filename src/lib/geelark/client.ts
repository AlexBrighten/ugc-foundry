import crypto from "node:crypto";
import type { GeelarkTaskStatus, Platform } from "@/lib/types";

export interface GeelarkConfigStatus {
  configured: boolean;
  baseUrl: string;
  enforce1080p: boolean;
  hasWebhookSecret: boolean;
  endpoints: {
    multi: string;
    instagramReels: string;
  };
}

export interface GeelarkPhoneItem {
  id: string;
  serialName: string;
  status?: number;
  proxyRegion?: string;
  raw: Record<string, unknown>;
}

export interface GeelarkTaskStatusItem {
  taskId: string;
  status: GeelarkTaskStatus;
  rawStatus: number | null;
  failCode: number | string | null;
  failDesc: string | null;
  raw: Record<string, unknown>;
}

export class GeelarkApiError extends Error {
  readonly code: number | string;
  readonly traceId: string;
  readonly httpStatus: number;
  readonly hint?: string;

  constructor(params: {
    message: string;
    code: number | string;
    traceId: string;
    httpStatus: number;
    hint?: string;
  }) {
    super(params.message);
    this.name = "GeelarkApiError";
    this.code = params.code;
    this.traceId = params.traceId;
    this.httpStatus = params.httpStatus;
    this.hint = params.hint;
  }
}

export function getGeelarkConfigStatus(): GeelarkConfigStatus {
  const baseUrl = (process.env.GEELARK_BASE_URL?.trim() || "https://openapi.geelark.com").replace(
    /\/+$/,
    ""
  );
  return {
    configured: Boolean(process.env.GEELARK_API_TOKEN?.trim()),
    baseUrl,
    enforce1080p: process.env.GEELARK_ENFORCE_1080P?.trim().toLowerCase() !== "false",
    hasWebhookSecret: Boolean(process.env.GEELARK_WEBHOOK_SECRET?.trim()),
    endpoints: {
      multi:
        process.env.GEELARK_ENDPOINT_MULTI?.trim() ||
        "/open/v1/rpa/task/multiPlatformVideoDistribution",
      instagramReels:
        process.env.GEELARK_ENDPOINT_INSTAGRAM_REELS?.trim() ||
        "/open/v1/rpa/task/instagramPubReelsVideo",
    },
  };
}

export function mapGeelarkNumericStatus(rawStatus: unknown): GeelarkTaskStatus {
  const n = Number(rawStatus);
  switch (n) {
    case 1:
      return "waiting";
    case 2:
      return "executing";
    case 3:
      return "succeeded";
    case 4:
      return "failed";
    case 7:
      return "canceled";
    default:
      return "waiting";
  }
}

function getToken(): string {
  const token = process.env.GEELARK_API_TOKEN?.trim();
  if (!token) {
    throw new GeelarkApiError({
      message: "GEELARK_API_TOKEN is not configured in .env.local.",
      code: "MISSING_TOKEN",
      traceId: crypto.randomUUID().toUpperCase(),
      httpStatus: 400,
      hint: "Open GeeLark desktop app -> GeeHub -> API, copy your Bearer token, and add GEELARK_API_TOKEN=... to .env.local.",
    });
  }
  return token;
}

function buildAuthHint(httpStatus: number, code: number | string, msg: string): string | undefined {
  const lower = msg.toLowerCase();
  if (
    httpStatus === 401 ||
    httpStatus === 403 ||
    lower.includes("token") ||
    lower.includes("auth") ||
    lower.includes("permission") ||
    lower.includes("plan") ||
    String(code) === "40001"
  ) {
    return "Verify your GEELARK_API_TOKEN in GeeHub -> API, and confirm your GeeLark Base plan allows Open API access (some automation/API endpoints require Pro).";
  }
  if (httpStatus === 429 || lower.includes("rate") || lower.includes("limit")) {
    return "GeeLark rate limit hit (200 req/min, 24,000 req/hr). Batch task queries and slow down polling.";
  }
  return undefined;
}

interface GeelarkEnvelope<T> {
  traceId?: string;
  code?: number;
  msg?: string;
  data?: T;
}

async function sleep(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function geelarkPost<T>(
  endpointPath: string,
  body: Record<string, unknown>,
  options?: { retry?: boolean; traceId?: string; timeoutMs?: number }
): Promise<{ data: T; traceId: string; raw: GeelarkEnvelope<T> }> {
  const cfg = getGeelarkConfigStatus();
  const token = getToken();
  const traceId = options?.traceId || crypto.randomUUID().toUpperCase();
  const url = `${cfg.baseUrl}${endpointPath.startsWith("/") ? endpointPath : `/${endpointPath}`}`;
  const maxAttempts = options?.retry ? 3 : 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options?.timeoutMs ?? 20_000);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          traceId,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      const text = await res.text();
      let parsed: GeelarkEnvelope<T> = {};
      if (text) {
        try {
          parsed = JSON.parse(text) as GeelarkEnvelope<T>;
        } catch {
          throw new GeelarkApiError({
            message: `GeeLark returned non-JSON response (HTTP ${res.status}): ${text.slice(0, 180)}`,
            code: "INVALID_JSON",
            traceId,
            httpStatus: res.status,
          });
        }
      }

      const returnedTrace = parsed.traceId || traceId;
      if (!res.ok) {
        if (options?.retry && res.status >= 500 && attempt < maxAttempts) {
          await sleep(500 * Math.pow(2, attempt - 1));
          continue;
        }
        const msg = parsed.msg || `HTTP ${res.status} from GeeLark`;
        throw new GeelarkApiError({
          message: msg,
          code: parsed.code ?? res.status,
          traceId: returnedTrace,
          httpStatus: res.status,
          hint: buildAuthHint(res.status, parsed.code ?? res.status, msg),
        });
      }

      if (typeof parsed.code === "number" && parsed.code !== 0) {
        const msg = parsed.msg || `GeeLark error code ${parsed.code}`;
        throw new GeelarkApiError({
          message: msg,
          code: parsed.code,
          traceId: returnedTrace,
          httpStatus: res.status,
          hint: buildAuthHint(res.status, parsed.code, msg),
        });
      }

      return {
        data: (parsed.data ?? ({} as T)) as T,
        traceId: returnedTrace,
        raw: parsed,
      };
    } catch (err) {
      if (err instanceof GeelarkApiError) throw err;
      if (options?.retry && attempt < maxAttempts) {
        await sleep(500 * Math.pow(2, attempt - 1));
        continue;
      }
      const message = err instanceof Error ? err.message : String(err);
      throw new GeelarkApiError({
        message: `GeeLark request failed: ${message}`,
        code: "NETWORK_ERROR",
        traceId,
        httpStatus: 502,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  throw new GeelarkApiError({
    message: "GeeLark request exhausted retries",
    code: "RETRY_EXHAUSTED",
    traceId,
    httpStatus: 502,
  });
}

export async function listGeelarkPhones(params?: {
  page?: number;
  pageSize?: number;
  openStatus?: number;
}): Promise<{ total: number; items: GeelarkPhoneItem[]; traceId: string }> {
  const payload: Record<string, unknown> = {
    page: params?.page ?? 1,
    pageSize: Math.min(Math.max(1, params?.pageSize ?? 50), 200),
  };
  if (typeof params?.openStatus === "number") {
    payload.openStatus = params.openStatus;
  }

  const { data, traceId } = await geelarkPost<{
    total?: number;
    items?: Record<string, unknown>[];
  }>("/open/v1/phone/list", payload, { retry: true });

  const items: GeelarkPhoneItem[] = (data.items ?? []).map((item) => {
    const proxy = item.proxy as Record<string, unknown> | undefined;
    const region =
      typeof item.country === "string"
        ? item.country
        : typeof item.proxyRegion === "string"
          ? item.proxyRegion
          : typeof proxy?.country === "string"
            ? proxy.country
            : "";
    return {
      id: String(item.id ?? ""),
      serialName: String(item.serialName ?? item.name ?? item.id ?? "Cloud Phone"),
      status: typeof item.status === "number" ? item.status : undefined,
      proxyRegion: region,
      raw: item,
    };
  });

  return {
    total: Number(data.total ?? items.length),
    items: items.filter((i) => i.id.length > 0),
    traceId,
  };
}

export async function requestGeelarkUploadUrl(fileType = "mp4"): Promise<{
  uploadUrl: string;
  resourceUrl: string;
  traceId: string;
}> {
  const { data, traceId } = await geelarkPost<{
    uploadUrl?: string;
    resourceUrl?: string;
  }>("/open/v1/upload/getUrl", { fileType: fileType.replace(/^\./, "").toLowerCase() }, { retry: true });

  if (!data.uploadUrl || !data.resourceUrl) {
    throw new GeelarkApiError({
      message: "GeeLark /open/v1/upload/getUrl did not return uploadUrl and resourceUrl.",
      code: "MISSING_UPLOAD_URLS",
      traceId,
      httpStatus: 502,
    });
  }

  return { uploadUrl: data.uploadUrl, resourceUrl: data.resourceUrl, traceId };
}

export async function uploadBinaryToGeelark(
  uploadUrl: string,
  bytes: Uint8Array,
  contentType = "video/mp4"
): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120_000);
  try {
    const res = await fetch(uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(bytes.byteLength),
      },
      body: Buffer.from(bytes),
      signal: controller.signal,
    });
    if (!res.ok) {
      const bodyText = await res.text().catch(() => "");
      throw new GeelarkApiError({
        message: `Uploading MP4 to GeeLark storage failed (HTTP ${res.status}): ${bodyText.slice(0, 160)}`,
        code: "UPLOAD_FAILED",
        traceId: crypto.randomUUID().toUpperCase(),
        httpStatus: res.status,
      });
    }
  } finally {
    clearTimeout(timer);
  }
}

export function buildGeelarkPublishPayload(params: {
  platform: Platform;
  phoneId: string;
  name: string;
  remark?: string;
  scheduleAtUnix: number;
  caption: string;
  videoUrl: string;
}): { endpointPath: string; body: Record<string, unknown> } {
  const cfg = getGeelarkConfigStatus();
  const cleanName = params.name.slice(0, 128);
  const cleanRemark = (params.remark ?? "Scheduled by UGC Foundry").slice(0, 200);

  if (params.platform === "instagram_reels") {
    return {
      endpointPath: cfg.endpoints.instagramReels,
      body: {
        name: cleanName,
        remark: cleanRemark,
        scheduleAt: params.scheduleAtUnix,
        id: params.phoneId,
        description: params.caption.slice(0, 2200),
        video: [params.videoUrl],
      },
    };
  }

  const body: Record<string, unknown> = {
    name: cleanName,
    remark: cleanRemark,
    scheduleAt: params.scheduleAtUnix,
    id: params.phoneId,
    title: params.caption.slice(0, 100),
    video: [params.videoUrl],
  };

  if (params.platform === "tiktok") {
    body.tiktokTitle = params.caption.slice(0, 4000);
  } else if (params.platform === "youtube_shorts") {
    body.youtubeTitle = params.caption.slice(0, 100);
  } else {
    body.instagramTitle = params.caption.slice(0, 2200);
  }

  return {
    endpointPath: cfg.endpoints.multi,
    body,
  };
}

export async function dispatchGeelarkPublishTask(params: {
  platform: Platform;
  phoneId: string;
  name: string;
  remark?: string;
  scheduleAtUnix: number;
  caption: string;
  videoUrl: string;
}): Promise<{
  taskId: string | null;
  endpointPath: string;
  traceId: string;
  raw: Record<string, unknown>;
}> {
  const { endpointPath, body } = buildGeelarkPublishPayload(params);
  // Intentionally no automatic retry to avoid double-posting.
  const { data, traceId, raw } = await geelarkPost<{ taskId?: string }>(endpointPath, body, {
    retry: false,
  });

  return {
    taskId: data.taskId ? String(data.taskId) : null,
    endpointPath,
    traceId,
    raw: raw as Record<string, unknown>,
  };
}

export async function queryGeelarkTasks(ids: string[]): Promise<{
  items: GeelarkTaskStatusItem[];
  traceId: string;
}> {
  if (ids.length === 0) {
    return { items: [], traceId: crypto.randomUUID().toUpperCase() };
  }

  const { data, traceId } = await geelarkPost<{
    items?: Record<string, unknown>[];
  }>("/open/v1/task/query", { ids }, { retry: true });

  const items: GeelarkTaskStatusItem[] = (data.items ?? []).map((item) => {
    const rawStatus = item.status !== undefined ? Number(item.status) : null;
    const failCode =
      item.failCode !== undefined
        ? (item.failCode as number | string)
        : item.resultCode !== undefined
          ? (item.resultCode as number | string)
          : null;
    const failDesc =
      typeof item.failDesc === "string"
        ? item.failDesc
        : typeof item.resultDesc === "string"
          ? item.resultDesc
          : null;
    return {
      taskId: String(item.id ?? item.taskId ?? ""),
      status: mapGeelarkNumericStatus(rawStatus),
      rawStatus,
      failCode,
      failDesc,
      raw: item,
    };
  });

  return { items: items.filter((i) => i.taskId.length > 0), traceId };
}
