import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { KINDS, type DayPoint, type KindKey, type KindStats } from "@/lib/dashboard";

const kindMeta = Object.fromEntries(KINDS.map((k) => [k.key, k])) as Record<KindKey, (typeof KINDS)[number]>;
export const kindOf = (key: KindKey) => kindMeta[key];

/** "5 мин", "3 цаг", "2 өдөр" + " өмнө". */
export function ago(date: Date, now = Date.now()) {
  const min = Math.max(0, Math.round((now - date.getTime()) / 60_000));
  if (min < 60) return `${Math.max(min, 1)} мин өмнө`;
  if (min < 60 * 24) return `${Math.floor(min / 60)} цагийн өмнө`;
  return `${Math.floor(min / 1440)} өдрийн өмнө`;
}

export const mnt = (n: number) => `${n.toLocaleString("en-US").replace(/,/g, " ")}₮`;

export function Card({ title, action, children, className = "" }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-line bg-surface p-5 ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Change against the previous period; neutral colours since more requests is not "bad". */
export function Delta({ current, previous }: { current: number; previous: number }) {
  if (previous === 0 && current === 0) return <span className="inline-flex items-center gap-0.5 text-xs text-muted"><Minus className="size-3" /> 0%</span>;
  if (previous === 0) return <span className="inline-flex items-center gap-0.5 text-xs font-medium text-ok"><ArrowUpRight className="size-3" /> шинэ</span>;
  const pct = Math.round(((current - previous) / previous) * 100);
  const Icon = pct > 0 ? ArrowUpRight : pct < 0 ? ArrowDownRight : Minus;
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-medium ${pct > 0 ? "text-ok" : "text-muted"}`}>
      <Icon className="size-3" /> {pct > 0 ? "+" : ""}{pct}%
    </span>
  );
}

export function Sparkline({ values, color }: { values: number[]; color: string }) {
  const W = 120, H = 32, max = Math.max(1, ...values);
  const step = values.length > 1 ? W / (values.length - 1) : W;
  const pts = values.map((v, i) => `${(i * step).toFixed(1)},${(H - 3 - (v / max) * (H - 6)).toFixed(1)}`);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-8 w-full" preserveAspectRatio="none" aria-hidden>
      <polygon points={`0,${H} ${pts.join(" ")} ${W},${H}`} fill={color} opacity="0.12" />
      <polyline points={pts.join(" ")} fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function KindTile({ kind, stats, rangeLabel }: { kind: KindKey; stats: KindStats; rangeLabel: string }) {
  const k = kindMeta[kind];
  return (
    <Link href={`${k.href}?status=NEW`} className="group rounded-2xl border border-line bg-surface p-4 transition-colors hover:border-line-strong">
      <div className="flex items-center gap-2 text-sm text-muted">
        <span className="size-2.5 rounded-full" style={{ background: k.color }} aria-hidden />
        {k.label}
      </div>
      <div className="mt-2 flex items-end justify-between gap-2">
        <span className="text-3xl leading-none font-bold tabular-nums">{stats.open}</span>
        <Delta current={stats.current} previous={stats.previous} />
      </div>
      <p className="mt-1 text-xs text-muted">
        хариулаагүй · {stats.current} шинэ ({rangeLabel})
      </p>
      <div className="mt-2">
        <Sparkline values={stats.spark} color={k.color} />
      </div>
    </Link>
  );
}

export function Stat({ label, value, hint, children }: { label: string; value: React.ReactNode; hint?: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
      {children}
    </div>
  );
}

/** Stacked daily bars of all request kinds. Hovering a column shows the day's numbers. */
export function ActivityChart({ days }: { days: DayPoint[] }) {
  const W = 760, H = 250, L = 30, R = 6, T = 10, B = 26;
  const n = days.length;
  const totals = days.map((d) => KINDS.reduce((s, k) => s + d.counts[k.key], 0));
  const step = Math.max(1, Math.ceil(Math.max(...totals, 1) / 4));
  const yMax = step * 4;
  const plotH = H - T - B;
  const colW = (W - L - R) / n;
  const barW = Math.max(2, colW * 0.68);
  const y = (v: number) => T + plotH - (v / yMax) * plotH;
  const labelEvery = Math.ceil(n / 8);

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Өдөр бүрийн ирсэн хүсэлтийн график">
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <line x1={L} x2={W - R} y1={y(i * step)} y2={y(i * step)} stroke="var(--line)" strokeWidth="1" />
            <text x={L - 6} y={y(i * step) + 4} textAnchor="end" fontSize="11" fill="var(--muted)">{i * step}</text>
          </g>
        ))}
        {days.map((d, i) => {
          const x = L + i * colW + (colW - barW) / 2;
          let acc = 0;
          const detail = KINDS.filter((k) => d.counts[k.key] > 0).map((k) => `${k.label}: ${d.counts[k.key]}`).join("\n");
          return (
            <g key={d.label + i}>
              <title>{`${d.label} — нийт ${totals[i]}${detail ? `\n${detail}` : ""}`}</title>
              <rect x={L + i * colW} y={T} width={colW} height={plotH} fill="transparent" />
              {KINDS.map((k) => {
                const v = d.counts[k.key];
                if (!v) return null;
                const top = y(acc + v);
                const h = y(acc) - top;
                acc += v;
                return <rect key={k.key} x={x} y={top} width={barW} height={Math.max(h - 0.5, 0.5)} fill={k.color} rx={barW > 6 ? 2 : 0} />;
              })}
              {i % labelEvery === 0 && (
                <text x={L + i * colW + colW / 2} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--muted)">{d.label}</text>
              )}
            </g>
          );
        })}
      </svg>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {KINDS.map((k) => (
          <li key={k.key} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: k.color }} aria-hidden /> {k.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Horizontal bars, the first row being the maximum. */
export function BarList({ rows, empty }: { rows: { name: string; count: number }[]; empty: string }) {
  if (rows.length === 0) return <p className="mt-4 text-sm text-muted">{empty}</p>;
  const max = Math.max(...rows.map((r) => r.count));
  return (
    <ul className="mt-4 space-y-3 text-sm">
      {rows.map((r) => (
        <li key={r.name}>
          <div className="flex justify-between gap-3">
            <span className="truncate font-medium">{r.name}</span>
            <span className="tabular-nums text-muted">{r.count}</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-soft">
            <div className="h-full rounded-full bg-brand" style={{ width: `${(r.count / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

const PHASES = [
  { key: "NEW", label: "Шинэ", color: "#ef4444" },
  { key: "CONTACTED", label: "Холбогдсон / явцтай", color: "#f59e0b" },
  { key: "CLOSED", label: "Хаасан", color: "#22c55e" },
] as const;

export function PhaseBar({ phases }: { phases: Record<"NEW" | "CONTACTED" | "CLOSED", number> }) {
  const total = phases.NEW + phases.CONTACTED + phases.CLOSED;
  return (
    <div className="mt-4">
      <div className="flex h-3 overflow-hidden rounded-full bg-soft" role="img" aria-label="Хүсэлтийн төлөв">
        {total > 0 &&
          PHASES.map((p) => <div key={p.key} style={{ width: `${(phases[p.key] / total) * 100}%`, background: p.color }} title={`${p.label}: ${phases[p.key]}`} />)}
      </div>
      <ul className="mt-3 grid gap-1.5 text-sm">
        {PHASES.map((p) => (
          <li key={p.key} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-muted">
              <span className="size-2.5 rounded-sm" style={{ background: p.color }} aria-hidden /> {p.label}
            </span>
            <span className="tabular-nums">
              {phases[p.key]}
              {total > 0 && <span className="ml-1.5 text-xs text-muted">{Math.round((phases[p.key] / total) * 100)}%</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
