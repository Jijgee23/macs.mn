import type { Metadata } from "next";
import { Suspense } from "react";
import { loadEmailHistory } from "@/lib/sent-emails";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { inquiryLabels } from "@/lib/mail";
import { Chips, ContactLinks, DetailList, DetailSection, isStatus, Loading, PageHeader, RequestDetail, shortDate, StatusBadge, StatusFilter, TwoLine } from "@/components/admin/Requests";
import { DataTable, type TableRow } from "@/components/admin/DataTable";

export const metadata: Metadata = { title: "Үнийн санал" };

export default function QuoteRequestsPage({ searchParams }: PageProps<"/admin/requests">) {
  return (
    <>
      <PageHeader title="Үнийн саналын хүсэлтүүд" description="Сайтын «Үнийн санал» маягтаар ирсэн хүсэлтүүд. Мөр дээр дарж дэлгэрэнгүйг нээнэ." />
      <Suspense fallback={<Loading />}>
        <QuoteList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function QuoteList({ searchParams }: { searchParams: PageProps<"/admin/requests">["searchParams"] }) {
  await requireAdmin();
  const { status } = await searchParams;
  const filter = isStatus(status) ? status : undefined;

  const [quotes, counts, label] = await Promise.all([
    db.quoteRequest.findMany({ where: filter ? { status: filter } : undefined, orderBy: { createdAt: "desc" }, take: 200 }),
    db.quoteRequest.groupBy({ by: ["status"], _count: true }),
    inquiryLabels(),
  ]);

  const history = await loadEmailHistory("quote", quotes.map((q) => q.id));

  const rows: TableRow[] = quotes.map((q) => {
    const title = q.company ?? q.name ?? q.email ?? q.phone ?? "Нэргүй";
    const products = q.products.map(label.product);
    const periodName: Record<string, string> = { MONTH: "Сараар", QUARTER: "Улирлаар", YEAR: "Жилээр" };
    const detailItems = q.products.map((n, i) => `${label.product(n)} · ${q.productUsers[i] ?? 1} хэрэглэгч · ${periodName[q.productPeriods[i]] ?? "Сараар"}`);
    return {
      id: q.id,
      title,
      subtitle: q.company ? (q.name ?? undefined) : undefined,
      badges: <StatusBadge status={q.status} />,
      unread: q.status === "NEW",
      search: [title, q.name, q.email, q.phone, q.message, ...products].filter(Boolean).join(" "),
      cells: {
        who: <TwoLine main={title} sub={q.company ? q.name : null} />,
        contact: <TwoLine main={q.email ?? q.phone ?? "—"} sub={q.email ? q.phone : null} />,
        products: <TwoLine main={products.join(", ") || "—"} />,
        date: <span className="whitespace-nowrap text-muted">{shortDate(q.createdAt)}</span>,
        status: <StatusBadge status={q.status} />,
      },
      detail: (
        <RequestDetail kind="quote" item={q} history={history.get(q.id)} email={q.email} subject="MACS ERP — таны үнийн саналын хариу">
          <DetailSection title="Холбоо барих">
            <ContactLinks email={q.email} phone={q.phone} />
            <div className="mt-3">
              <DetailList rows={[["Нэр", q.name], ["Байгууллага", q.company]]} />
            </div>
          </DetailSection>
          {products.length > 0 && (
            <DetailSection title="Сонирхсон бүтээгдэхүүн">
              <Chips items={detailItems} />
            </DetailSection>
          )}
          {q.message && (
            <DetailSection title="Мессеж">
              <p className="text-sm whitespace-pre-line">{q.message}</p>
            </DetailSection>
          )}
        </RequestDetail>
      ),
    };
  });

  return (
    <>
      <StatusFilter basePath="/admin/requests" filter={filter} counts={counts} />
      <DataTable
        rows={rows}
        empty="Хүсэлт алга."
        searchPlaceholder="Нэр, имэйл, бүтээгдэхүүнээр хайх…"
        columns={[
          { key: "who", label: "Хүсэлт гаргагч" },
          { key: "contact", label: "Холбоо барих", className: "hidden md:table-cell" },
          { key: "products", label: "Бүтээгдэхүүн", className: "hidden lg:table-cell" },
          { key: "date", label: "Огноо" },
          { key: "status", label: "Төлөв" },
        ]}
      />
    </>
  );
}
