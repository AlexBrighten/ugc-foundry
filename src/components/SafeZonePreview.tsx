"use client";

import { useState } from "react";
import { Eye, EyeOff, Volume2 } from "lucide-react";
import type { StoryboardBeat, UgcHook } from "@/lib/types";
import { FORMAT_BY_ID } from "@/lib/marketing/catalog";

/**
 * 9:16 vertical video safe-zone previewer obeying marketingskills
 * short-form-video-specs.md (1080x1920, safe band 720x1200 from y=220..1420).
 */
export function SafeZonePreview({ hook }: { hook: UgcHook }) {
  const [showOverlay, setShowOverlay] = useState(true);
  const [beatIdx, setBeatIdx] = useState(0);

  const beats: StoryboardBeat[] =
    hook.storyboard.length > 0
      ? hook.storyboard
      : [
          {
            timeRange: "0–3s",
            beat: "hook",
            visual: hook.visualAction,
            spoken: hook.spokenLine,
            caption: hook.captionText,
            editorNote: "",
          },
        ];

  const activeBeat = beats[Math.min(beatIdx, beats.length - 1)];
  const format = FORMAT_BY_ID.get(hook.formatId);

  // Convert 1080x1920 margins to percentages
  const topPct = (220 / 1920) * 100; // 11.46%
  const bottomPct = (500 / 1920) * 100; // 26.04%
  const sidePct = (180 / 1080) * 100; // 16.67%

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="text-[11px] font-medium uppercase tracking-wider text-[#71717a]">
          9:16 Safe-Zone Preview (1080×1920)
        </div>
        <button
          type="button"
          onClick={() => setShowOverlay((v) => !v)}
          className="inline-flex items-center gap-1 rounded-md border border-[#2a2a35] bg-[#16161d] px-2 py-1 text-[10px] font-medium text-[#d4d4d8] hover:border-[#3e3e4d]"
        >
          {showOverlay ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
          {showOverlay ? "Hide UI Zones" : "Show UI Zones"}
        </button>
      </div>

      {/* Phone frame */}
      <div className="relative mx-auto aspect-[9/16] w-full max-w-[260px] overflow-hidden rounded-[22px] border border-[#343440] bg-gradient-to-b from-[#1a1f24] via-[#13141a] to-[#0b0b0e] shadow-2xl">
        {/* Background visual direction */}
        <div className="absolute inset-0 flex flex-col items-center justify-center px-10 pb-20 pt-10 text-center">
          <div className="rounded-lg border border-white/10 bg-black/40 px-2.5 py-1 font-mono text-[9px] uppercase tracking-widest text-[#a1a1aa]">
            {activeBeat.timeRange} · {activeBeat.beat.replace("_", " ")}
          </div>

          {/* Static Reels/Shorts caption inside safe band */}
          <p className="tiktok-caption mt-4 max-w-[165px] break-words text-[17px]">
            {activeBeat.caption || hook.captionText}
          </p>

          <p className="mt-4 max-w-[175px] rounded-lg border border-white/10 bg-black/45 px-2.5 py-2 text-[10px] leading-snug text-[#d4d4d8]">
            {activeBeat.visual}
          </p>
        </div>

        {/* Spoken audio chip inside lower safe zone */}
        <div
          className="absolute left-[17%] right-[17%] flex items-start gap-1.5 rounded-md border border-sky-400/25 bg-black/65 px-2 py-1.5 text-[9px] leading-tight text-sky-100 backdrop-blur-sm"
          style={{ bottom: `${bottomPct + 2}%` }}
        >
          <Volume2 className="mt-0.5 h-3 w-3 shrink-0 text-sky-300" />
          <span className="line-clamp-3">&ldquo;{activeBeat.spoken}&rdquo;</span>
        </div>

        {/* FTC disclosure pill */}
        <div
          className="absolute left-[18%] rounded bg-black/60 px-1.5 py-0.5 font-mono text-[8px] text-amber-200"
          style={{ top: `${topPct + 1.5}%` }}
        >
          {hook.ftcDisclosure ? "#ad" : "organic"} · {format?.name ?? hook.formatId}
        </div>

        {/* Platform UI Danger Zone Overlay */}
        {showOverlay ? (
          <>
            <div
              className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-center border-b border-dashed border-rose-400/50 bg-rose-500/12 font-mono text-[8px] text-rose-200"
              style={{ height: `${topPct}%` }}
            >
              TOP 220px (tabs / handle)
            </div>
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center justify-end border-t border-dashed border-rose-400/50 bg-rose-500/12 pb-3 font-mono text-[8px] text-rose-200"
              style={{ height: `${bottomPct}%` }}
            >
              <span>BOTTOM 500px (caption / CTA / audio)</span>
            </div>
            <div
              className="pointer-events-none absolute left-0 border-r border-dashed border-rose-400/35 bg-rose-500/8"
              style={{ top: `${topPct}%`, bottom: `${bottomPct}%`, width: `${sidePct}%` }}
            />
            <div
              className="pointer-events-none absolute right-0 flex flex-col items-center justify-end gap-2 border-l border-dashed border-rose-400/35 bg-rose-500/8 pb-4"
              style={{ top: `${topPct}%`, bottom: `${bottomPct}%`, width: `${sidePct}%` }}
            >
              <span className="h-4 w-4 rounded-full bg-white/15" />
              <span className="h-4 w-4 rounded-full bg-white/15" />
              <span className="h-4 w-4 rounded-full bg-white/15" />
            </div>
          </>
        ) : null}
      </div>

      {/* Beat scrubber */}
      {beats.length > 1 ? (
        <div className="flex flex-wrap justify-center gap-1">
          {beats.map((b, i) => (
            <button
              key={`${b.timeRange}-${i}`}
              type="button"
              onClick={() => setBeatIdx(i)}
              className={`rounded-md border px-2 py-1 font-mono text-[10px] transition ${
                i === beatIdx
                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-200"
                  : "border-[#262630] bg-[#121217] text-[#71717a] hover:text-[#d4d4d8]"
              }`}
            >
              {b.timeRange}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
