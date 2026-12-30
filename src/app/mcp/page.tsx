"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Clipboard, Cpu, Play, Save, ShieldAlert } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { Badge, Panel } from "@/components/ui";
import type { AppSettings, McpLogEntry } from "@/lib/types";

interface ToolMeta {
  name: string;
  tier: "read" | "tier1_draft" | "tier2_gated";
  description: string;
  sampleArgs: Record<string, unknown>;
}

const AI_MODELS = [
  { group: "Google Gemini", id: "gemini-4-hydrogen", label: "gemini-4-hydrogen (free tier · most advanced)" },
  { group: "Google Gemini", id: "gemini-4-helium", label: "gemini-4-helium (Gemini 4 · may hit 503 spikes)" },
  { group: "Google Gemini", id: "gemini-3.8-flash", label: "gemini-3.8-flash (fast · may hit 503 spikes)" },
  { group: "Google Gemini", id: "gemini-3.5-flash", label: "gemini-3.5-flash (reliable fast fallback)" },
  { group: "Google Gemini", id: "gemini-2.5-flash", label: "gemini-2.5-flash (legacy)" },
  { group: "Anthropic Claude", id: "claude-sonnet-5-6", label: "claude-sonnet-5-6 (default)" },
  { group: "Anthropic Claude", id: "claude-opus-5-6", label: "claude-opus-5-6" },
  { group: "Anthropic Claude", id: "claude-haiku-5-5", label: "claude-haiku-5-5" },
  { group: "Anthropic Claude", id: "claude-sonnet-4-6", label: "claude-sonnet-4-6" },
];

