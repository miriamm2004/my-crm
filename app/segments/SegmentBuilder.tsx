"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { countSegment, saveSegment } from "./actions";

type Form = {
  channel: "email" | "sms";
  lifecycle: string[];
  last_purchase_within_days: string;
  no_purchase_for_days: string;
  first_purchase_min_days_ago: string;
  first_purchase_max_days_ago: string;
  min_orders: string;
  max_orders: string;
  min_total_spend: string;
  acquisition_source: string;
  skin_type: string;
  replenish_due_within_days: string;
  exclude_control_group: boolean;
};

const EMPTY: Form = {
  channel: "email", lifecycle: [], last_purchase_within_days: "", no_purchase_for_days: "",
  first_purchase_min_days_ago: "", first_purchase_max_days_ago: "", min_orders: "", max_orders: "",
  min_total_spend: "", acquisition_source: "", skin_type: "", replenish_due_within_days: "",
  exclude_control_group: false,
};

const input = "w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-sm";
const label = "block text-xs font-medium text-stone-600 mb-1";

export default function SegmentBuilder() {
  const [f, setF] = useState<Form>(EMPTY);
  const [result, setResult] = useState<{ count: number; control: number } | null>(null);
  const [name, setName] = useState("");
  const [use, setUse] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  // Recount the moment the criteria change (debounced).
  useEffect(() => {
    const t = setTimeout(() => {
      countSegment(f).then(setResult).catch((e: Error) => setError(e.message));
    }, 300);
    return () => clearTimeout(t);
  }, [f]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((old) => ({ ...old, [k]: v }));
  const num = (k: keyof Form, text: string, placeholder = "") => (
    <div>
      <label className={label}>{text}</label>
      <input
        className={input} type="number" min={0} placeholder={placeholder}
        value={f[k] as string} onChange={(e) => set(k, e.target.value as never)}
      />
    </div>
  );

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_260px]">
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <div>
            <label className={label}>Channel</label>
            <select className={input} value={f.channel} onChange={(e) => set("channel", e.target.value as "email" | "sms")}>
              <option value="email">Email</option>
              <option value="sms">SMS</option>
            </select>
          </div>
          <div>
            <label className={label}>Acquired through</label>
            <select className={input} value={f.acquisition_source} onChange={(e) => set("acquisition_source", e.target.value)}>
              <option value="">Any source</option>
              <option value="web_orders">Web shop</option>
              <option value="popup_sales">Pop-up stand</option>
              <option value="skin_quiz">Skin quiz</option>
            </select>
          </div>
          <div>
            <label className={label}>Skin type</label>
            <select className={input} value={f.skin_type} onChange={(e) => set("skin_type", e.target.value)}>
              <option value="">Any</option>
              {["dry", "oily", "combination", "sensitive", "normal"].map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        </div>

        <div>
          <span className={label}>Lifecycle stage</span>
          <div className="flex flex-wrap gap-3 text-sm">
            {["prospect", "customer", "repeat", "lapsed"].map((s) => (
              <label key={s} className="flex items-center gap-1.5">
                <input
                  type="checkbox" checked={f.lifecycle.includes(s)}
                  onChange={(e) => set("lifecycle", e.target.checked ? [...f.lifecycle, s] : f.lifecycle.filter((x) => x !== s))}
                />
                {s}
              </label>
            ))}
            <span className="text-xs text-stone-500">(none ticked = all)</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {num("last_purchase_within_days", "Last purchase within (days)")}
          {num("no_purchase_for_days", "No purchase for more than (days)")}
          {num("min_total_spend", "Total spend at least (€)")}
          {num("min_orders", "At least N orders")}
          {num("max_orders", "At most N orders")}
          {num("replenish_due_within_days", "Product runs out within (days)")}
          {num("first_purchase_min_days_ago", "First purchase at least (days ago)")}
          {num("first_purchase_max_days_ago", "First purchase at most (days ago)")}
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={f.exclude_control_group} onChange={(e) => set("exclude_control_group", e.target.checked)} />
          Hold out a 10% control group (for journeys: measure against people who did not receive it)
        </label>

        <p className="rounded-md bg-stone-100 px-3 py-2 text-xs text-stone-600">
          Consent is not an option here. Every segment only returns people who gave consent on the chosen channel and
          have a usable address for it. That filter lives in the database function, not in this form.
        </p>
      </div>

      <div className="space-y-3">
        <div className="rounded-lg border border-stone-200 bg-stone-50 p-4 text-center">
          <div className="text-xs font-medium uppercase tracking-wide text-stone-500">Live count</div>
          <div className="text-4xl font-semibold tabular-nums">{result ? result.count : "…"}</div>
          <div className="text-xs text-stone-500">contactable people</div>
          {result && f.exclude_control_group && (
            <div className="mt-1 text-xs text-stone-500">+ {result.control} held out as control</div>
          )}
        </div>
        <input className={input} placeholder="Segment name" value={name} onChange={(e) => setName(e.target.value)} />
        <input className={input} placeholder="Use (e.g. Reactivation)" value={use} onChange={(e) => setUse(e.target.value)} />
        <button
          disabled={pending || !name.trim()}
          onClick={() => start(async () => {
            try {
              const { segmentId } = await saveSegment({ name, description: "", activation_use: use, criteria: f });
              router.push(`/segments/${segmentId}`);
            } catch (e) {
              setError(e instanceof Error ? e.message : "Could not save");
            }
          })}
          className="w-full rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
        >
          {pending ? "Saving…" : "Save segment definition"}
        </button>
        <p className="text-xs text-stone-500">Saving stores the rule as JSON, not the people. Reopen it tomorrow and the count will have moved.</p>
        {error && <p className="text-xs text-red-700">{error}</p>}
      </div>
    </div>
  );
}
