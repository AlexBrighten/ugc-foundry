import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Panel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-[#23232a] bg-[#111114] shadow-[0_1px_0_rgba(255,255,255,0.03)_inset]",
        className
      )}
    >
      {children}
    </div>
  );
}

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: "neutral" | "emerald" | "amber" | "rose" | "sky";
  className?: string;
}) {
  const tones = {
    neutral: "border-[#2a2a33] bg-[#1a1a21] text-[#d4d4d8]",
    emerald: "border-emerald-500/25 bg-emerald-500/10 text-emerald-300",
    amber: "border-amber-500/25 bg-amber-500/10 text-amber-300",
    rose: "border-rose-500/25 bg-rose-500/10 text-rose-300",
    sky: "border-sky-500/25 bg-sky-500/10 text-sky-300",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium tracking-tight",
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function KpiCard({
  label,
  value,
  sub,
  tone = "neutral",
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "neutral" | "emerald" | "amber" | "rose" | "sky";
}) {
  const valueTone = {
    neutral: "text-[#f4f4f5]",
    emerald: "text-emerald-300",
    amber: "text-amber-300",
    rose: "text-rose-300",
    sky: "text-sky-300",
  }[tone];
  return (
    <div className="rounded-xl border border-[#23232a] bg-[#111114] p-4">
      <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#71717a]">
        {label}
      </div>
      <div className={cn("mt-1.5 text-2xl font-semibold tracking-tight tabular-nums", valueTone)}>
        {value}
      </div>
      {sub ? <div className="mt-1 text-xs text-[#a1a1aa]">{sub}</div> : null}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#2c2c36] bg-[#0f0f13] px-6 py-12 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-lg border border-[#272730] bg-[#17171d] text-[#a1a1aa]">
        {icon}
      </div>
      <h3 className="text-base font-medium text-[#f4f4f5]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-[#a1a1aa]">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
