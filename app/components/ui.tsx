import type { ReactNode } from "react";

export function PageTitle({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight text-stone-900">{title}</h1>
      {subtitle && <p className="mt-1 max-w-3xl text-sm text-stone-600">{subtitle}</p>}
    </div>
  );
}

export function Card({ title, children, className = "" }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg border border-stone-200 bg-white p-5 ${className}`}>
      {title && <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-500">{title}</h2>}
      {children}
    </section>
  );
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-lg border border-stone-200 bg-white p-4">
      <div className="text-xs font-medium uppercase tracking-wide text-stone-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums text-stone-900">{value}</div>
      {sub && <div className="mt-1 text-xs text-stone-500">{sub}</div>}
    </div>
  );
}

const STAGE: Record<string, string> = {
  prospect: "bg-sky-50 text-sky-800 ring-sky-200",
  customer: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  repeat: "bg-violet-50 text-violet-800 ring-violet-200",
  lapsed: "bg-stone-100 text-stone-700 ring-stone-300",
};

export function StageBadge({ stage }: { stage: string }) {
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${STAGE[stage] ?? STAGE.lapsed}`}>
      {stage}
    </span>
  );
}

export function ConsentBadge({ channel, ok, reachable }: { channel: string; ok: boolean; reachable: boolean }) {
  const cls = reachable
    ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
    : ok
      ? "bg-amber-50 text-amber-800 ring-amber-200"
      : "bg-red-50 text-red-700 ring-red-200";
  const label = reachable ? `${channel} ✓` : ok ? `${channel}: no address` : `${channel} ✗`;
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${cls}`}>{label}</span>
  );
}

export function Flag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-900">{children}</span>
  );
}

export const th = "px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-stone-500";
export const td = "px-3 py-2 text-sm text-stone-800 align-top";
