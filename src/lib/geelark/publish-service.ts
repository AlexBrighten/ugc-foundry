import crypto from "node:crypto";
import {
  createGeelarkTask,
  getAppSettings,
  getHook,
  getProduct,
  listGeelarkProfiles,
} from "@/lib/db/repository";
import {
  buildGeelarkPublishPayload,
  dispatchGeelarkPublishTask,
  getGeelarkConfigStatus,
  requestGeelarkUploadUrl,
  uploadBinaryToGeelark,
} from "@/lib/geelark/client";
import { inspectMp4Buffer } from "@/lib/geelark/media-check";
import type { GeelarkMediaCheck, GeelarkTask, Platform } from "@/lib/types";

export interface PublishHookInput {
  productId: string;
  hookId: string;
  phoneId?: string;
  platform?: Platform;
  videoUrl?: string;
  fileBytes?: Uint8Array;
  fileName?: string;
  captionOverride?: string;
  scheduledAtIso?: string;
  dryRun?: boolean;
  approved?: boolean;
}

export interface PublishHookResult {
  task: GeelarkTask;
  mediaCheck: GeelarkMediaCheck | null;
  previewPayload: {
    endpointPath: string;
    body: Record<string, unknown>;
  };
  warnings: string[];
}

export function composeGeelarkCaption(params: {
  captionText: string;
  ftcDisclosure: string;
  override?: string;
}): string {
  const base = (params.override?.trim() || params.captionText.trim()).trim();
  const disclosure = params.ftcDisclosure.trim();
  if (!disclosure) return base;
  const lowerBase = base.toLowerCase();
  if (lowerBase.includes("#ad") || lowerBase.includes("paid partnership")) {
    return base;
  }
  const tag = disclosure.toLowerCase().includes("#ad") ? "#ad" : disclosure;
  return base ? `${base}\n\n${tag}` : tag;
}

