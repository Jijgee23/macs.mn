"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { ChevronRight, Search } from "lucide-react";
import type { Column } from "./DataTable";

export type LinkRow = {
  id: string;
  href: string;
  /** Accessible name of the row link. */
  label: string;
  cells: Record<string, ReactNode>;
  search: string;
  /** Buttons at the end of the row (share, delete ...); they sit above the row link. */
  actions?: ReactNode;
};

/** Searchable table whose rows navigate to `href` (the whole row is clickable). */
export function LinkTable({
  columns,
  rows,
  empty,
  searchPlaceholder = "Хайх…",
}: {
  columns: Column[];
  rows: LinkRow[];
  empty: ReactNode;
  searchPlaceholder?: string;
}) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const visible = useMemo(() => (q ? rows.filter((r) => r.search.toLowerCase().includes(q)) : rows), [rows, q]);
  const hasActions = rows.some((r) => r.actions);

  return (
    <div className="mt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="relative block w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="w-full rounded-lg border border-line bg-surface py-2 pr-3 pl-9 text-sm outline-none transition-shadow focus:border-brand focus:ring-4 focus:ring-brand/10"
          />
        </label>
        <p className="text-sm text-muted" aria-live="polite">
          {q ? `${visible.length} / ${rows.length}` : rows.length} мөр
        </p>
      </div>

      <div className="mt-3 overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-line bg-soft text-xs font-semibold tracking-wide text-muted uppercase">
              {columns.map((c) => (
                <th key={c.key} scope="col" className={`px-4 py-2.5 font-semibold ${c.className ?? ""}`}>
                  {c.label}
                </th>
              ))}
              {hasActions && <th scope="col" className="px-4 py-2.5 text-right font-semibold">Үйлдэл</th>}
              <th scope="col" className="w-8 px-2" aria-hidden />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {visible.length === 0 && (
              <tr>
                <td colSpan={columns.length + (hasActions ? 2 : 1)} className="px-4 py-12 text-center text-muted">
                  {q ? "Хайлтад тохирох мөр олдсонгүй." : empty}
                </td>
              </tr>
            )}
            {visible.map((r) => (
              <tr key={r.id} className="group relative transition-colors hover:bg-soft focus-within:bg-soft">
                {columns.map((c, i) => (
                  <td key={c.key} className={`px-4 py-3 align-middle ${c.className ?? ""}`}>
                    {i === 0 ? (
                      <Link
                        href={r.href}
                        aria-label={r.label}
                        className="block outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-brand/40 focus-visible:after:ring-inset"
                      >
                        {r.cells[c.key]}
                      </Link>
                    ) : (
                      r.cells[c.key]
                    )}
                  </td>
                ))}
                {hasActions && (
                  <td className="relative z-10 px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-2">{r.actions}</div>
                  </td>
                )}
                <td className="px-2 text-muted group-hover:text-brand" aria-hidden>
                  <ChevronRight className="size-4" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
