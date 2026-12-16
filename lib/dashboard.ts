import "server-only";
import { db } from "@/lib/db";
import { inquiryLabels } from "@/lib/mail";

/** The five kinds of incoming request the dashboard tracks. */
export const KINDS = [
  { key: "quote", label: "Үнийн санал", href: "/admin/requests", color: "#ef4444" },
  { key: "contract", label: "Гэрээний хүсэлт", href: "/admin/contracts", color: "#3b82f6" },
  { key: "renewal", label: "Сунгах хүсэлт", href: "/admin/renewals", color: "#8b5cf6" },
  { key: "message", label: "Санал хүсэлт", href: "/admin/messages", color: "#f59e0b" },
  { key: "support", label: "Хэрэглэгчийн хүсэлт", href: "/admin/support", color: "#14b8a6" },
] as const;

export type KindKey = (typeof KINDS)[number]["key"];
export const RANGES = [7, 30, 90] as const;
export type Range = (typeof RANGES)[number];

export type DashItem = {
  kind: KindKey;
  id: string;
  title: string;
  sub: string;
  at: Date;
  /** "NEW" | "CONTACTED" | "CLOSED" | support statuses */
  status: string;
};

export type KindStats = { current: number; previous: number; open: number; spark: number[] };
export type DayPoint = { label: string; counts: Record<KindKey, number> };

const DAY = 86_400_000;
/** Mongolia (Ulaanbaatar) is UTC+8 all year; days are bucketed in local time. */
const TZ = 8 * 3_600_000;
const dayIndex = (d: Date) => Math.floor((d.getTime() + TZ) / DAY);
const dayStart = (idx: number) => new Date(idx * DAY - TZ);

const emptyCounts = (): Record<KindKey, number> => ({ quote: 0, contract: 0, renewal: 0, message: 0, support: 0 });

/** Support has its own workflow; fold it onto NEW / CONTACTED / CLOSED for the shared charts. */
const phase = (status: string): "NEW" | "CONTACTED" | "CLOSED" =>
  status === "NEW" ? "NEW" : status === "CONTACTED" || status === "RECEIVED" || status === "IN_PROGRESS" ? "CONTACTED" : "CLOSED";

