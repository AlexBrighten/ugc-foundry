"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  Activity,
  Beaker,
  Box,
  ChevronDown,
  Cpu,
  Filter,
  LayoutDashboard,
  Menu,
  Plus,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Sparkles,
  X,
} from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/products", label: "Product Profiles", icon: Box },
  { href: "/studio", label: "UGC Studio", icon: Sparkles },
  { href: "/funnel", label: "Funnel Diagnostics", icon: Filter },
  { href: "/experiments", label: "Experiments Lab", icon: Beaker },
  { href: "/engine", label: "Evolution Engine", icon: RefreshCw },
  { href: "/geelark", label: "GeeLark", icon: Smartphone },
  { href: "/mcp", label: "MCP & Claude", icon: Cpu },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { products, activeProduct, setActiveProductId, aiStatus, settings } = useWorkspace();
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        {/* Brand */}
        <div className="flex items-center justify-between border-b border-[#23232a] px-4 py-4">
          <Link href="/" className="flex items-center gap-2.5" onClick={() => setMobileOpen(false)}>
            <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/15 text-emerald-300">
              <Activity className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-semibold tracking-tight text-[#f4f4f5]">
                UGC Foundry
              </div>
              <div className="font-mono text-[10px] tracking-wider text-[#71717a]">
                CLAUDE · MCP
              </div>
            </div>
          </Link>
          <button
            className="rounded-md p-1 text-[#a1a1aa] hover:bg-[#1e1e25] lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Product switcher */}
        <div className="border-b border-[#23232a] p-3">
          <div className="mb-1.5 flex items-center justify-between px-1">
            <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-[#71717a]">
              Active B2C Product
            </span>
            <span className="font-mono text-[10px] text-[#71717a]">
              {products.length}/3 slots
            </span>
          </div>

          {activeProduct ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setSwitcherOpen((o) => !o)}
                className="flex w-full items-center justify-between rounded-lg border border-[#2a2a33] bg-[#16161c] px-2.5 py-2 text-left transition hover:border-[#3a3a46]"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: activeProduct.color }}
                  />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-[#f4f4f5]">
                      {activeProduct.name}
                    </div>
                    <div className="truncate text-[10px] text-[#71717a] uppercase tracking-wider">
                      {activeProduct.primaryPlatform.replace("_", " ")} · {activeProduct.accountState}
                    </div>
                  </div>
                </div>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#71717a]" />
              </button>

              {switcherOpen ? (
                <div className="absolute left-0 right-0 top-full z-40 mt-1 rounded-lg border border-[#2e2e38] bg-[#15151b] p-1 shadow-xl">
                  {products.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setActiveProductId(p.id);
                        setSwitcherOpen(false);
                      }}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition hover:bg-[#1f1f27]",
                        p.id === activeProduct.id ? "bg-[#22222b] text-[#f4f4f5]" : "text-[#a1a1aa]"
                      )}
                    >
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: p.color }}
                      />
                      <span className="truncate">{p.name}</span>
                    </button>
                  ))}
                  <div className="my-1 border-t border-[#23232a]" />
                  <Link
                    href="/onboarding"
                    onClick={() => {
                      setSwitcherOpen(false);
                      setMobileOpen(false);
                    }}
                    className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-emerald-300 transition hover:bg-emerald-500/10"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add B2C Product Profile
                  </Link>
                </div>
              ) : null}
            </div>
          ) : (
            <Link
              href="/onboarding"
              onClick={() => setMobileOpen(false)}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-emerald-500/40 bg-emerald-500/5 px-3 py-2 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/10"
            >
              <Plus className="h-3.5 w-3.5" />
              Start 3-Product Wizard
            </Link>
          )}
        </div>

        {/* Navigation */}
        <nav className="space-y-0.5 p-2.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition",
                  active
                    ? "bg-[#1d1d24] text-[#f4f4f5] shadow-[inset_0_0_0_1px_#2d2d37]"
                    : "text-[#a1a1aa] hover:bg-[#15151b] hover:text-[#f4f4f5]"
                )}
              >
                <Icon className={cn("h-4 w-4", active ? "text-emerald-300" : "text-[#71717a]")} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Footer status */}
      <div className="space-y-2 border-t border-[#23232a] p-3">
        {settings?.killSwitchActive ? (
          <div className="flex items-center gap-1.5 rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-1.5 text-[11px] font-medium text-rose-300">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
            Evolution kill switch ON
          </div>
        ) : null}

        <div className="flex items-center justify-between rounded-md border border-[#23232a] bg-[#141419] px-2.5 py-1.5">
          <div className="flex items-center gap-1.5 text-[11px] text-[#a1a1aa]">
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                aiStatus?.live ? "bg-emerald-400" : "bg-amber-400"
              )}
            />
            <span>
              {aiStatus?.live
                ? aiStatus.engine === "gemini" || aiStatus.provider === "google_gemini"
                  ? "Gemini Live"
                  : "Claude Live"
                : "Local Engine"}
            </span>
          </div>
          <Link href="/mcp" className="font-mono text-[10px] text-[#71717a] hover:text-[#f4f4f5]">
            config
          </Link>
        </div>

        <Link
          href="/onboarding"
          onClick={() => setMobileOpen(false)}
          className="flex w-full items-center justify-center gap-1.5 rounded-md border border-[#282832] bg-[#15151b] px-2.5 py-1.5 text-[11px] text-[#d4d4d8] transition hover:border-[#3a3a46] hover:text-white"
        >
          <Plus className="h-3 w-3" />
          New Product Profile
        </Link>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#09090b] text-[#f4f4f5]">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-[252px] shrink-0 border-r border-[#23232a] bg-[#0c0c10] lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-[264px] border-r border-[#23232a] bg-[#0c0c10]">
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      {/* Main content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-12 items-center justify-between border-b border-[#23232a] bg-[#09090b]/85 px-4 backdrop-blur-md lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-md p-1.5 text-[#a1a1aa] hover:bg-[#1a1a22]"
            aria-label="Open navigation"
          >
            <Menu className="h-4 w-4" />
          </button>
          <span className="text-sm font-semibold tracking-tight">UGC Foundry</span>
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: activeProduct?.color ?? "#71717a" }}
          />
        </header>

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
