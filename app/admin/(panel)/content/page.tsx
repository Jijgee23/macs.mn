import type { Metadata } from "next";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { adminSections } from "@/content/admin-labels";
import { Loading, PageHeader, shortDate, TwoLine } from "@/components/admin/Requests";
import { LinkTable, type LinkRow } from "@/components/admin/LinkTable";

export const metadata: Metadata = { title: "Контент" };

export default function ContentListPage() {
  return (
    <>
      <PageHeader
        title="Контент"
        description="Сайтын текстийг монгол, англи хэлээр засна. Хадгалмагц macs.mn дээр шууд шинэчлэгдэнэ. Мөр дээр дарж засварлагчийг нээнэ."
      />
      <Suspense fallback={<Loading />}>
        <SectionList />
      </Suspense>
    </>
  );
}

async function SectionList() {
  await requireAdmin();
  const saved = await db.contentSection.findMany({
    where: { NOT: { updatedBy: "seed" } },
    orderBy: { updatedAt: "desc" },
    select: { key: true, updatedAt: true, updatedBy: true },
  });
  const last = new Map<string, (typeof saved)[number]>();
  for (const r of saved) if (!last.has(r.key)) last.set(r.key, r);

  const rows: LinkRow[] = adminSections.map((s) => {
    const edit = last.get(s.key);
    return {
      id: s.key,
      href: `/admin/content/${s.key}`,
      label: `${s.title} — засах`,
      search: `${s.title} ${s.description}`,
      cells: {
        section: <TwoLine main={<span className="font-semibold">{s.title}</span>} sub={s.description} />,
        updated: edit ? <span className="whitespace-nowrap text-muted">{shortDate(edit.updatedAt)}</span> : <span className="rounded-md bg-soft px-2 py-0.5 text-xs text-muted">Анхны текст</span>,
        by: <span className="text-muted">{edit?.updatedBy ?? "—"}</span>,
      },
    };
  });

  return (
    <LinkTable
      rows={rows}
      empty="Хэсэг алга."
      searchPlaceholder="Хэсгээр хайх…"
      columns={[
        { key: "section", label: "Хэсэг" },
        { key: "updated", label: "Сүүлд засагдсан" },
        { key: "by", label: "Засварлагч", className: "hidden md:table-cell" },
      ]}
    />
  );
}