export default function McpPage() {
  const { activeProduct, aiStatus, refresh: refreshWorkspace } = useWorkspace();
  const [tools, setTools] = useState<ToolMeta[]>([]);
  const [logs, setLogs] = useState<McpLogEntry[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [selectedTool, setSelectedTool] = useState("list_products");
  const [argsText, setArgsText] = useState("{}");
  const [resultText, setResultText] = useState("");
  const [running, setRunning] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [mRes, sRes] = await Promise.all([
      fetch("/api/mcp/test", { cache: "no-store" }),
      fetch("/api/settings", { cache: "no-store" }),
    ]);
    if (mRes.ok) {
      const mJson = await mRes.json();
      setTools(mJson.tools ?? []);
      setLogs(mJson.logs ?? []);
    }
    if (sRes.ok) {
      const sJson = await sRes.json();
      setSettings(sJson.settings);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("/api/mcp/test", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/settings", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([mJson, sJson]) => {
        if (cancelled) return;
        if (mJson) {
          setTools(mJson.tools ?? []);
          setLogs(mJson.logs ?? []);
        }
        if (sJson) setSettings(sJson.settings);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const selectTool = (meta: ToolMeta) => {
    setSelectedTool(meta.name);
    const hydrated = { ...meta.sampleArgs };
    if (activeProduct && "productId" in hydrated) {
      hydrated.productId = activeProduct.id;
    }
    setArgsText(JSON.stringify(hydrated, null, 2));
  };

  const runTool = async () => {
    setRunning(true);
    setResultText("");
    try {
      const parsedArgs = JSON.parse(argsText || "{}");
      const res = await fetch("/api/mcp/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toolName: selectedTool, args: parsedArgs }),
      });
      const json = await res.json();
      setResultText(JSON.stringify(json.payload ?? json, null, 2));
      await load();
      await refreshWorkspace();
    } catch (e) {
      setResultText(e instanceof Error ? e.message : "Invalid JSON args");
    } finally {
      setRunning(false);
    }
  };

  const saveSettings = async (patch: Partial<AppSettings>) => {
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const json = await res.json();
      setSettings(json.settings);
      setNotice("Settings saved.");
      await refreshWorkspace();
    }
  };

  const copyText = (key: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const stdioConfig = JSON.stringify(
    {
      mcpServers: {
        "ugc-foundry": {
          command: "npx",
          args: ["tsx", "mcp-server/index.ts"],
          cwd: "c:\\Users\\theal\\OneDrive\\Desktop\\ugc-foundry",
        },
      },
    },
    null,
    2
  );

  const httpConfig = JSON.stringify(
    {
      mcpServers: {
        "ugc-foundry-http": {
          type: "http",
          url: "http://localhost:3000/api/mcp",
        },
      },
    },
    null,
    2
  );

  return (
    <div className="space-y-6">
      <div>
        <span className="font-mono text-[11px] uppercase tracking-wider text-[#71717a]">
          17 Shared Tools · Stdio + Streamable HTTP
        </span>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">MCP & AI Console</h1>
        <p className="mt-0.5 text-sm text-[#a1a1aa]">
          Connect Claude Desktop, Claude Code, or Antigravity directly to your 3 B2C product
          profiles, diagnostic funnels, GeeLark publisher, and discard-and-improve engine.
        </p>
      </div>

      {/* Claude Engine & Safety Guardrails */}
      <Panel className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-sky-300" />
            <h2 className="text-sm font-medium">AI Runtime (Gemini / Claude) & Loop Guardrails</h2>
          </div>
          <Badge tone={aiStatus?.live ? "emerald" : "amber"}>
            {aiStatus?.live
              ? `Live (${aiStatus.provider} · ${aiStatus.model})`
              : "No API Key — Local Grounded Fallback"}
          </Badge>
        </div>

        <p className="text-xs text-[#a1a1aa]">
          Set <code className="rounded bg-[#1b1b22] px-1 py-0.5 font-mono text-[11px]">GEMINI_API_KEY</code>{" "}
          (or <code className="rounded bg-[#1b1b22] px-1 py-0.5 font-mono text-[11px]">GOOGLE_GENERATIVE_AI_API_KEY</code>),{" "}
          <code className="rounded bg-[#1b1b22] px-1 py-0.5 font-mono text-[11px]">AI_GATEWAY_API_KEY</code>, or{" "}
          <code className="rounded bg-[#1b1b22] px-1 py-0.5 font-mono text-[11px]">ANTHROPIC_API_KEY</code>{" "}
          in <code className="rounded bg-[#1b1b22] px-1 py-0.5 font-mono text-[11px]">.env.local</code>{" "}
          and restart <code className="rounded bg-[#1b1b22] px-1 py-0.5 font-mono text-[11px]">npm run dev</code>.
          If only a Gemini key is set, the engine auto-switches to{" "}
          <code className="rounded bg-[#1b1b22] px-1 py-0.5 font-mono text-[11px]">gemini-4-hydrogen</code>{" "}
          (with automatic fallback to <code className="rounded bg-[#1b1b22] px-1 py-0.5 font-mono text-[11px]">gemini-3.5-flash</code>).
        </p>

        {settings ? (
          <div className="grid gap-4 sm:grid-cols-4">
            <label className="space-y-1 text-xs">
              <span className="text-[#a1a1aa]">Active Model (Gemini / Claude)</span>
              <select
                value={settings.claudeModel}
                onChange={(e) => setSettings({ ...settings, claudeModel: e.target.value })}
                className={INPUT_CLS}
              >
                <optgroup label="Google Gemini">
                  {AI_MODELS.filter((m) => m.group === "Google Gemini").map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Anthropic Claude">
                  {AI_MODELS.filter((m) => m.group === "Anthropic Claude").map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[#a1a1aa]">Min Impressions Gate</span>
              <input
                type="number"
                value={settings.minImpressionsToJudge}
                onChange={(e) =>
                  setSettings({ ...settings, minImpressionsToJudge: Number(e.target.value) })
                }
                className={INPUT_CLS}
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[#a1a1aa]">Max Mutations / Run</span>
              <input
                type="number"
                min={1}
                max={10}
                value={settings.maxIterationsPerRun}
                onChange={(e) =>
                  setSettings({ ...settings, maxIterationsPerRun: Number(e.target.value) })
                }
                className={INPUT_CLS}
              />
            </label>
            <div className="flex flex-col justify-end gap-2">
              <button
                type="button"
                onClick={() => void saveSettings({ killSwitchActive: !settings.killSwitchActive })}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium ${
                  settings.killSwitchActive
                    ? "border-rose-500/50 bg-rose-500/15 text-rose-200"
                    : "border-[#2a2a35] bg-[#16161d] text-[#d4d4d8]"
                }`}
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                Kill Switch: {settings.killSwitchActive ? "ON" : "OFF"}
              </button>
            </div>
          </div>
        ) : null}

        {settings ? (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() =>
                void saveSettings({
                  claudeModel: settings.claudeModel,
                  minImpressionsToJudge: settings.minImpressionsToJudge,
                  maxIterationsPerRun: settings.maxIterationsPerRun,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950"
            >
              <Save className="h-3.5 w-3.5" />
              Save Guardrails
            </button>
            {notice ? <span className="text-xs text-emerald-300">{notice}</span> : null}
          </div>
        ) : null}
      </Panel>

      {/* Connection Snippets */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel className="p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium">Claude Desktop / Code (stdio)</h3>
            <button
              type="button"
              onClick={() => copyText("stdio", stdioConfig)}
              className="inline-flex items-center gap-1 text-xs text-sky-300 hover:text-sky-200"
            >
              {copiedKey === "stdio" ? <Check className="h-3 w-3" /> : <Clipboard className="h-3 w-3" />}
              {copiedKey === "stdio" ? "Copied" : "Copy"}
            </button>
          </div>
          <pre className="mt-3 overflow-x-auto rounded-lg border border-[#23232a] bg-[#0a0a0d] p-3 font-mono text-[11px] text-[#d4d4d8]">
            {stdioConfig}
          </pre>
        </Panel>

        <Panel className="p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium">Streamable HTTP Endpoint</h3>
            <button
              type="button"
              onClick={() => copyText("http", httpConfig)}
              className="inline-flex items-center gap-1 text-xs text-sky-300 hover:text-sky-200"
            >
              {copiedKey === "http" ? <Check className="h-3 w-3" /> : <Clipboard className="h-3 w-3" />}
              {copiedKey === "http" ? "Copied" : "Copy"}
            </button>
          </div>
          <pre className="mt-3 overflow-x-auto rounded-lg border border-[#23232a] bg-[#0a0a0d] p-3 font-mono text-[11px] text-[#d4d4d8]">
            {httpConfig}
          </pre>
        </Panel>
      </div>

      {/* Interactive MCP Tool Tester */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Panel className="space-y-1.5 p-4 lg:col-span-5">
          <div className="mb-2 text-xs font-medium text-[#d4d4d8]">
            MCP Tool Catalog ({tools.length})
          </div>
          {tools.map((t) => (
            <button
              key={t.name}
              type="button"
              onClick={() => selectTool(t)}
              className={`w-full rounded-lg border px-3 py-2 text-left transition ${
                selectedTool === t.name
                  ? "border-sky-500/45 bg-sky-500/10"
                  : "border-[#222229] bg-[#0c0c10] hover:border-[#32323e]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-[#f4f4f5]">{t.name}</span>
                <Badge
                  tone={
                    t.tier === "tier2_gated"
                      ? "rose"
                      : t.tier === "tier1_draft"
                        ? "emerald"
                        : "neutral"
                  }
                >
                  {t.tier}
                </Badge>
              </div>
              <p className="mt-0.5 text-[11px] text-[#71717a]">{t.description}</p>
            </button>
          ))}
        </Panel>

        <Panel className="space-y-3 p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h3 className="font-mono text-sm font-medium text-[#f4f4f5]">{selectedTool}</h3>
            <button
              type="button"
              disabled={running}
              onClick={() => void runTool()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-sky-400"
            >
              <Play className="h-3 w-3" />
              {running ? "Running..." : "Execute Tool"}
            </button>
          </div>
          <label className="block space-y-1 text-xs">
            <span className="text-[#71717a]">Arguments (JSON)</span>
            <textarea
              rows={7}
              value={argsText}
              onChange={(e) => setArgsText(e.target.value)}
              className="w-full rounded-lg border border-[#282832] bg-[#0a0a0d] p-3 font-mono text-[11px] text-[#e4e4e7]"
            />
          </label>
          <div className="space-y-1 text-xs">
            <span className="text-[#71717a]">Output</span>
            <pre className="max-h-[300px] overflow-auto rounded-lg border border-[#23232a] bg-[#0a0a0d] p-3 font-mono text-[11px] text-emerald-200">
              {resultText || "// Click Execute Tool to inspect live MCP response"}
            </pre>
          </div>
        </Panel>
      </div>

      {/* Audit Log */}
      <Panel className="p-5">
        <h3 className="text-sm font-medium">MCP Invocation Log</h3>
        <div className="mt-3 space-y-1.5">
          {logs.length === 0 ? (
            <p className="text-xs text-[#71717a]">No invocations recorded yet.</p>
          ) : (
            logs.slice(0, 12).map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#202028] bg-[#0c0c10] px-3 py-2 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="font-mono text-[#f4f4f5]">{log.toolName}</span>
                  <Badge tone="sky">{log.transport}</Badge>
                  <Badge tone={log.status === "ok" ? "emerald" : "rose"}>{log.status}</Badge>
                  <span className="truncate text-[11px] text-[#a1a1aa]">{log.summary}</span>
                </div>
                <span className="font-mono text-[10px] text-[#71717a]">{log.durationMs}ms</span>
              </div>
            ))
          )}
        </div>
      </Panel>
    </div>
  );
}

const INPUT_CLS =
  "w-full rounded-lg border border-[#282832] bg-[#0b0b0f] px-3 py-2 text-xs text-[#f4f4f5]";
