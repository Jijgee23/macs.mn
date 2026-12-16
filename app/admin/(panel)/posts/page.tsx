import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ExternalLink, ImageIcon, Plus } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { postUrl, siteOrigin } from "@/lib/share";
import { ShareButtons } from "@/components/ShareButtons";
import { Loading, shortDate } from "@/components/admin/Requests";
import { LinkTable, type LinkRow } from "@/components/admin/LinkTable";
import { DeletePostButton } from "./DeletePostButton";

export const metadata: Metadata = { title: "Нийтлэл" };

const CATEGORY = { NEWS: "Мэдээ", TIP: "Зөвлөмж" } as const;

export default function PostsPage({ searchParams }: PageProps<"/admin/posts">) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Мэдээ, зөвлөмж</h1>
          <p className="mt-1 text-sm text-muted">macs.mn/medee дээр нийтлэгдэнэ. Нийтлэгдсэн нийтлэлийг жагсаалтаас шууд хуваалцана.</p>
        </div>
        <Link href="/admin/posts/new" className="inline-flex items-center gap-1.5 rounded-full bg-cta px-4 py-2 text-sm font-semibold text-white hover:bg-cta-hover">
          <Plus className="size-4" /> Шинэ нийтлэл
        </Link>
      </div>
      <Suspense fallback={<Loading />}>
        <PostList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function PostList({ searchParams }: { searchParams: PageProps<"/admin/posts">["searchParams"] }) {
  await requireAdmin();
  const { category } = await searchParams;
  const filter = category === "NEWS" || category === "TIP" ? category : undefined;

  const posts = await db.post.findMany({
    where: filter ? { category: filter } : undefined,
    orderBy: [{ status: "asc" }, { publishedAt: "desc" }, { updatedAt: "desc" }],
    select: { id: true, slug: true, category: true, status: true, titleMn: true, titleEn: true, coverId: true, publishedAt: true, updatedAt: true },
  });
  const origin = siteOrigin();

  const tabs = [
    { label: "Бүгд", href: "/admin/posts", active: !filter },
    { label: "Мэдээ", href: "/admin/posts?category=NEWS", active: filter === "NEWS" },
    { label: "Зөвлөмж", href: "/admin/posts?category=TIP", active: filter === "TIP" },
  ];

  const rows: LinkRow[] = posts.map((p) => {
    const published = p.status === "PUBLISHED";
    return {
      id: p.id,
      href: `/admin/posts/${p.id}`,
      label: `${p.titleMn} — засах`,
      search: [p.titleMn, p.titleEn, p.slug].filter(Boolean).join(" "),
      cells: {
        title: (
          <span className="flex items-center gap-3">
            {p.coverId ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/media/${p.coverId}`} alt="" className="h-10 w-16 shrink-0 rounded-md object-cover" />
            ) : (
              <span className="flex h-10 w-16 shrink-0 items-center justify-center rounded-md bg-soft text-muted">
                <ImageIcon className="size-4" />
              </span>
            )}
            <span className="min-w-0">
              <span className="block max-w-[22rem] truncate font-semibold">{p.titleMn}</span>
              <span className="block truncate text-xs text-muted">/{p.slug}</span>
            </span>
          </span>
        ),
        category: <span className="rounded-md bg-soft px-2 py-0.5 text-xs font-medium">{CATEGORY[p.category]}</span>,
        lang: p.titleEn ? <span className="rounded bg-soft px-1.5 py-0.5 text-xs font-semibold">MN · EN</span> : <span className="text-xs text-muted">MN</span>,
        date: <span className="whitespace-nowrap text-muted">{shortDate(p.publishedAt ?? p.updatedAt)}</span>,
        status: (
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${published ? "bg-ok-soft text-ok" : "bg-soft text-muted"}`}>
            {published ? "Нийтлэгдсэн" : "Ноорог"}
          </span>
        ),
      },
      actions: (
        <>
          {published && (
            <>
              <ShareButtons url={postUrl(origin, p.slug)} title={p.titleMn} size="sm" />
              <a href={`/medee/${p.slug}`} target="_blank" title="Сайт дээр харах" className="flex size-8 items-center justify-center rounded-full border border-line text-muted hover:border-brand hover:text-brand">
                <ExternalLink className="size-3.5" />
              </a>
            </>
          )}
          <DeletePostButton id={p.id} title={p.titleMn} />
        </>
      ),
    };
  });

  return (
    <>
      <nav className="mt-5 flex flex-wrap gap-1 border-b border-line" aria-label="Ангилал">
        {tabs.map((t) => (
          <Link key={t.href} href={t.href} aria-current={t.active ? "page" : undefined} className={`-mb-px border-b-2 px-3.5 py-2 text-sm font-medium transition-colors ${t.active ? "border-brand text-ink" : "border-transparent text-muted hover:text-ink"}`}>
            {t.label}
          </Link>
        ))}
      </nav>
      <LinkTable
        rows={rows}
        searchPlaceholder="Гарчиг, холбоосоор хайх…"
        empty={
          <>
            Нийтлэл алга.{" "}
            <Link href="/admin/posts/new" className="font-semibold text-brand hover:underline">
              Эхний нийтлэлээ бичих →
            </Link>
          </>
        }
        columns={[
          { key: "title", label: "Нийтлэл" },
          { key: "category", label: "Ангилал", className: "hidden md:table-cell" },
          { key: "lang", label: "Хэл", className: "hidden lg:table-cell" },
          { key: "date", label: "Огноо", className: "hidden sm:table-cell" },
          { key: "status", label: "Төлөв" },
        ]}
      />
    </>
  );
}
