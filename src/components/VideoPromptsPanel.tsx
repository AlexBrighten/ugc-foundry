"use client";

import { useMemo, useState } from "react";
import { Check, Clipboard, Film } from "lucide-react";
import {
  VIDEO_PROMPT_TARGET_META,
  generateVideoPromptBundle,
  type VideoPromptMode,
  type VideoPromptTarget,
} from "@/lib/ai/video-prompts";
import type { ProductProfile, UgcHook } from "@/lib/types";

const TARGET_ORDER: VideoPromptTarget[] = ["geelark_aigc", "kling", "seedance", "veo"];

export function VideoPromptsPanel({
  hook,
  product,
}: {
  hook: UgcHook;
  product: Pick<ProductProfile, "name" | "category" | "oneLiner" | "targetAudience">;
}) {
  const [target, setTarget] = useState<VideoPromptTarget>("geelark_aigc");
  const [mode, setMode] = useState<VideoPromptMode>("image_to_video");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const bundle = useMemo(
    () => generateVideoPromptBundle({ hook, product, target, mode }),
    [hook, product, target, mode]
  );

  const copy = (id: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
  };

  return (
    <div className="space-y-3 rounded-lg border border-[#23232a] bg-[#0c0c10] p-4 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5 font-semibold text-[#f4f4f5]">
            <Film className="h-3.5 w-3.5 text-emerald-300" />
            AI Video Prompts (9:16 · 1080×1920)
          </div>
          <p className="mt-0.5 text-[11px] text-[#71717a]">
            {VIDEO_PROMPT_TARGET_META[target].hint}
          </p>
        </div>

        <button
          type="button"
          onClick={() => copy("bundle", bundle.markdown)}
          className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/20"
        >
          {copiedId === "bundle" ? (
            <>
              <Check className="h-3 w-3" />
              Copied Bundle
            </>
          ) : (
            <>
              <Clipboard className="h-3 w-3" />
              Copy All Prompts
            </>
          )}
        </button>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1 rounded-md border border-[#262630] bg-[#121218] p-1">
          {TARGET_ORDER.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTarget(t)}
              className={`rounded px-2 py-1 text-[10px] font-medium transition ${
                target === t
                  ? "bg-emerald-500/20 text-emerald-200"
                  : "text-[#a1a1aa] hover:text-[#f4f4f5]"
              }`}
            >
              {VIDEO_PROMPT_TARGET_META[t].label}
            </button>
          ))}
        </div>

        <div className="flex gap-1 rounded-md border border-[#262630] bg-[#121218] p-1">
          <button
            type="button"
            onClick={() => setMode("image_to_video")}
            className={`rounded px-2 py-1 text-[10px] font-medium transition ${
              mode === "image_to_video"
                ? "bg-[#272733] text-[#f4f4f5]"
                : "text-[#a1a1aa] hover:text-[#f4f4f5]"
            }`}
          >
            Image → Video
          </button>
          <button
            type="button"
            onClick={() => setMode("text_to_video")}
            className={`rounded px-2 py-1 text-[10px] font-medium transition ${
              mode === "text_to_video"
                ? "bg-[#272733] text-[#f4f4f5]"
                : "text-[#a1a1aa] hover:text-[#f4f4f5]"
            }`}
          >
            Text → Video
          </button>
        </div>
      </div>

      {/* Reference First-Frame Image Prompt */}
      <div className="rounded-md border border-[#262630] bg-[#111116] p-3">
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-sky-300">
            Reference Start-Frame Image Prompt (1080×1920)
          </span>
          <button
            type="button"
            onClick={() => copy("first-frame", bundle.firstFrameImagePrompt)}
            className="text-[10px] text-[#a1a1aa] hover:text-white"
          >
            {copiedId === "first-frame" ? "Copied" : "Copy"}
          </button>
        </div>
        <p className="text-[11px] leading-relaxed text-[#d4d4d8]">
          {bundle.firstFrameImagePrompt}
        </p>
      </div>

      {/* Per-beat Clip Prompts */}
      <div className="space-y-2">
        {bundle.clips.map((clip) => (
          <div
            key={`${clip.index}-${clip.beat}`}
            className="rounded-md border border-[#262630] bg-[#111116] p-3"
          >
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#e4e4e7]">
                Clip {clip.index} · {clip.timeRange} · {clip.beat.replace("_", " ")} ·{" "}
                <span className="text-emerald-300">{clip.clipDurationSec}s</span>
              </span>
              <button
                type="button"
                onClick={() => copy(`clip-${clip.index}`, clip.prompt)}
                className="text-[10px] text-[#a1a1aa] hover:text-white"
              >
                {copiedId === `clip-${clip.index}` ? "Copied" : "Copy Prompt"}
              </button>
            </div>
            <p className="text-[11px] leading-relaxed text-[#d4d4d8]">{clip.prompt}</p>
            <div className="mt-2 grid gap-1.5 border-t border-[#1e1e26] pt-2 text-[10px] text-[#a1a1aa] sm:grid-cols-2">
              <div>
                <span className="font-mono uppercase text-[#71717a]">VO:</span>{" "}
                &ldquo;{clip.voiceoverLine}&rdquo;
              </div>
              <div>
                <span className="font-mono uppercase text-[#71717a]">Overlay Caption:</span>{" "}
                {clip.captionOverlay}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Negative prompt */}
      {VIDEO_PROMPT_TARGET_META[target].supportsNegative ? (
        <div className="rounded-md border border-[#262630] bg-[#111116] p-2.5">
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-rose-300">
              Negative Prompt (Apply to every clip)
            </span>
            <button
              type="button"
              onClick={() => copy("negative", bundle.negativePrompt)}
              className="text-[10px] text-[#a1a1aa] hover:text-white"
            >
              {copiedId === "negative" ? "Copied" : "Copy"}
            </button>
          </div>
          <p className="text-[10px] leading-relaxed text-[#a1a1aa]">{bundle.negativePrompt}</p>
        </div>
      ) : null}
    </div>
  );
}
