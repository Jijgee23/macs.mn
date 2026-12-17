import Link from "next/link";
import type { ReactNode } from "react";
import type { RequestStatus } from "@prisma/client";
import { updateRequest } from "@/app/admin/actions";
import { telHref } from "@/content/common";
import { adminInput } from "./styles";
import { SubmitButton } from "./SubmitButton";
import { ReplyForm } from "./ReplyForm";
import type { SentEmailRow } from "@/lib/sent-emails";

export const STATUS_LABELS: Record<RequestStatus, string> = {
  NEW: "Шинэ",
  CONTACTED: "Холбогдсон",
  CLOSED: "Хаасан",
};

const STATUS_STYLES: Record<RequestStatus, string> = {
  NEW: "bg-brand-soft text-brand",
  CONTACTED: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  CLOSED: "bg-soft text-muted",
};

const statuses = Object.keys(STATUS_LABELS) as RequestStatus[];

export const dateFormat = new Intl.DateTimeFormat("mn-MN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Ulaanbaatar",
});

export function isStatus(value: unknown): value is RequestStatus {
  return typeof value === "string" && value in STATUS_LABELS;
}

export function StatusBadge({ status }: { status: RequestStatus }) {
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[status]}`}>
      {STATUS_LABELS[status]}
    </span>
  );
}

/** Tabs per status; `labels` (default: quote/contact statuses) also sets their order. */
export function StatusFilter<S extends string = RequestStatus>({
  basePath,
  filter,
  counts,
  labels = STATUS_LABELS as Record<S, string>,
}: {
  basePath: string;
  filter?: S;
  counts: { status: S; _count: number }[];
  labels?: Record<S, string>;
}) {
  const countOf = (s: S) => counts.find((c) => c.status === s)?._count ?? 0;
  const tabs = [
    { label: "Бүгд", href: basePath, active: !filter, count: counts.reduce((sum, c) => sum + c._count, 0) },
    ...(Object.keys(labels) as S[]).map((s) => ({
      label: labels[s],
      href: `${basePath}?status=${s}`,
      active: filter === s,
      count: countOf(s),
    })),
  ];

  return (
    <nav className="mt-5 flex flex-wrap gap-1 border-b border-line" aria-label="Төлөвөөр шүүх">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.active ? "page" : undefined}
          className={`-mb-px border-b-2 px-3.5 py-2 text-sm font-medium transition-colors ${
            t.active ? "border-brand text-ink" : "border-transparent text-muted hover:text-ink"
          }`}
        >
          {t.label}
          <span className={`ml-2 rounded-full px-1.5 py-0.5 text-xs ${t.active ? "bg-brand-soft text-brand" : "bg-soft"}`}>{t.count}</span>
        </Link>
      ))}
    </nav>
  );
}

type Item = { id: string; status: RequestStatus; note: string | null; locale: string; createdAt: Date };

/** Short date for table cells: "12.14 09:30", with the year when it isn't this one. */
export function shortDate(d: Date) {
  const f = new Intl.DateTimeFormat("mn-MN", { timeZone: "Asia/Ulaanbaatar", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
  const sameYear = d.getUTCFullYear() === new Date().getUTCFullYear();
  return sameYear ? f.format(d) : new Intl.DateTimeFormat("mn-MN", { timeZone: "Asia/Ulaanbaatar", dateStyle: "short" }).format(d);
}

/** Label / value pairs of a detail view; empty values are skipped. */
export function DetailList({ rows }: { rows: [string, ReactNode][] }) {
  const shown = rows.filter(([, v]) => v !== null && v !== undefined && v !== "" && v !== false);
  if (shown.length === 0) return null;
  return (
    <dl className="grid gap-x-5 gap-y-2.5 text-sm sm:grid-cols-[9rem_1fr]">
      {shown.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted">{k}</dt>
          <dd className="min-w-0 break-words">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A titled block inside a detail drawer. */
export function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2.5 text-xs font-semibold tracking-wide text-muted uppercase">{title}</h3>
      {children}
    </section>
  );
}

export function Chips({ items }: { items: string[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((p) => (
        <li key={p} className="rounded-md bg-soft px-2 py-0.5 text-xs font-medium">
          {p}
        </li>
      ))}
    </ul>
  );
}

/** Table cell: a main line and a muted second line. */
export function TwoLine({ main, sub }: { main: ReactNode; sub?: ReactNode }) {
  return (
    <span className="block min-w-0">
      <span className="block max-w-[18rem] truncate">{main}</span>
      {sub && <span className="block max-w-[18rem] truncate text-xs font-normal text-muted">{sub}</span>}
    </span>
  );
}

/** The body of one request's drawer: dates, the sections it is given, and the status / note form. */
export function RequestDetail({
  kind,
  item,
  email,
  subject,
  history = [],
  children,
}: {
  kind: "quote" | "contact" | "contract";
  item: Item;
  /** Sender's address; the reply form is offered when the request type supports it. */
  email?: string | null;
  /** Default subject of the reply. */
  subject?: string;
  /** Emails already sent from the panel for this request, newest first. */
  history?: SentEmailRow[];
  children: ReactNode;
}) {
  return (
    <div className="space-y-6">
      <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <time dateTime={item.createdAt.toISOString()}>Ирсэн: {dateFormat.format(item.createdAt)}</time>
        {item.locale === "en" && <span className="rounded-md bg-ink px-1.5 py-0.5 font-semibold text-bg">EN — англиар хариулна</span>}
      </p>

      {children}

      {history.length > 0 && (
        <section>
          <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">Илгээсэн имэйлийн түүх ({history.length})</h3>
          <ul className="space-y-2">
            {history.map((h) => (
              <li key={h.id}>
                <details className="rounded-xl border border-line bg-surface px-3 py-2 text-sm">
                  <summary className="cursor-pointer list-none">
                    <span className="block font-medium">{h.subject}</span>
                    <span className="block text-xs text-muted">
                      {dateFormat.format(h.createdAt)} · {h.toEmail} · {h.sentBy}
                      {h.attachmentName && ` · 📎 ${h.attachmentName}`}
                    </span>
                  </summary>
                  <p className="mt-2 border-t border-line pt-2 whitespace-pre-line">{h.body}</p>
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ReplyForm kind={kind} id={item.id} to={email ?? null} defaultSubject={subject ?? "MACS ERP — таны хүсэлтийн хариу"} />

      <form action={updateRequest} className="space-y-3 rounded-xl border border-line bg-soft p-4">
        <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">Боловсруулалт</h3>
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="id" value={item.id} />
        <label className="block text-sm font-medium">
          Төлөв
          <select name="status" defaultValue={item.status} className={`${adminInput} mt-1`}>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium">
          Тэмдэглэл
          <textarea
            name="note"
            defaultValue={item.note ?? ""}
            rows={3}
            placeholder="Хэн холбогдсон, юу ярилцсан…"
            className={`${adminInput} mt-1 field-sizing-content`}
          />
        </label>
        <SubmitButton />
      </form>
    </div>
  );
}

export function ContactLinks({ email, phone }: { email?: string | null; phone?: string | null }) {
  if (!email && !phone) {
    return <p className="text-sm text-muted">Холбоо барих мэдээлэл үлдээгээгүй</p>;
  }
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
      {email && (
        <a href={`mailto:${email}`} className="text-brand hover:underline">
          {email}
        </a>
      )}
      {phone && (
        <a href={telHref(phone)} className="text-brand hover:underline">
          {phone}
        </a>
      )}
    </div>
  );
}

/** Page title block shared by the admin list pages. */
export function PageHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export const Loading = () => (
  <div className="mt-6 space-y-2" role="status" aria-label="Ачаалж байна">
    {[0, 1, 2, 3, 4].map((i) => (
      <div key={i} className="h-12 animate-pulse rounded-lg bg-soft" />
    ))}
  </div>
);
