import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { VIDEO_EXPORT_SPEC_1080P } from "@/lib/marketing/catalog";
import type { GeelarkMediaCheck } from "@/lib/types";

const execFileAsync = promisify(execFile);

const MAX_BYTES = VIDEO_EXPORT_SPEC_1080P.geelarkMaxFileSizeMb * 1024 * 1024;
const MAX_DURATION_SEC = VIDEO_EXPORT_SPEC_1080P.geelarkMaxDurationSec;

export function hasMp4FtypHeader(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 12) return false;
  // ISO BMFF MP4 container starts with 4-byte size + "ftyp" at offset 4..8.
  return bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70;
}

export async function isFfprobeAvailable(): Promise<boolean> {
  try {
    await execFileAsync("ffprobe", ["-version"], { timeout: 5_000 });
    return true;
  } catch {
    return false;
  }
}

export function evaluateProbeJson(
  probeData: {
    streams?: Array<Record<string, unknown>>;
    format?: Record<string, unknown>;
  },
  fileSizeBytes: number
): GeelarkMediaCheck {
  const errors: string[] = [];
  const warnings: string[] = [];

  const videoStream = (probeData.streams ?? []).find((s) => s.codec_type === "video") ??
    (probeData.streams ?? [])[0];
  const width = videoStream?.width !== undefined ? Number(videoStream.width) : null;
  const height = videoStream?.height !== undefined ? Number(videoStream.height) : null;
  const codec = typeof videoStream?.codec_name === "string" ? videoStream.codec_name : null;
  const pixelFormat = typeof videoStream?.pix_fmt === "string" ? videoStream.pix_fmt : null;
  const durationSec =
    probeData.format?.duration !== undefined ? Number(probeData.format.duration) : null;
  const rawBitrate =
    videoStream?.bit_rate !== undefined
      ? Number(videoStream.bit_rate)
      : probeData.format?.bit_rate !== undefined
        ? Number(probeData.format.bit_rate)
        : null;
  const bitrateMbps =
    rawBitrate && Number.isFinite(rawBitrate) ? Number((rawBitrate / 1_000_000).toFixed(2)) : null;

  if (fileSizeBytes > MAX_BYTES) {
    errors.push(
      `File size ${(fileSizeBytes / (1024 * 1024)).toFixed(1)} MB exceeds GeeLark's ${VIDEO_EXPORT_SPEC_1080P.geelarkMaxFileSizeMb} MB limit.`
    );
  }
  if (width !== VIDEO_EXPORT_SPEC_1080P.width || height !== VIDEO_EXPORT_SPEC_1080P.height) {
    errors.push(
      `Expected native ${VIDEO_EXPORT_SPEC_1080P.width}×${VIDEO_EXPORT_SPEC_1080P.height} vertical video, got ${width ?? "?"}×${height ?? "?"}.`
    );
  }
  if (codec && codec !== "h264") {
    errors.push(`Expected H.264 (h264) video codec for cloud-phone compatibility, got ${codec}.`);
  }
  if (pixelFormat && pixelFormat !== VIDEO_EXPORT_SPEC_1080P.pixelFormat) {
    errors.push(
      `Expected ${VIDEO_EXPORT_SPEC_1080P.pixelFormat} SDR pixel format, got ${pixelFormat}.`
    );
  }
  if (durationSec !== null && durationSec > MAX_DURATION_SEC) {
    errors.push(
      `Duration ${durationSec.toFixed(1)}s exceeds GeeLark's ${MAX_DURATION_SEC}s (6 min) limit.`
    );
  }
  if (bitrateMbps !== null && bitrateMbps < 6) {
    warnings.push(
      `Bitrate is ${bitrateMbps} Mbps (below 6 Mbps). Consider re-exporting at 8–12 Mbps (30fps) or 12–15 Mbps (60fps) for sharper clarity.`
    );
  }

  return {
    ok: errors.length === 0,
    probed: true,
    width,
    height,
    codec,
    pixelFormat,
    durationSec: durationSec !== null && Number.isFinite(durationSec) ? durationSec : null,
    fileSizeBytes,
    bitrateMbps,
    errors,
    warnings,
  };
}

export async function inspectMp4Buffer(bytes: Uint8Array): Promise<GeelarkMediaCheck> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const fileSizeBytes = bytes.byteLength;

  if (fileSizeBytes === 0) {
    return {
      ok: false,
      probed: false,
      width: null,
      height: null,
      codec: null,
      pixelFormat: null,
      durationSec: null,
      fileSizeBytes: 0,
      bitrateMbps: null,
      errors: ["Uploaded file is empty."],
      warnings: [],
    };
  }

  if (fileSizeBytes > MAX_BYTES) {
    errors.push(
      `File size ${(fileSizeBytes / (1024 * 1024)).toFixed(1)} MB exceeds GeeLark's ${VIDEO_EXPORT_SPEC_1080P.geelarkMaxFileSizeMb} MB limit.`
    );
  }

  if (!hasMp4FtypHeader(bytes)) {
    errors.push("File does not look like a valid MP4 container (missing ISO ftyp header).");
  }

  if (errors.length > 0) {
    return {
      ok: false,
      probed: false,
      width: null,
      height: null,
      codec: null,
      pixelFormat: null,
      durationSec: null,
      fileSizeBytes,
      bitrateMbps: null,
      errors,
      warnings,
    };
  }

  const probeInstalled = await isFfprobeAvailable();
  if (!probeInstalled) {
    warnings.push(
      "ffprobe is not installed on this machine — skipped 1080×1920 / H.264 / duration probe. Install ffmpeg to enable automatic pre-upload verification."
    );
    return {
      ok: true,
      probed: false,
      width: null,
      height: null,
      codec: null,
      pixelFormat: null,
      durationSec: null,
      fileSizeBytes,
      bitrateMbps: null,
      errors,
      warnings,
    };
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ugc-mp4-probe-"));
  const tmpFile = path.join(tmpDir, "clip.mp4");
  try {
    fs.writeFileSync(tmpFile, bytes);
    const { stdout } = await execFileAsync(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "stream=codec_type,codec_name,width,height,pix_fmt,bit_rate",
        "-show_entries",
        "format=duration,bit_rate,size",
        "-of",
        "json",
        tmpFile,
      ],
      { timeout: 15_000, maxBuffer: 2 * 1024 * 1024 }
    );
    const parsed = JSON.parse(stdout) as {
      streams?: Array<Record<string, unknown>>;
      format?: Record<string, unknown>;
    };
    return evaluateProbeJson(parsed, fileSizeBytes);
  } catch (err) {
    warnings.push(
      `ffprobe could not inspect this clip (${err instanceof Error ? err.message : String(err)}).`
    );
    return {
      ok: true,
      probed: false,
      width: null,
      height: null,
      codec: null,
      pixelFormat: null,
      durationSec: null,
      fileSizeBytes,
      bitrateMbps: null,
      errors: [],
      warnings,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
