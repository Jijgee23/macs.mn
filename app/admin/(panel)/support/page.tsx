import type { Metadata } from "next";
import { Suspense } from "react";
import { Paperclip } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { inquiryLabels } from "@/lib/mail";
import { ContactLinks, DetailList, DetailSection, Loading, PageHeader, shortDate, StatusFilter, TwoLine } from "@/components/admin/Requests";
import { isSupportStatus, SUPPORT_STATUS_LABELS, SupportDetail, SupportStatusBadge, UrgencyBadge } from "@/components/admin/SupportRequests";
import { DataTable, type TableRow } from "@/components/admin/DataTable";

export const metadata: Metadata = { title: "Хэрэглэгчийн хүсэлт" };

export default function SupportRequestsPage({ searchParams }: PageProps<"/admin/support">) {
  return (
    <>
      <PageHeader title="MACS хэрэглэгчийн хүсэлтүүд" description="Одоо MACS ашиглаж буй хэрэглэгчдийн тусламжийн хүсэлт. Төлөв солиход хэрэглэгч имэйлээр мэдэгдэл авна." />
      <Suspense fallback={<Loading />}>
        <SupportList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function SupportList({ searchParams }: { searchParams: PageProps<"/admin/support">["searchParams"] }) {
  await requireAdmin();
  const { status } = await searchParams;
  const filter = isSupportStatus(status) ? status : undefined;

  const [requests, counts, label] = await Promise.all([
    db.supportRequest.findMany({
      where: filter ? { status: filter } : undefined,
      orderBy: { createdAt: "desc" },
      take: 200,
      include: { attachments: { select: { id: true, name: true, size: true }, orderBy: { createdAt: "asc" } } },
    }),
    db.supportRequest.groupBy({ by: ["status"], _count: true }),
    inquiryLabels(),
  ]);

  const rows: TableRow[] = requests.map((r) => {
    const ref = `#${r.id.slice(-8).toUpperCase()}`;
    const type = label.supportType(r.type);
    const urgency = <UrgencyBadge urgency={r.urgency} label={label.urgency(r.urgency)} />;
    return {
      id: r.id,
      title: r.company,
      subtitle: [type, r.name, ref].filter(Boolean).join(" · "),
      badges: (
        <>
          <SupportStatusBadge status={r.status} />
          {urgency}
        </>
      ),
      unread: r.status === "NEW",
      search: [r.company, r.name, r.phone, ...r.emails, type, r.message, ref].filter(Boolean).join(" "),
      cells: {
        who: <TwoLine main={r.company} sub={r.name} />,
        type: <TwoLine main={type} sub={ref} />,
        urgency,
        files: r.attachments.length > 0 ? (
          <span className="inline-flex items-center gap-1 text-muted">
            <Paperclip className="size-3.5" aria-hidden /> {r.attachments.length}
          </span>
        ) : null,
        date: <span className="whitespace-nowrap text-muted">{shortDate(r.createdAt)}</span>,
        status: <SupportStatusBadge status={r.status} />,
      },
      detail: (
        <SupportDetail item={r}>
          <DetailSection title="Холбоо барих">
            <ContactLinks phone={r.phone} />
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {r.emails.map((email) => (
                <a key={email} href={`mailto:${email}`} className="text-brand hover:underline">
                  {email}
                </a>
              ))}
            </div>
            <div className="mt-3">
              <DetailList rows={[["Байгууллага", r.company], ["Нэр", r.name], ["Төрөл", type], ["Дугаар", ref]]} />
            </div>
          </DetailSection>
          <DetailSection title="Хүсэлт">
            <p className="text-sm whitespace-pre-line">{r.message}</p>
          </DetailSection>
        </SupportDetail>
      ),
    };
  });

  return (
    <>
      <StatusFilter basePath="/admin/support" filter={filter} counts={counts} labels={SUPPORT_STATUS_LABELS} />
      <DataTable
        rows={rows}
        empty="Хүсэлт алга."
        searchPlaceholder="Байгууллага, дугаар, төрлөөр хайх…"
        columns={[
          { key: "who", label: "Байгууллага" },
          { key: "type", label: "Төрөл", className: "hidden md:table-cell" },
          { key: "urgency", label: "Яаралтай байдал", className: "hidden lg:table-cell" },
          { key: "files", label: "", className: "hidden md:table-cell w-12" },
          { key: "date", label: "Огноо" },
          { key: "status", label: "Төлөв" },
        ]}
      />
    </>
  );
}
