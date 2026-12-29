"use client";

import Link from "next/link";
import { Box, Download, ExternalLink, Plus, Trash2 } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { Badge, EmptyState, Panel } from "@/components/ui";
import { formatCurrency } from "@/lib/utils";

export default function ProductsPage() {
  const { summaries, activeProductId, setActiveProductId, refresh } = useWorkspace();

  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(`Delete "${name}" and all its hooks, metrics, and experiments?`)) return;
    await fetch(`/api/products/${id}`, { method: "DELETE" });
    await refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Product Profiles</h1>
          <p className="mt-1 text-sm text-[#a1a1aa]">
            Manage isolated B2C product contexts, unit economics, grounded customer inputs, and
            learnings ({summaries.length}/3 starter slots).
          </p>
        </div>
        <Link
          href="/onboarding"
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
        >
          <Plus className="h-3.5 w-3.5" />
          Add B2C Product
        </Link>
      </div>

      {summaries.length === 0 ? (
        <EmptyState
          icon={<Box className="h-5 w-5" />}
          title="No products configured yet"
          description="Use the 4-step guided wizard to set up your 3 B2C products with pricing, ICP segments, brand voice, and verbatim customer reviews."
          action={
            <Link
              href="/onboarding"
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
            >
              <Plus className="h-3.5 w-3.5" />
              Launch Onboarding Wizard
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {summaries.map(({ product, counts }) => (
            <Panel key={product.id} className="flex flex-col justify-between p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: product.color }}
                    />
                    <h2 className="text-base font-semibold text-[#f4f4f5]">{product.name}</h2>
                  </div>
                  <Badge tone={activeProductId === product.id ? "emerald" : "neutral"}>
                    v{product.docVersion}
                  </Badge>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#a1a1aa]">{product.oneLiner}</p>

                <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg border border-[#222229] bg-[#0c0c10] p-2.5">
                    <div className="text-[10px] uppercase tracking-wider text-[#71717a]">
                      AOV / Target CPA
                    </div>
                    <div className="mt-0.5 font-mono text-[#e4e4e7] tabular-nums">
                      {formatCurrency(product.aov, 0)} / {formatCurrency(product.targetCpa, 0)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#222229] bg-[#0c0c10] p-2.5">
                    <div className="text-[10px] uppercase tracking-wider text-[#71717a]">
                      Hooks / Inputs
                    </div>
                    <div className="mt-0.5 font-mono text-[#e4e4e7] tabular-nums">
                      {counts.totalHooks} / {counts.groundedInputs}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#222229] pt-3">
                <div className="flex items-center gap-2">
                  <Link
                    href={`/products/${product.id}`}
                    className="inline-flex items-center gap-1 rounded-md border border-[#2b2b36] bg-[#181820] px-2.5 py-1.5 text-xs font-medium text-[#e4e4e7] hover:border-[#3e3e4d]"
                  >
                    Manage
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setActiveProductId(product.id)}
                    className="rounded-md px-2 py-1.5 text-xs text-emerald-300 hover:bg-emerald-500/10"
                  >
                    {activeProductId === product.id ? "Active" : "Set active"}
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <a
                    href={`/api/products/${product.id}/export`}
                    className="rounded-md p-1.5 text-[#a1a1aa] hover:bg-[#1d1d26] hover:text-white"
                    title="Export product-marketing.md"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleDelete(product.id, product.name)}
                    className="rounded-md p-1.5 text-[#71717a] hover:bg-rose-500/10 hover:text-rose-300"
                    title="Delete product"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}