export async function publishHookToGeelark(input: PublishHookInput): Promise<PublishHookResult> {
  const product = getProduct(input.productId);
  if (!product) {
    throw new Error("Product not found.");
  }
  const hook = getHook(input.hookId);
  if (!hook || hook.productId !== product.id) {
    throw new Error("Hook not found for this product.");
  }

  const settings = getAppSettings();
  const cfg = getGeelarkConfigStatus();
  const dryRun = input.dryRun !== false;
  const warnings: string[] = [];

  if (!dryRun && settings.killSwitchActive) {
    throw new Error(
      "Evolution/automation kill switch is ON. Disable it in /mcp before live GeeLark publishing."
    );
  }
  if (!dryRun && settings.requireApprovalForTier2 && input.approved !== true) {
    throw new Error(
      "Tier 2 approval guardrail is enabled. Pass approved: true (or run with dryRun: true first)."
    );
  }

  const platform: Platform = input.platform ?? hook.platform;
  const mappedProfile = listGeelarkProfiles(product.id).find(
    (p) => p.platform === platform && p.isActive
  );
  const phoneId = input.phoneId?.trim() || mappedProfile?.phoneId || "";
  if (!phoneId && !dryRun) {
    throw new Error(
      `No GeeLark cloud phone mapped for ${product.name} (${platform}). Sync and bind a phone on /geelark or pass phoneId.`
    );
  }
  const resolvedPhoneId = phoneId || "DRY_RUN_PHONE_ID";

  let mediaCheck: GeelarkMediaCheck | null = null;
  if (input.fileBytes) {
    mediaCheck = await inspectMp4Buffer(input.fileBytes);
    warnings.push(...mediaCheck.warnings);
    if (!mediaCheck.ok && (cfg.enforce1080p || !dryRun)) {
      throw new Error(`1080p media check failed: ${mediaCheck.errors.join(" ")}`);
    }
  } else if (input.videoUrl) {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(input.videoUrl.trim());
    } catch {
      throw new Error("Invalid videoUrl.");
    }
    if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
      throw new Error("videoUrl must use https:// (or http://).");
    }
    if (parsedUrl.protocol === "http:") {
      warnings.push("videoUrl uses http:// instead of https:// — GeeLark cloud phones prefer HTTPS URLs.");
    }
  } else if (!dryRun) {
    throw new Error("Provide either an MP4 file upload or a public videoUrl before live publishing.");
  }

  const scheduledDate = input.scheduledAtIso ? new Date(input.scheduledAtIso) : new Date(Date.now() + 5 * 60_000);
  if (Number.isNaN(scheduledDate.getTime())) {
    throw new Error("Invalid scheduledAtIso timestamp.");
  }
  const scheduleAtUnix = Math.floor(scheduledDate.getTime() / 1000);
  const caption = composeGeelarkCaption({
    captionText: hook.captionText,
    ftcDisclosure: hook.ftcDisclosure,
    override: input.captionOverride,
  });

  const placeholderVideoUrl =
    input.videoUrl?.trim() || "https://example.invalid/geelark-upload-placeholder.mp4";
  const taskName = `${product.slug}-${hook.id}-g${hook.generation}`.slice(0, 128);

  if (dryRun) {
    const previewPayload = buildGeelarkPublishPayload({
      platform,
      phoneId: resolvedPhoneId,
      name: taskName,
      remark: `Dry-run from UGC Foundry (${hook.formatId})`,
      scheduleAtUnix,
      caption,
      videoUrl: placeholderVideoUrl,
    });
    const traceId = crypto.randomUUID().toUpperCase();
    const task = createGeelarkTask({
      productId: product.id,
      hookId: hook.id,
      phoneId: resolvedPhoneId,
      platform,
      endpointPath: previewPayload.endpointPath,
      taskId: null,
      traceId,
      resourceUrl: input.videoUrl?.trim() ?? "",
      width: mediaCheck?.width ?? null,
      height: mediaCheck?.height ?? null,
      codec: mediaCheck?.codec ?? null,
      fileSizeBytes: mediaCheck?.fileSizeBytes ?? null,
      durationSec: mediaCheck?.durationSec ?? null,
      caption,
      ftcDisclosure: hook.ftcDisclosure,
      scheduledAt: scheduledDate.toISOString(),
      status: "dry_run",
      dryRun: true,
      rawResponse: { previewPayload, warnings },
    });
    return { task, mediaCheck, previewPayload, warnings };
  }

  let resourceUrl = input.videoUrl?.trim() || "";
  if (input.fileBytes) {
    const upload = await requestGeelarkUploadUrl("mp4");
    await uploadBinaryToGeelark(upload.uploadUrl, input.fileBytes, "video/mp4");
    resourceUrl = upload.resourceUrl;
  }

  const previewPayload = buildGeelarkPublishPayload({
    platform,
    phoneId: resolvedPhoneId,
    name: taskName,
    remark: `Published by UGC Foundry (${hook.formatId}, Gen ${hook.generation})`,
    scheduleAtUnix,
    caption,
    videoUrl: resourceUrl,
  });

  const dispatched = await dispatchGeelarkPublishTask({
    platform,
    phoneId: resolvedPhoneId,
    name: taskName,
    remark: `Published by UGC Foundry (${hook.formatId}, Gen ${hook.generation})`,
    scheduleAtUnix,
    caption,
    videoUrl: resourceUrl,
  });

  const task = createGeelarkTask({
    productId: product.id,
    hookId: hook.id,
    phoneId: resolvedPhoneId,
    platform,
    endpointPath: dispatched.endpointPath,
    taskId: dispatched.taskId,
    traceId: dispatched.traceId,
    resourceUrl,
    width: mediaCheck?.width ?? null,
    height: mediaCheck?.height ?? null,
    codec: mediaCheck?.codec ?? null,
    fileSizeBytes: mediaCheck?.fileSizeBytes ?? null,
    durationSec: mediaCheck?.durationSec ?? null,
    caption,
    ftcDisclosure: hook.ftcDisclosure,
    scheduledAt: scheduledDate.toISOString(),
    status: "waiting",
    dryRun: false,
    rawResponse: dispatched.raw,
  });

  return { task, mediaCheck, previewPayload, warnings };
}