export async function loadDashboard(range: Range) {
  const today = dayIndex(new Date());
  const start = today - range + 1;
  const prevStart = start - range;
  const since = dayStart(prevStart);

  const ev = { where: { createdAt: { gte: since } }, select: { createdAt: true, status: true } } as const;
  const newest = { orderBy: { createdAt: "desc" }, take: 6 } as const;
  const oldestNew = { where: { status: "NEW" }, orderBy: { createdAt: "asc" }, take: 6 } as const;

  const [
    quoteEv, contractEv, messageEv, supportEv,
    quoteOpen, contractOpen, renewalOpen, messageOpen, supportOpen,
    quoteNew, contractNew, messageNew, supportNew,
    quoteOld, contractOld, messageOld, supportOld,
    quoteProducts, contractProducts, pipeline, published, drafts, edits, label,
  ] = await Promise.all([
    db.quoteRequest.findMany(ev),
    db.contractRequest.findMany({ where: ev.where, select: { createdAt: true, status: true, kind: true } }),
    db.contactMessage.findMany(ev),
    db.supportRequest.findMany(ev),
    db.quoteRequest.count({ where: { status: "NEW" } }),
    db.contractRequest.count({ where: { status: "NEW", kind: "NEW" } }),
    db.contractRequest.count({ where: { status: "NEW", kind: "RENEWAL" } }),
    db.contactMessage.count({ where: { status: "NEW" } }),
    db.supportRequest.count({ where: { status: "NEW" } }),
    db.quoteRequest.findMany({ ...newest, select: { id: true, company: true, name: true, email: true, phone: true, products: true, status: true, createdAt: true } }),
    db.contractRequest.findMany({ ...newest, select: { id: true, orgName: true, kind: true, products: true, status: true, createdAt: true } }),
    db.contactMessage.findMany({ ...newest, select: { id: true, name: true, email: true, phone: true, topic: true, status: true, createdAt: true } }),
    db.supportRequest.findMany({ ...newest, select: { id: true, company: true, type: true, urgency: true, status: true, createdAt: true } }),
    db.quoteRequest.findMany({ ...oldestNew, select: { id: true, company: true, name: true, email: true, phone: true, products: true, status: true, createdAt: true } }),
    db.contractRequest.findMany({ ...oldestNew, select: { id: true, orgName: true, kind: true, products: true, status: true, createdAt: true } }),
    db.contactMessage.findMany({ ...oldestNew, select: { id: true, name: true, email: true, phone: true, topic: true, status: true, createdAt: true } }),
    db.supportRequest.findMany({ ...oldestNew, select: { id: true, company: true, type: true, urgency: true, status: true, createdAt: true } }),
    db.quoteRequest.findMany({ where: { createdAt: { gte: dayStart(start) } }, select: { products: true } }),
    db.contractRequest.findMany({ where: { createdAt: { gte: dayStart(start) } }, select: { products: true } }),
    db.contractRequest.aggregate({
      where: { createdAt: { gte: dayStart(start) }, status: { in: ["NEW", "CONTACTED"] }, totalPrice: { not: null } },
      _sum: { totalPrice: true },
      _count: true,
    }),
    db.post.count({ where: { status: "PUBLISHED" } }),
    db.post.count({ where: { status: "DRAFT" } }),
    db.contentSection.findMany({
      where: { NOT: { updatedBy: "seed" } },
      orderBy: { updatedAt: "desc" },
      take: 20,
      select: { key: true, locale: true, updatedAt: true, updatedBy: true },
    }),
    inquiryLabels(),
  ]);

  // --- time series -------------------------------------------------------------------------
  const days: DayPoint[] = Array.from({ length: range }, (_, i) => {
    const d = new Date((start + i) * DAY);
    return { label: `${String(d.getUTCMonth() + 1).padStart(2, "0")}/${String(d.getUTCDate()).padStart(2, "0")}`, counts: emptyCounts() };
  });
  const stats = Object.fromEntries(
    KINDS.map((k) => [k.key, { current: 0, previous: 0, open: 0, spark: Array<number>(range).fill(0) } satisfies KindStats]),
  ) as Record<KindKey, KindStats>;
  const phases = { NEW: 0, CONTACTED: 0, CLOSED: 0 };

  const add = (kind: KindKey, rows: { createdAt: Date; status: string }[]) => {
    for (const r of rows) {
      const idx = dayIndex(r.createdAt);
      if (idx >= start) {
        const i = idx - start;
        if (i < range) {
          days[i].counts[kind]++;
          stats[kind].spark[i]++;
          stats[kind].current++;
          phases[phase(r.status)]++;
        }
      } else if (idx >= prevStart) {
        stats[kind].previous++;
      }
    }
  };
  add("quote", quoteEv);
  add("contract", contractEv.filter((r) => r.kind === "NEW"));
  add("renewal", contractEv.filter((r) => r.kind === "RENEWAL"));
  add("message", messageEv);
  add("support", supportEv);
  stats.quote.open = quoteOpen;
  stats.contract.open = contractOpen;
  stats.renewal.open = renewalOpen;
  stats.message.open = messageOpen;
  stats.support.open = supportOpen;

  const sum = (f: (s: KindStats) => number) => KINDS.reduce((n, k) => n + f(stats[k.key]), 0);
  const totals = { current: sum((s) => s.current), previous: sum((s) => s.previous), open: sum((s) => s.open) };

  // --- items --------------------------------------------------------------------------------
  const who = (r: { company?: string | null; name?: string | null; email?: string | null; phone?: string | null }) =>
    r.company ?? r.name ?? r.email ?? r.phone ?? "Нэргүй";
  const items = (
    q: typeof quoteNew, c: typeof contractNew, m: typeof messageNew, s: typeof supportNew,
  ): DashItem[] => [
    ...q.map((r) => ({ kind: "quote" as const, id: r.id, title: who(r), sub: r.products.map(label.product).join(", ") || r.email || r.phone || "", at: r.createdAt, status: r.status })),
    ...c.map((r) => ({ kind: r.kind === "RENEWAL" ? ("renewal" as const) : ("contract" as const), id: r.id, title: r.orgName, sub: r.products.join(", "), at: r.createdAt, status: r.status })),
    ...m.map((r) => ({ kind: "message" as const, id: r.id, title: who(r), sub: label.topic(r.topic), at: r.createdAt, status: r.status })),
    ...s.map((r) => ({ kind: "support" as const, id: r.id, title: r.company, sub: `${label.supportType(r.type)} · ${label.urgency(r.urgency)}`, at: r.createdAt, status: r.status })),
  ];
  const feed = items(quoteNew, contractNew, messageNew, supportNew).sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, 8);
  const attention = items(quoteOld, contractOld, messageOld, supportOld).sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, 6);

  // --- products people ask about ------------------------------------------------------------
  const productCount = new Map<string, number>();
  for (const r of quoteProducts) for (const p of r.products) productCount.set(label.product(p), (productCount.get(label.product(p)) ?? 0) + 1);
  for (const r of contractProducts) for (const p of r.products) productCount.set(p, (productCount.get(p) ?? 0) + 1);
  const products = [...productCount].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 6);

  const editedSections = edits.filter((e, i) => edits.findIndex((x) => x.key === e.key) === i).slice(0, 5);

  return {
    now: Date.now(),
    range,
    days,
    stats,
    totals,
    phases,
    feed,
    attention,
    products,
    pipeline: { sum: pipeline._sum.totalPrice ?? 0, count: pipeline._count },
    posts: { published, drafts },
    edits: editedSections,
  };
}
