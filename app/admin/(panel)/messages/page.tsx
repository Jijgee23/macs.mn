import type { Metadata } from "next";
import { Suspense } from "react";
import { loadEmailHistory } from "@/lib/sent-emails";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { inquiryLabels } from "@/lib/mail";
import { ContactLinks, DetailList, DetailSection, isStatus, Loading, PageHeader, RequestDetail, shortDate, StatusBadge, StatusFilter, TwoLine } from "@/components/admin/Requests";
import { DataTable, type TableRow } from "@/components/admin/DataTable";

export const metadata: Metadata = { title: "Санал хүсэлт" };

export default function MessagesPage({ searchParams }: PageProps<"/admin/messages">) {
  return (
    <>
      <PageHeader title="Санал хүсэлтүүд" description="«Холбоо барих» маягтаар ирсэн мессежүүд. Мөр дээр дарж дэлгэрэнгүйг нээнэ." />
      <Suspense fallback={<Loading />}>
        <MessageList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function MessageList({ searchParams }: { searchParams: PageProps<"/admin/messages">["searchParams"] }) {
  await requireAdmin();
  const { status } = await searchParams;
  const filter = isStatus(status) ? status : undefined;

  const [messages, counts, label] = await Promise.all([
    db.contactMessage.findMany({ where: filter ? { status: filter } : undefined, orderBy: { createdAt: "desc" }, take: 200 }),
    db.contactMessage.groupBy({ by: ["status"], _count: true }),
    inquiryLabels(),
  ]);

  const history = await loadEmailHistory("contact", messages.map((m) => m.id));

  const rows: TableRow[] = messages.map((m) => {
    const title = m.name ?? m.email ?? m.phone ?? "Нэргүй";
    const topic = label.topic(m.topic);
    return {
      id: m.id,
      title,
      subtitle: topic,
      badges: <StatusBadge status={m.status} />,
      unread: m.status === "NEW",
      search: [title, m.email, m.phone, topic, m.message].filter(Boolean).join(" "),
      cells: {
        who: <TwoLine main={title} sub={m.name ? (m.email ?? m.phone) : null} />,
        topic: <span className="rounded-md bg-soft px-2 py-0.5 text-xs font-medium">{topic}</span>,
        message: <TwoLine main={m.message.replace(/\s+/g, " ")} />,
        date: <span className="whitespace-nowrap text-muted">{shortDate(m.createdAt)}</span>,
        status: <StatusBadge status={m.status} />,
      },
      detail: (
        <RequestDetail kind="contact" item={m} history={history.get(m.id)} email={m.email} subject="MACS ERP — таны санал хүсэлтийн хариу">
          <DetailSection title="Илгээгч">
            <ContactLinks email={m.email} phone={m.phone} />
            <div className="mt-3">
              <DetailList rows={[["Нэр", m.name], ["Сэдэв", topic]]} />
            </div>
          </DetailSection>
          <DetailSection title="Мессеж">
            <p className="text-sm whitespace-pre-line">{m.message}</p>
          </DetailSection>
        </RequestDetail>
      ),
    };
  });

  return (
    <>
      <StatusFilter basePath="/admin/messages" filter={filter} counts={counts} />
      <DataTable
        rows={rows}
        empty="Мессеж алга."
        searchPlaceholder="Нэр, сэдэв, мессежээр хайх…"
        columns={[
          { key: "who", label: "Илгээгч" },
          { key: "topic", label: "Сэдэв", className: "hidden md:table-cell" },
          { key: "message", label: "Мессеж", className: "hidden lg:table-cell" },
          { key: "date", label: "Огноо" },
          { key: "status", label: "Төлөв" },
        ]}
      />
    </>
  );
}
