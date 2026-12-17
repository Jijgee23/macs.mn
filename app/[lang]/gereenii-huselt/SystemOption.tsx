"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Check, ChevronDown, Minus, Package, Plus } from "lucide-react";

type Props = {
  name: string;
  /** Product logo, shown before the name at a size that keeps the card height. */
  logo?: string;
  /** Price line under the name: the monthly price per user, or a quote note. */
  note: string;
  selected: boolean;
  /** Users of this system, as typed (empty while the field is cleared). */
  users: string;
  usersLabel: string;
  invalid?: boolean;
  /** Chosen billing period and the options of its dropdown ("sub" is e.g. the discount). */
  period: string;
  periodOptions: { id: string; label: string; sub?: string }[];
  periodLabel: string;
  onPeriod: (period: string) => void;
  onSelect: (selected: boolean) => void;
  onUsers: (users: string) => void;
};

/** Compact dropdown menu: a pill showing the current choice that opens a small list with optional sub-lines. */
function PeriodMenu({ value, options, label, onChange }: { value: string; options: Props["periodOptions"]; label: string; onChange: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const current = options.find((o) => o.id === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const close = (ev: Event) => {
      if (ev instanceof KeyboardEvent ? ev.key === "Escape" : !root.current?.contains(ev.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div ref={root} className="relative shrink-0">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${current.label}`}
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-1.5 text-xs font-semibold hover:border-line-strong"
      >
        {current.label}
        <ChevronDown className={`size-3.5 text-muted transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open && (
        <ul role="listbox" aria-label={label} className="absolute right-0 z-20 mt-1 w-44 rounded-xl border border-line bg-surface p-1 shadow-pop">
          {options.map((o) => (
            <li key={o.id} role="option" aria-selected={o.id === value}>
              <button
                type="button"
                onClick={() => {
                  onChange(o.id);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm hover:bg-soft ${o.id === value ? "font-semibold text-brand" : ""}`}
              >
                <span>
                  {o.label}
                  {o.sub && <span className="block text-xs font-normal text-muted">{o.sub}</span>}
                </span>
                {o.id === value && <Check className="size-3.5 shrink-0" aria-hidden />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * One system as a single control: tapping the card selects it and reveals a billing-period dropdown and a "− n +" stepper for
 * its number of users. Unselected cards post nothing, selected ones post "products" and "users:<name>".
 */
export function SystemOption({ name, logo, note, selected, users, usersLabel, invalid, period, periodOptions, periodLabel, onPeriod, onSelect, onUsers }: Props) {
  const count = /^\d{1,6}$/.test(users) ? Number(users) : 0;
  const step = (d: number) => onUsers(String(Math.max(1, count + d)));

  return (
    <div
      className={`flex items-center gap-2.5 rounded-lg border px-3 py-1.5 text-sm transition-colors ${
        selected ? "border-brand bg-brand-soft" : "border-line hover:border-line-strong"
      }`}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={selected}
        onClick={() => onSelect(!selected)}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
      >
        <span
          aria-hidden
          className={`flex size-4 shrink-0 items-center justify-center rounded border ${selected ? "border-brand bg-brand text-white" : "border-line-strong"}`}
        >
          {selected && <Check className="size-3" strokeWidth={3} />}
        </span>
        <span
          aria-hidden
          className={`flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-md ${logo ? "border border-line bg-white p-0.5" : "bg-soft text-muted"}`}
        >
          {logo ? <Image alt="" src={logo} width={64} height={64} className="size-full object-contain" /> : <Package className="size-4" />}
        </span>
        <span className="min-w-0 flex-1">
          {name}
          <span className="block text-xs text-muted">{note}</span>
        </span>
      </button>

      {selected && (
        <>
          <input type="hidden" name="products" value={name} />
          <input type="hidden" name={`period:${name}`} value={period} />
          <PeriodMenu value={period} options={periodOptions} label={periodLabel} onChange={onPeriod} />
          <div className="flex shrink-0 items-center overflow-hidden rounded-md border border-line bg-surface" role="group" aria-label={`${name} — ${usersLabel}`}>
            <button type="button" onClick={() => step(-1)} disabled={count <= 1} aria-label="−" className="px-1.5 py-1.5 text-muted hover:bg-soft disabled:opacity-30">
              <Minus className="size-3.5" aria-hidden />
            </button>
            <input
              name={`users:${name}`}
              type="number"
              inputMode="numeric"
              min={1}
              required
              value={users}
              onChange={(ev) => onUsers(ev.target.value)}
              aria-invalid={invalid}
              aria-label={usersLabel}
              className="w-12 [appearance:textfield] bg-transparent py-1 text-center text-sm outline-none aria-invalid:text-brand [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <button type="button" onClick={() => step(1)} aria-label="+" className="px-1.5 py-1.5 text-muted hover:bg-soft">
              <Plus className="size-3.5" aria-hidden />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
