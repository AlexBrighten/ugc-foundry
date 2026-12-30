"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clipboard,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  Send,
  Smartphone,
  Trash2,
  Upload,
} from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { Badge, EmptyState, Panel } from "@/components/ui";
import type { GeelarkProfile, GeelarkTask, Platform, UgcHook } from "@/lib/types";

interface ConfigInfo {
  configured: boolean;
  baseUrl: string;
  enforce1080p: boolean;
  hasWebhookSecret: boolean;
  endpoints: {
    multi: string;
    instagramReels: string;
  };
}

interface LivePhone {
  id: string;
  serialName: string;
  status?: number;
  proxyRegion?: string;
}

const TASK_TONE: Record<GeelarkTask["status"], "neutral" | "sky" | "amber" | "emerald" | "rose"> = {
  draft: "neutral",
  dry_run: "sky",
  uploading: "amber",
  waiting: "amber",
  executing: "amber",
  succeeded: "emerald",
  failed: "rose",
  canceled: "neutral",
};

function GeeLarkInner() {
  const searchParams = useSearchParams();
  const initialHookParam = searchParams.get("hookId") ?? "";
  const { activeProduct, settings } = useWorkspace();

  const [config, setConfig] = useState<ConfigInfo | null>(null);
  const [ffprobeAvailable, setFfprobeAvailable] = useState<boolean>(false);
  const [mappings, setMappings] = useState<GeelarkProfile[]>([]);
  const [livePhones, setLivePhones] = useState<LivePhone[]>([]);
  const [hooks, setHooks] = useState<UgcHook[]>([]);
  const [tasks, setTasks] = useState<GeelarkTask[]>([]);

  const [syncingPhones, setSyncingPhones] = useState(false);
  const [refreshingTasks, setRefreshingTasks] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const [manualPhoneId, setManualPhoneId] = useState("");
  const [manualPhoneName, setManualPhoneName] = useState("");
  const [manualPlatform, setManualPlatform] = useState<Platform>("instagram_reels");

  const [selectedHookId, setSelectedHookId] = useState(initialHookParam);
  const [publishPlatform, setPublishPlatform] = useState<Platform>("instagram_reels");
  const [publishPhoneId, setPublishPhoneId] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [scheduledAt, setScheduledAt] = useState("");
  const [captionOverride, setCaptionOverride] = useState("");
  const [dryRun, setDryRun] = useState(true);
  const [approved, setApproved] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);
  const [errorBox, setErrorBox] = useState<{ message: string; hint?: string; traceId?: string } | null>(null);
  const [previewJson, setPreviewJson] = useState<string>("");
  const [showKeyGuide, setShowKeyGuide] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  const envSnippet = [
    "GEELARK_API_TOKEN=your_copied_bearer_token_here",
    "GEELARK_BASE_URL=https://openapi.geelark.com",
    "GEELARK_ENFORCE_1080P=true",
  ].join("\n");

  const copyEnvSnippet = () => {
    void navigator.clipboard.writeText(envSnippet);
    setCopiedSnippet(true);
    setTimeout(() => setCopiedSnippet(false), 1500);
  };

  const loadAll = useCallback(async () => {
    if (!activeProduct) return;
    const [pRes, hRes, tRes] = await Promise.all([
      fetch(`/api/geelark/phones?productId=${encodeURIComponent(activeProduct.id)}`, {
        cache: "no-store",
      }),
      fetch(`/api/hooks?productId=${encodeURIComponent(activeProduct.id)}`, {
        cache: "no-store",
      }),
      fetch(`/api/geelark/tasks?productId=${encodeURIComponent(activeProduct.id)}`, {
        cache: "no-store",
      }),
    ]);

    if (pRes.ok) {
      const pj = await pRes.json();
      setConfig(pj.config ?? null);
      setFfprobeAvailable(Boolean(pj.ffprobeAvailable));
      setMappings(pj.mappings ?? []);
    }
    if (hRes.ok) {
      const hj = await hRes.json();
      const loadedHooks: UgcHook[] = hj.hooks ?? [];
      setHooks(loadedHooks);
      if (loadedHooks.length > 0 && !selectedHookId) {
        const preferred =
          loadedHooks.find((h) => h.status === "winner" || h.status === "staged") ??
          loadedHooks[0];
        setSelectedHookId(preferred.id);
        setPublishPlatform(preferred.platform);
      }
    }
    if (tRes.ok) {
      const tj = await tRes.json();
      setTasks(tj.tasks ?? []);
    }
  }, [activeProduct, selectedHookId]);

  useEffect(() => {
    if (!activeProduct) return;
    let cancelled = false;
    Promise.all([
      fetch(`/api/geelark/phones?productId=${encodeURIComponent(activeProduct.id)}`, {
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : null)),
      fetch(`/api/hooks?productId=${encodeURIComponent(activeProduct.id)}`, {
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : null)),
      fetch(`/api/geelark/tasks?productId=${encodeURIComponent(activeProduct.id)}`, {
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([pj, hj, tj]) => {
        if (cancelled) return;
        if (pj) {
          setConfig(pj.config ?? null);
          setFfprobeAvailable(Boolean(pj.ffprobeAvailable));
          setMappings(pj.mappings ?? []);
        }
        if (hj) {
          const loadedHooks: UgcHook[] = hj.hooks ?? [];
          setHooks(loadedHooks);
          const pick =
            (initialHookParam && loadedHooks.find((h) => h.id === initialHookParam)) ||
            loadedHooks.find((h) => h.status === "winner" || h.status === "staged") ||
            loadedHooks[0];
          if (pick) {
            setSelectedHookId(pick.id);
            setPublishPlatform(pick.platform);
          }
        }
        if (tj) setTasks(tj.tasks ?? []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeProduct, initialHookParam]);

  const syncPhones = async () => {
    if (!activeProduct) return;
    setSyncingPhones(true);
    setErrorBox(null);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/geelark/phones?productId=${encodeURIComponent(activeProduct.id)}&refresh=1`,
        { cache: "no-store" }
      );
      const data = await res.json();
      setConfig(data.config ?? config);
      setMappings(data.mappings ?? mappings);
      if (res.ok) {
        setLivePhones(data.livePhones ?? []);
        setNotice(`Connected to GeeLark! Found ${(data.livePhones ?? []).length} cloud phone(s).`);
      } else {
        setLivePhones([]);
        setErrorBox({
          message: data.liveError?.message || data.error || "Failed to connect to GeeLark.",
          hint: data.liveError?.hint,
          traceId: data.liveError?.traceId,
        });
      }
    } finally {
      setSyncingPhones(false);
    }
  };

  const bindPhone = async (phoneId: string, phoneName: string, platform: Platform, proxyRegion?: string) => {
    if (!activeProduct || !phoneId.trim()) return;
    setErrorBox(null);
    const res = await fetch("/api/geelark/phones", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productId: activeProduct.id,
        phoneId: phoneId.trim(),
        phoneName: phoneName.trim(),
        platform,
        proxyRegion: proxyRegion ?? "",
      }),
    });
    if (res.ok) {
      setNotice(`Bound phone ${phoneName || phoneId} to ${activeProduct.name} (${platform}).`);
      setManualPhoneId("");
      setManualPhoneName("");
      await loadAll();
    } else {
      const data = await res.json().catch(() => ({}));
      setErrorBox({ message: data.error || "Could not save phone binding." });
    }
  };

  const unbindPhone = async (phoneId: string) => {
    const res = await fetch(`/api/geelark/phones?phoneId=${encodeURIComponent(phoneId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setNotice(`Removed phone mapping ${phoneId}.`);
      await loadAll();
    }
  };

  const refreshTasks = async () => {
    if (!activeProduct) return;
    setRefreshingTasks(true);
    setErrorBox(null);
    try {
      const res = await fetch(
        `/api/geelark/tasks?productId=${encodeURIComponent(activeProduct.id)}&refresh=1`,
        { cache: "no-store" }
      );
      const data = await res.json();
      setTasks(data.tasks ?? []);
      if (res.ok) {
        setNotice(`Refreshed ${data.refreshedCount ?? 0} active task(s).`);
      } else {
        setErrorBox({
          message: data.refreshError?.message || "Failed to refresh tasks.",
          hint: data.refreshError?.hint,
          traceId: data.refreshError?.traceId,
        });
      }
    } finally {
      setRefreshingTasks(false);
    }
  };

  const handlePublish = async () => {
    if (!activeProduct || !selectedHookId) return;
    setPublishing(true);
    setErrorBox(null);
    setNotice(null);
    setPreviewJson("");

    try {
      const scheduledAtIso = scheduledAt ? new Date(scheduledAt).toISOString() : undefined;
      let res: Response;

      if (selectedFile) {
        const form = new FormData();
        form.set("file", selectedFile);
        form.set("productId", activeProduct.id);
        form.set("hookId", selectedHookId);
        form.set("platform", publishPlatform);
        if (publishPhoneId.trim()) form.set("phoneId", publishPhoneId.trim());
        if (captionOverride.trim()) form.set("captionOverride", captionOverride.trim());
        if (scheduledAtIso) form.set("scheduledAtIso", scheduledAtIso);
        form.set("dryRun", dryRun ? "true" : "false");
        form.set("approved", approved ? "true" : "false");
        res = await fetch("/api/geelark/publish", { method: "POST", body: form });
      } else {
        res = await fetch("/api/geelark/publish", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productId: activeProduct.id,
            hookId: selectedHookId,
            platform: publishPlatform,
            phoneId: publishPhoneId.trim() || undefined,
            videoUrl: videoUrl.trim() || undefined,
            captionOverride: captionOverride.trim() || undefined,
            scheduledAtIso,
            dryRun,
            approved,
          }),
        });
      }

      const data = await res.json();
      if (!res.ok) {
        setErrorBox({
          message: data.error || "Publish failed.",
          hint: data.hint,
          traceId: data.traceId,
        });
        return;
      }

      setPreviewJson(JSON.stringify(data.previewPayload ?? data, null, 2));
      const warnSuffix =
        Array.isArray(data.warnings) && data.warnings.length > 0
          ? ` Warnings: ${data.warnings.join(" | ")}`
          : "";
      setNotice(
        `${data.task.dryRun ? "Dry-run preview saved" : "Scheduled live on GeeLark"} (${data.task.platform}).${warnSuffix}`
      );
      await loadAll();
    } finally {
      setPublishing(false);
    }
  };

  if (!activeProduct) {
    return (
      <EmptyState
        icon={<Smartphone className="h-5 w-5" />}
        title="Add a B2C product profile first"
        description="Create a product in the onboarding wizard so you can map GeeLark cloud phones and schedule 1080×1920 hooks."
        action={
          <Link
            href="/onboarding"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950"
          >
            <Plus className="h-3.5 w-3.5" />
            Launch Wizard
          </Link>
        }
      />
    );
  }

  const selectedHook = hooks.find((h) => h.id === selectedHookId) ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#f4f4f5]">
            GeeLark Cloud Phones
          </h1>
          <p className="mt-1 text-xs text-[#a1a1aa]">
            Connect <span className="font-medium text-[#e4e4e7]">{activeProduct.name}</span> to
            GeeLark Open API, validate 1080×1920 MP4s, and schedule approved hooks with dry-run &
            kill-switch guardrails.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowKeyGuide((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2e2e3b] bg-[#16161d] px-3 py-2 text-xs font-medium text-[#e4e4e7] transition hover:border-emerald-500/40"
          >
            <KeyRound className="h-3.5 w-3.5 text-amber-300" />
            {showKeyGuide ? "Hide Key Guide" : "How to Get API Key"}
          </button>

          <button
            type="button"
            disabled={syncingPhones}
            onClick={() => void syncPhones()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-60"
          >
            {syncingPhones ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Test & Sync Phones
          </button>
        </div>
      </div>

      {/* Status strip */}
      <Panel className="grid gap-3 p-4 sm:grid-cols-4">
        <div className="rounded-lg border border-[#23232a] bg-[#0c0c10] p-3">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#71717a]">
            API Token
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs font-medium text-[#f4f4f5]">
            <span
              className={`h-2 w-2 rounded-full ${
                config?.configured ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            {config?.configured ? "Configured" : "Missing in .env.local"}
          </div>
        </div>

        <div className="rounded-lg border border-[#23232a] bg-[#0c0c10] p-3">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#71717a]">
            1080p Probe (ffprobe)
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs font-medium text-[#f4f4f5]">
            <span
              className={`h-2 w-2 rounded-full ${
                ffprobeAvailable ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            {ffprobeAvailable ? "Installed & Active" : "Not installed"}
          </div>
        </div>

        <div className="rounded-lg border border-[#23232a] bg-[#0c0c10] p-3">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#71717a]">
            Mapped Phones
          </div>
          <div className="mt-1 text-xs font-medium text-[#f4f4f5]">
            {mappings.length} bound profile(s)
          </div>
        </div>

        <div className="rounded-lg border border-[#23232a] bg-[#0c0c10] p-3">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#71717a]">
            Guardrails
          </div>
          <div className="mt-1 text-xs font-medium text-[#f4f4f5]">
            {settings?.killSwitchActive ? (
              <span className="text-rose-300">Kill Switch ON</span>
            ) : settings?.requireApprovalForTier2 ? (
              <span className="text-amber-300">Approval Required</span>
            ) : (
              <span className="text-emerald-300">Ready</span>
            )}
          </div>
        </div>
      </Panel>

      {!config?.configured || showKeyGuide ? (
        <Panel className="space-y-4 border-amber-500/30 bg-amber-500/5 p-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold text-amber-200">
              <KeyRound className="h-4 w-4" />
              How to get your GeeLark API Key (Bearer Token)
            </div>
            <Badge tone={config?.configured ? "emerald" : "amber"}>
              {config?.configured ? "Token detected" : "Setup required"}
            </Badge>
          </div>

          <ol className="list-decimal space-y-2 pl-5 text-[#e4e4e7] leading-relaxed">
            <li>
              Open the <strong>GeeLark desktop client</strong> on your computer and sign in to your
              paid workspace.
            </li>
            <li>
              In the left sidebar, click <strong>GeeHub</strong> → <strong>API</strong>.
            </li>
            <li>
              Find the <strong>Bearer Token</strong> row and click <strong>Copy</strong>.{" "}
              <span className="text-[#a1a1aa]">
                (Keep it private — never commit it to Git or paste it into public chats.)
              </span>
            </li>
            <li>
              Open or create{" "}
              <code className="rounded bg-black/50 px-1.5 py-0.5 font-mono text-[11px] text-emerald-200">
                .env.local
              </code>{" "}
              in your project root and paste the snippet below with your token.
            </li>
            <li>
              Restart{" "}
              <code className="rounded bg-black/50 px-1.5 py-0.5 font-mono text-[11px]">
                npm run dev
              </code>{" "}
              so Next.js reloads the env vars, then click <strong>Test &amp; Sync Phones</strong>{" "}
              above.
            </li>
          </ol>

          <div className="rounded-lg border border-[#2c2c38] bg-[#0a0a0e] p-3">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#71717a]">
                .env.local snippet
              </span>
              <button
                type="button"
                onClick={copyEnvSnippet}
                className="inline-flex items-center gap-1 rounded border border-[#2f2f3d] bg-[#16161e] px-2 py-1 text-[10px] font-medium text-[#e4e4e7] hover:border-emerald-500/40"
              >
                {copiedSnippet ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-300" />
                    Copied
                  </>
                ) : (
                  <>
                    <Clipboard className="h-3 w-3" />
                    Copy snippet
                  </>
                )}
              </button>
            </div>
            <pre className="overflow-x-auto font-mono text-[11px] text-emerald-200">
              {envSnippet}
            </pre>
          </div>

          <div className="grid gap-2 text-[11px] sm:grid-cols-2">
            <div className="rounded-md border border-amber-500/20 bg-black/25 p-2.5 text-[#d4d4d8]">
              <strong className="text-amber-200">Base plan note:</strong> If{" "}
              <strong>GeeHub → API</strong> is missing/locked or{" "}
              <strong>Test &amp; Sync Phones</strong> returns a{" "}
              <code className="font-mono">401</code>/<code className="font-mono">403</code>{" "}
              permission error, GeeLark may require upgrading from Base to <strong>Pro</strong> to
              enable Open API access.
            </div>
            <div className="rounded-md border border-[#2a2a36] bg-black/25 p-2.5 text-[#d4d4d8]">
              <strong className="text-sky-300">Optional 1080p auto-check:</strong> Install{" "}
              <code className="font-mono">ffmpeg</code> (Windows:{" "}
              <code className="rounded bg-black/40 px-1 font-mono text-[10px]">
                winget install Gyan.FFmpeg
              </code>
              ) to automatically probe uploaded MP4s for{" "}
              <code className="font-mono">1080×1920</code> H.264 clarity before upload.
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#a1a1aa]">
            <span>
              Official API reference:{" "}
              <a
                href="https://github.com/GeeLark/geelark-openapi"
                target="_blank"
                rel="noreferrer"
                className="text-sky-300 underline hover:text-sky-200"
              >
                github.com/GeeLark/geelark-openapi
              </a>
            </span>
            <span>·</span>
            <span>
              Keep <strong>Dry run</strong> checked until you verify your phone ID and caption.
            </span>
          </div>
        </Panel>
      ) : null}

      {notice ? (
        <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      {errorBox ? (
        <div className="space-y-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-3 text-xs text-rose-200">
          <div className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            {errorBox.message}
          </div>
          {errorBox.hint ? <p className="text-[#e4e4e7]">{errorBox.hint}</p> : null}
          {errorBox.traceId ? (
            <p className="font-mono text-[10px] text-rose-300/80">traceId: {errorBox.traceId}</p>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left column: Phone mapping */}
        <Panel className="space-y-4 p-5 lg:col-span-5">
          <div>
            <h2 className="text-sm font-semibold text-[#f4f4f5]">Cloud Phone Bindings</h2>
            <p className="mt-0.5 text-[11px] text-[#71717a]">
              Bind GeeLark phone IDs to {activeProduct.name} platforms.
            </p>
          </div>

          {livePhones.length > 0 ? (
            <div className="space-y-2">
              <div className="font-mono text-[10px] uppercase tracking-wider text-emerald-300">
                Live from GeeLark ({livePhones.length})
              </div>
              {livePhones.map((lp) => (
                <div
                  key={lp.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/25 bg-[#0c0c10] p-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium text-[#f4f4f5]">{lp.serialName}</div>
                    <div className="font-mono text-[10px] text-[#71717a]">
                      {lp.id} {lp.proxyRegion ? `· ${lp.proxyRegion}` : ""}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void bindPhone(lp.id, lp.serialName, manualPlatform, lp.proxyRegion)}
                    className="shrink-0 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[10px] font-medium text-emerald-200 hover:bg-emerald-500/20"
                  >
                    Bind ({manualPlatform.replace("_", " ")})
                  </button>
                </div>
              ))}
            </div>
          ) : null}

          <div className="space-y-2 rounded-lg border border-[#23232a] bg-[#0c0c10] p-3">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#71717a]">
              Manual Phone Binding
            </div>
            <input
              value={manualPhoneId}
              onChange={(e) => setManualPhoneId(e.target.value)}
              placeholder="GeeLark phone ID (e.g. 557536075321468390)"
              className="w-full rounded-md border border-[#2a2a35] bg-[#141419] px-2.5 py-1.5 text-xs text-[#f4f4f5]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                value={manualPhoneName}
                onChange={(e) => setManualPhoneName(e.target.value)}
                placeholder="Label (optional)"
                className="rounded-md border border-[#2a2a35] bg-[#141419] px-2.5 py-1.5 text-xs text-[#f4f4f5]"
              />
              <select
                value={manualPlatform}
                onChange={(e) => setManualPlatform(e.target.value as Platform)}
                className="rounded-md border border-[#2a2a35] bg-[#141419] px-2 py-1.5 text-xs text-[#f4f4f5]"
              >
                <option value="instagram_reels">Instagram Reels</option>
                <option value="youtube_shorts">YouTube Shorts</option>
                <option value="meta_feed">Meta Feed</option>
                <option value="tiktok">TikTok (legacy)</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => void bindPhone(manualPhoneId, manualPhoneName, manualPlatform)}
              className="w-full rounded-md border border-[#2e2e3b] bg-[#17171f] py-1.5 text-xs font-medium text-[#e4e4e7] hover:border-emerald-500/40"
            >
              Save Binding
            </button>
          </div>

          <div className="space-y-2">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#71717a]">
              Saved Mappings ({mappings.length})
            </div>
            {mappings.length === 0 ? (
              <p className="text-[11px] text-[#71717a]">
                No phones bound yet. Sync live phones above or enter a phone ID manually.
              </p>
            ) : (
              mappings.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#23232a] bg-[#0c0c10] p-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-medium text-[#f4f4f5]">
                        {m.phoneName || m.phoneId}
                      </span>
                      <Badge tone="sky">{m.platform.replace("_", " ")}</Badge>
                    </div>
                    <div className="font-mono text-[10px] text-[#71717a]">{m.phoneId}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void unbindPhone(m.phoneId)}
                    className="rounded p-1 text-[#71717a] hover:bg-rose-500/10 hover:text-rose-300"
                    title="Remove binding"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </Panel>

        {/* Right column: Publish Hook */}
        <Panel className="space-y-4 p-5 lg:col-span-7">
          <div>
            <h2 className="text-sm font-semibold text-[#f4f4f5]">
              Schedule 1080×1920 Hook to GeeLark
            </h2>
            <p className="mt-0.5 text-[11px] text-[#71717a]">
              Defaults to <strong>Dry Run</strong> so you can inspect the exact payload and FTC
              disclosure before dispatching to a cloud phone.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] text-[#a1a1aa]">Hook</label>
              <select
                value={selectedHookId}
                onChange={(e) => {
                  setSelectedHookId(e.target.value);
                  const h = hooks.find((x) => x.id === e.target.value);
                  if (h) setPublishPlatform(h.platform);
                }}
                className="w-full rounded-md border border-[#2a2a35] bg-[#0c0c10] px-2.5 py-2 text-xs text-[#f4f4f5]"
              >
                {hooks.length === 0 ? (
                  <option value="">No hooks yet — generate in UGC Studio</option>
                ) : (
                  hooks.map((h) => (
                    <option key={h.id} value={h.id}>
                      [{h.status}] {h.captionText.slice(0, 42)}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-[#a1a1aa]">Platform</label>
              <select
                value={publishPlatform}
                onChange={(e) => setPublishPlatform(e.target.value as Platform)}
                className="w-full rounded-md border border-[#2a2a35] bg-[#0c0c10] px-2.5 py-2 text-xs text-[#f4f4f5]"
              >
                <option value="instagram_reels">Instagram Reels (instagramPubReelsVideo)</option>
                <option value="youtube_shorts">YouTube Shorts (multiPlatformVideoDistribution)</option>
                <option value="meta_feed">Meta Feed</option>
                <option value="tiktok">TikTok (legacy)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-[#a1a1aa]">
                Phone ID override (optional if mapped)
              </label>
              <input
                value={publishPhoneId}
                onChange={(e) => setPublishPhoneId(e.target.value)}
                placeholder={
                  mappings.find((m) => m.platform === publishPlatform)?.phoneId ||
                  "Auto-uses mapped phone"
                }
                className="w-full rounded-md border border-[#2a2a35] bg-[#0c0c10] px-2.5 py-2 text-xs text-[#f4f4f5]"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-[#a1a1aa]">
                Schedule time (optional, defaults +5m)
              </label>
              <input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="w-full rounded-md border border-[#2a2a35] bg-[#0c0c10] px-2.5 py-2 text-xs text-[#f4f4f5]"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] text-[#a1a1aa]">
                Public HTTPS MP4 URL
              </label>
              <input
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="https://.../hook-1080p.mp4"
                className="w-full rounded-md border border-[#2a2a35] bg-[#0c0c10] px-2.5 py-2 text-xs text-[#f4f4f5]"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-[#a1a1aa]">
                Or upload local 1080×1920 MP4 (&lt;= 500 MB)
              </label>
              <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-md border border-dashed border-[#343442] bg-[#0c0c10] px-2.5 py-2 text-xs text-[#a1a1aa] hover:border-emerald-500/40 hover:text-[#f4f4f5]">
                <Upload className="h-3.5 w-3.5" />
                <span className="truncate">
                  {selectedFile
                    ? `${selectedFile.name} (${(selectedFile.size / (1024 * 1024)).toFixed(1)} MB)`
                    : "Choose .mp4 file"}
                </span>
                <input
                  type="file"
                  accept="video/mp4,.mp4"
                  className="hidden"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                />
              </label>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] text-[#a1a1aa]">
              Caption override (optional — defaults to hook caption + FTC disclosure)
            </label>
            <textarea
              rows={2}
              value={captionOverride}
              onChange={(e) => setCaptionOverride(e.target.value)}
              placeholder={selectedHook ? `${selectedHook.captionText} (+ FTC disclosure)` : ""}
              className="w-full rounded-md border border-[#2a2a35] bg-[#0c0c10] px-2.5 py-2 text-xs text-[#f4f4f5]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#23232a] bg-[#0c0c10] p-3 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex cursor-pointer items-center gap-2 text-[#e4e4e7]">
                <input
                  type="checkbox"
                  checked={dryRun}
                  onChange={(e) => setDryRun(e.target.checked)}
                />
                <span>Dry run (preview only)</span>
              </label>
              {!dryRun ? (
                <label className="flex cursor-pointer items-center gap-2 text-amber-200">
                  <input
                    type="checkbox"
                    checked={approved}
                    onChange={(e) => setApproved(e.target.checked)}
                  />
                  <span>I approve live posting</span>
                </label>
              ) : null}
            </div>

            <button
              type="button"
              disabled={publishing || !selectedHookId}
              onClick={() => void handlePublish()}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {publishing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              {dryRun ? "Run Dry-Run Preview" : "Schedule Live on GeeLark"}
            </button>
          </div>

          {previewJson ? (
            <pre className="max-h-56 overflow-auto rounded-lg border border-[#23232a] bg-[#09090b] p-3 font-mono text-[11px] text-emerald-200">
              {previewJson}
            </pre>
          ) : null}
        </Panel>
      </div>

      {/* Tasks table */}
      <Panel className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#f4f4f5]">Dispatch History & Task Status</h2>
            <p className="text-[11px] text-[#71717a]">
              Latest {tasks.length} dry-run and live GeeLark publish task(s).
            </p>
          </div>
          <button
            type="button"
            disabled={refreshingTasks}
            onClick={() => void refreshTasks()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#2e2e3b] bg-[#16161d] px-3 py-1.5 text-xs text-[#e4e4e7] hover:border-emerald-500/40"
          >
            {refreshingTasks ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Refresh Status
          </button>
        </div>

        {tasks.length === 0 ? (
          <p className="text-xs text-[#71717a]">No tasks logged yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#23232a] font-mono text-[10px] uppercase tracking-wider text-[#71717a]">
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Platform</th>
                  <th className="py-2 pr-3">Phone</th>
                  <th className="py-2 pr-3">Caption</th>
                  <th className="py-2 pr-3">1080p Check</th>
                  <th className="py-2 pr-3">Task / Trace ID</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1f1f26]">
                {tasks.map((t) => (
                  <tr key={t.id} className="align-top">
                    <td className="py-2.5 pr-3">
                      <Badge tone={TASK_TONE[t.status]}>{t.status}</Badge>
                      {t.lastError ? (
                        <div className="mt-1 max-w-[180px] text-[10px] text-rose-300">
                          {t.lastError}
                        </div>
                      ) : null}
                    </td>
                    <td className="py-2.5 pr-3 text-[#d4d4d8]">
                      {t.platform.replace("_", " ")}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-[#a1a1aa]">
                      {t.phoneId}
                    </td>
                    <td className="max-w-[240px] py-2.5 pr-3 text-[#d4d4d8]">
                      <div className="line-clamp-2">{t.caption}</div>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[10px] text-[#a1a1aa]">
                      {t.width && t.height
                        ? `${t.width}×${t.height}${t.codec ? ` · ${t.codec}` : ""}`
                        : "unprobed"}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[10px] text-[#71717a]">
                      {t.taskId ? <div>task: {t.taskId}</div> : <div>dry-run</div>}
                      <div className="truncate">trace: {t.traceId.slice(0, 12)}…</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

export default function GeeLarkPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-20 text-xs text-[#71717a]">
          Loading GeeLark console...
        </div>
      }
    >
      <GeeLarkInner />
    </Suspense>
  );
}
