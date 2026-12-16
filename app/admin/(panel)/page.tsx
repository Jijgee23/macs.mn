import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AlertTriangle, FilePlus2, Package, PenLine, Settings2, Users } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { KINDS, loadDashboard, RANGES, type Range } from "@/lib/dashboard";
import { adminSections } from "@/content/admin-labels";
import { dateFormat, Loading } from "@/components/admin/Requests";
import { ActivityChart, ago, BarList, Card, KindTile, kindOf, mnt, PhaseBar, Stat } from "@/components/admin/DashboardParts";

export const metadata: Metadata = { title: "Хянах самбар" };

const isRange = (v: unknown): v is Range => RANGES.includes(Number(v) as Range);

export default function DashboardPage({ searchParams }: PageProps<"/admin">) {
  return (
    <Suspense fallback={<><h1 className="text-2xl font-bold">Хянах самбар</h1><Loading /></>}>
      <Dashboard searchParams={searchParams} />
    </Suspense>
  );
}

async function Dashboard({ searchParams }: { searchParams: PageProps<"/admin">["searchParams"] }) {
  const admin = await requireAdmin();
  const { range: raw } = await searchParams;
  const range: Range = isRange(Array.isArray(raw) ? raw[0] : raw) ? (Number(Array.isArray(raw) ? raw[0] : raw) as Range) : 30;
  const d = await loadDashboard(range);
  const now = d.now;

  const sectionTitle = (key: string) => adminSections.find((s) => s.key === key)?.title ?? key;
  const rangeLabel = `${range} хоног`;
  const handled = d.phases.CONTACTED + d.phases.CLOSED;
  const periodTotal = d.phases.NEW + handled;
  const handledPct = periodTotal ? Math.round((handled / periodTotal) * 100) : 0;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Хянах самбар</h1>
          <p className="mt-1 text-sm text-muted">Сайн байна уу, {admin.name ?? admin.email}.</p>
        </div>
        <nav className="inline-flex rounded-full bg-soft p-1 text-sm" aria-label="Хугацаа">
          {RANGES.map((r) => (
            <Link
              key={r}
              href={r === 30 ? "/admin" : `/admin?range=${r}`}
              aria-current={r === range ? "page" : undefined}
              className={`rounded-full px-4 py-1.5 font-medium transition-colors ${r === range ? "bg-surface text-ink shadow-card" : "text-muted hover:text-ink"}`}
            >
              {r} хоног
            </Link>
          ))}
        </nav>
      </div>

      {/* Summary */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label={`Ирсэн хүсэлт (${rangeLabel})`} value={d.totals.current} hint={`өмнөх ${rangeLabel}: ${d.totals.previous}`} />
        <Stat label="Хариулаагүй нийт хүсэлт" value={d.totals.open} hint="Төлөв нь «Шинэ»" />
        <Stat label="Боловсруулсан хувь" value={`${handledPct}%`} hint={`${rangeLabel}-д ирсэн ${periodTotal}-аас ${handled}`} />
        <Stat
          label="Урьдчилсан орлого"
          value={d.pipeline.count ? mnt(d.pipeline.sum) : "—"}
          hint={d.pipeline.count ? `${d.pipeline.count} гэрээ/сунгалт, хаагдаагүй (${rangeLabel})` : "Үнэтэй гэрээний хүсэлт алга"}
        />
      </div>

      {/* Per kind */}
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {KINDS.map((k) => (
          <KindTile key={k.key} kind={k.key} stats={d.stats[k.key]} rangeLabel={rangeLabel} />
        ))}
      </div>

      {/* Chart + status */}
      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card title={`Өдөр бүр ирсэн хүсэлт · ${rangeLabel}`}>
          <div className="mt-4">
            <ActivityChart days={d.days} />
          </div>
        </Card>
        <div className="grid gap-6">
          <Card title="Хүсэлтийн төлөв">
            <PhaseBar phases={d.phases} />
          </Card>
          <Card title="Хамгийн их сонирхсон бүтээгдэхүүн">
            <BarList rows={d.products} empty="Бүтээгдэхүүний сонголт алга." />
          </Card>
        </div>
      </div>

      {/* Attention + feed */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card
          title="Удаан хүлээж буй хүсэлт"
          action={d.attention.length > 0 ? <AlertTriangle className="size-4 text-amber-500" aria-hidden /> : undefined}
        >
          <ul className="mt-3 divide-y divide-line text-sm">
            {d.attention.length === 0 && <li className="py-3 text-muted">Хариулаагүй хүсэлт алга. 🎉</li>}
            {d.attention.map((it) => {
              const k = kindOf(it.kind);
              const hours = (now - it.at.getTime()) / 3_600_000;
              return (
                <li key={it.kind + it.id}>
                  <Link href={`${k.href}?status=NEW`} className="flex items-center justify-between gap-3 py-2.5 hover:text-brand">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{it.title}</span>
                      <span className="flex items-center gap-1.5 truncate text-xs text-muted">
                        <span className="size-2 shrink-0 rounded-full" style={{ background: k.color }} aria-hidden />
                        {k.label}{it.sub && ` · ${it.sub}`}
                      </span>
                    </span>
                    <span className={`shrink-0 text-xs font-medium ${hours >= 24 ? "text-brand" : "text-muted"}`}>{ago(it.at, now)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card title="Сүүлийн хүсэлтүүд">
          <ul className="mt-3 divide-y divide-line text-sm">
            {d.feed.length === 0 && <li className="py-3 text-muted">Хүсэлт алга.</li>}
            {d.feed.map((it) => {
              const k = kindOf(it.kind);
              return (
                <li key={it.kind + it.id}>
                  <Link href={k.href} className="flex items-center justify-between gap-3 py-2.5 hover:text-brand">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{it.title}</span>
                      <span className="flex items-center gap-1.5 truncate text-xs text-muted">
                        <span className="size-2 shrink-0 rounded-full" style={{ background: k.color }} aria-hidden />
                        {k.label}{it.sub && ` · ${it.sub}`}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs text-muted">{ago(it.at, now)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      {/* Content + quick actions */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
        <Card title="Хурдан үйлдэл">
          <div className="mt-3 grid gap-2 text-sm">
            {[
              { href: "/admin/posts/new", label: "Шинэ нийтлэл бичих", icon: FilePlus2 },
              { href: "/admin/content/products", label: "Бүтээгдэхүүн, үнэ засах", icon: Package },
              { href: "/admin/content", label: "Сайтын контент", icon: Settings2 },
              { href: "/admin/users", label: "Админ эрхүүд", icon: Users },
            ].map((a) => (
              <Link key={a.href} href={a.href} className="flex items-center gap-3 rounded-xl border border-line px-3.5 py-2.5 font-medium transition-colors hover:border-brand hover:text-brand">
                <a.icon className="size-4 text-muted" aria-hidden /> {a.label}
              </Link>
            ))}
          </div>
        </Card>

        <Card title="Нийтлэл" action={<Link href="/admin/posts" className="text-sm text-brand hover:underline">Бүгд →</Link>}>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-soft p-3">
              <p className="text-2xl font-bold tabular-nums">{d.posts.published}</p>
              <p className="text-xs text-muted">Нийтлэгдсэн</p>
            </div>
            <div className="rounded-xl bg-soft p-3">
              <p className="text-2xl font-bold tabular-nums">{d.posts.drafts}</p>
              <p className="text-xs text-muted">Ноорог</p>
            </div>
          </div>
        </Card>

        <Card title="Сүүлд засагдсан контент" action={<PenLine className="size-4 text-muted" aria-hidden />}>
          <ul className="mt-3 divide-y divide-line text-sm">
            {d.edits.length === 0 && <li className="py-3 text-muted">Одоогоор засвар алга.</li>}
            {d.edits.map((e) => (
              <li key={e.key} className="py-2.5">
                <Link href={`/admin/content/${e.key}`} className="font-medium hover:text-brand">
                  {sectionTitle(e.key)}
                </Link>
                <span className="block text-xs text-muted">
                  {dateFormat.format(e.updatedAt)} · {e.updatedBy}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
