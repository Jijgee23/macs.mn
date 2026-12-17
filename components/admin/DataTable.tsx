"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Maximize2, Minimize2, Search, X } from "lucide-react";

export type Column = {
  key: string;
  label: string;
  /** Extra classes for the header and cells, e.g. "hidden lg:table-cell" or "w-32 text-right". */
  className?: string;
};

export type TableRow = {
  id: string;
  /** Cell content by column key. */
  cells: Record<string, ReactNode>;
  /** Plain text the search box looks through. */
  search: string;
  /** Drawer title block. */
  title: string;
  subtitle?: string;
  /** Badges next to the drawer title (status, urgency, ...). */
  badges?: ReactNode;
  /** Highlights unread rows (status NEW). */
  unread?: boolean;
  /** Server-rendered detail view, shown in the drawer. */
  detail: ReactNode;
};

/**
 * A searchable list; clicking a row (or pressing Enter on it) opens its details in a side
 * drawer with previous/next navigation. Esc, the backdrop or the close button dismiss it.
 */
export function DataTable({
  columns,
  rows,
  empty,
  searchPlaceholder = "Хайх…",
}: {
  columns: Column[];
  rows: TableRow[];
  empty: string;
  searchPlaceholder?: string;
}) {
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  /** Wide drawer with the details in two columns; the choice is remembered. */
  const [wide, setWide] = useState(true);
  useEffect(() => setWide(localStorage.getItem("admin-detail-wide") !== "0"), []);
  const toggleWide = () =>
    setWide((w) => {
      localStorage.setItem("admin-detail-wide", w ? "0" : "1");
      return !w;
    });
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);

  const q = query.trim().toLowerCase();
  const visible = useMemo(() => (q ? rows.filter((r) => r.search.toLowerCase().includes(q)) : rows), [rows, q]);
  const index = visible.findIndex((r) => r.id === openId);
  const current = index >= 0 ? visible[index] : null;

  const open = (id: string) => {
    lastFocus.current = document.activeElement as HTMLElement | null;
    setOpenId(id);
  };
  const close = useCallback(() => {
    setOpenId(null);
    lastFocus.current?.focus();
  }, []);
  const go = useCallback(
    (delta: number) => {
      const next = visible[index + delta];
      if (next) setOpenId(next.id);
    },
    [visible, index],
  );

  useEffect(() => {
    if (!current) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      // Don't hijack arrows while typing in the form.
      const typing = (e.target as HTMLElement)?.closest("input, textarea, select");
      if (!typing && e.key === "ArrowLeft") go(-1);
      if (!typing && e.key === "ArrowRight") go(1);
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [current, close, go]);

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
              <th scope="col" className="w-8 px-2" aria-hidden />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {visible.length === 0 && (
              <tr>
                <td colSpan={columns.length + 1} className="px-4 py-12 text-center text-muted">
                  {q ? "Хайлтад тохирох мөр олдсонгүй." : empty}
                </td>
              </tr>
            )}
            {visible.map((r) => (
              <tr
                key={r.id}
                tabIndex={0}
                role="button"
                aria-label={`${r.title} — дэлгэрэнгүй`}
                onClick={() => open(r.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    open(r.id);
                  }
                }}
                className={`group cursor-pointer outline-none transition-colors hover:bg-soft focus-visible:bg-soft focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-inset ${
                  r.id === openId ? "bg-brand-soft/60" : ""
                }`}
              >
                {columns.map((c, i) => (
                  <td key={c.key} className={`px-4 py-3 align-middle ${r.unread && i === 0 ? "font-semibold" : ""} ${c.className ?? ""}`}>
                    {i === 0 && r.unread ? (
                      <span className="flex items-start gap-2">
                        <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand" title="Шинэ" aria-hidden />
                        <span className="min-w-0">{r.cells[c.key]}</span>
                      </span>
                    ) : (
                      r.cells[c.key]
                    )}
                  </td>
                ))}
                <td className="px-2 text-muted group-hover:text-brand" aria-hidden>
                  <ChevronRight className="size-4" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {current && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-labelledby={titleId}>
          <button type="button" aria-label="Хаах" tabIndex={-1} onClick={close} className="absolute inset-0 cursor-default bg-black/40 backdrop-blur-[2px]" />
          <aside className={`relative flex h-full w-full flex-col transition-[max-width] ${wide ? "max-w-full lg:max-w-[96vw]" : "max-w-2xl"} border-l border-line bg-surface shadow-pop`}>
            <header className="flex items-start gap-3 border-b border-line px-5 py-4">
              <div className="min-w-0 flex-1">
                <h2 id={titleId} className="truncate text-lg font-bold">
                  {current.title}
                </h2>
                {current.subtitle && <p className="truncate text-sm text-muted">{current.subtitle}</p>}
                {current.badges && <div className="mt-2 flex flex-wrap items-center gap-2">{current.badges}</div>}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => go(-1)}
                  disabled={index <= 0}
                  title="Өмнөх (←)"
                  className="flex size-8 items-center justify-center rounded-lg text-muted hover:bg-soft hover:text-ink disabled:opacity-30"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => go(1)}
                  disabled={index >= visible.length - 1}
                  title="Дараах (→)"
                  className="flex size-8 items-center justify-center rounded-lg text-muted hover:bg-soft hover:text-ink disabled:opacity-30"
                >
                  <ChevronRight className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={toggleWide}
                  title={wide ? "Нарийсгах (нэг багана)" : "Томруулж 2 баганаар харах"}
                  aria-pressed={wide}
                  className="hidden size-8 items-center justify-center rounded-lg text-muted hover:bg-soft hover:text-ink lg:flex"
                >
                  {wide ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
                </button>
                <button
                  ref={closeRef}
                  type="button"
                  onClick={close}
                  title="Хаах (Esc)"
                  className="flex size-8 items-center justify-center rounded-lg text-muted hover:bg-soft hover:text-ink"
                >
                  <X className="size-4" />
                </button>
              </div>
            </header>
            <div
              className={`flex-1 overflow-y-auto px-5 py-5 ${
                wide ? "lg:[&>div]:columns-2 lg:[&>div]:gap-8 lg:[&>div]:space-y-0 lg:[&>div>*]:mb-6 lg:[&>div>*]:break-inside-avoid" : ""
              }`}
            >
              {current.detail}
            </div>
            <footer className="border-t border-line px-5 py-2 text-xs text-muted">
              {index + 1} / {visible.length}
            </footer>
          </aside>
        </div>
      )}
    </div>
  );
}
