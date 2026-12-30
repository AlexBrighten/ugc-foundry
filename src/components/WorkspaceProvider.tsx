"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { AppSettings, FunnelMetrics, McpLogEntry, ProductProfile } from "@/lib/types";

export interface ProductSummary {
  product: ProductProfile;
  counts: {
    groundedInputs: number;
    totalHooks: number;
    activeHooks: number;
    winners: number;
    discarded: number;
    runningExperiments: number;
  };
  metrics: FunnelMetrics;
}

export interface AiStatus {
  live: boolean;
  provider: "vercel_ai_gateway" | "anthropic_direct" | "google_gemini" | "local_heuristic";
  engine?: "claude" | "gemini" | "local_heuristic";
  model: string;
}

interface WorkspaceContextValue {
  loading: boolean;
  summaries: ProductSummary[];
  products: ProductProfile[];
  activeProduct: ProductProfile | null;
  activeProductId: string | null;
  setActiveProductId: (id: string) => void;
  settings: AppSettings | null;
  aiStatus: AiStatus | null;
  recentMcpLogs: McpLogEntry[];
  refresh: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

const STORAGE_KEY = "ugc_foundry_active_product_id";

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [summaries, setSummaries] = useState<ProductSummary[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);
  const [recentMcpLogs, setRecentMcpLogs] = useState<McpLogEntry[]>([]);
  const [activeProductId, setActiveProductIdState] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/overview", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const nextSummaries: ProductSummary[] = data.summaries ?? [];
      setSummaries(nextSummaries);
      setSettings(data.settings ?? null);
      setAiStatus(data.aiStatus ?? null);
      setRecentMcpLogs(data.recentMcpLogs ?? []);

      setActiveProductIdState((prev) => {
        const stored =
          typeof window !== "undefined" ? window.localStorage.getItem(STORAGE_KEY) : null;
        const candidate = prev || stored;
        if (candidate && nextSummaries.some((s) => s.product.id === candidate)) {
          return candidate;
        }
        return nextSummaries[0]?.product.id ?? null;
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const setActiveProductId = useCallback((id: string) => {
    setActiveProductIdState(id);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, id);
    }
  }, []);

  const products = useMemo(() => summaries.map((s) => s.product), [summaries]);
  const activeProduct = useMemo(
    () => products.find((p) => p.id === activeProductId) ?? products[0] ?? null,
    [products, activeProductId]
  );

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      loading,
      summaries,
      products,
      activeProduct,
      activeProductId: activeProduct?.id ?? null,
      setActiveProductId,
      settings,
      aiStatus,
      recentMcpLogs,
      refresh,
    }),
    [loading, summaries, products, activeProduct, setActiveProductId, settings, aiStatus, recentMcpLogs, refresh]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return ctx;
}
