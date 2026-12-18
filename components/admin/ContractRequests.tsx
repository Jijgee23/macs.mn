import { Suspense } from "react";
import { loadEmailHistory } from "@/lib/sent-emails";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { formatMnt } from "@/lib/pricing";
import {
  Chips,
  ContactLinks,
  DetailList,
  DetailSection,
  isStatus,
  Loading,
  PageHeader,
  RequestDetail,
  shortDate,
  StatusBadge,
  StatusFilter,
  TwoLine,
} from "@/components/admin/Requests";
import { DataTable, type TableRow } from "@/components/admin/DataTable";
import { ContractDocPanel } from "@/components/admin/ContractDocPanel";
import { docFieldsFor } from "@/lib/contract-doc-fields";
import { contractValues, savedDraft } from "@/lib/contract-docx";
import { loadAllContent } from "@/lib/content";

type Search = Promise<{ [key: string]: string | string[] | undefined }>;

const PERIODS: Record<string, string> = { MONTH: "Сараар", QUARTER: "Улирлаар", YEAR: "Жилээр" };

/** Shared admin list of contract requests (kind NEW) or renewal requests (kind RENEWAL). */
export function ContractRequests({
  kind,
  basePath,
  title,
  description,
  searchParams,
}: {
  kind: "NEW" | "RENEWAL";
  basePath: string;
  title: string;
  description: string;
  searchParams: Search;
}) {
  return (
    <>
      <PageHeader title={title} description={description} />
      <Suspense fallback={<Loading />}>
        <ContractList kind={kind} basePath={basePath} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ContractList({ kind, basePath, searchParams }: { kind: "NEW" | "RENEWAL"; basePath: string; searchParams: Search }) {
  await requireAdmin();
  const { status } = await searchParams;
  const filter = isStatus(status) ? status : undefined;

  const [contracts, counts, { content }] = await Promise.all([
    db.contractRequest.findMany({
      where: { kind, ...(filter && { status: filter }) },
      include: { logo: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    db.contractRequest.groupBy({ by: ["status"], where: { kind }, _count: true }),
    loadAllContent(),
  ]);
  const drafts = await savedDraft(contracts.map((c) => c.id));
  const history = await loadEmailHistory("contract", contracts.map((c) => c.id));
  const listed = content.mn.products.items;
  /** Values the contract template can take from a request; the rest are left for staff to fill in. */
  /** Price data per system for re-pricing in the preview (null where the price is hidden or not set). */
  const docPricing = (c: (typeof contracts)[number]) =>
    c.products.map((name) => {
      const item = listed.find((p) => p.name === name);
      return item && !item.priceHidden && item.price > 0 ? { price: item.price, quarterDiscount: item.quarterDiscount, yearDiscount: item.yearDiscount } : null;
    });
  /** Everything the contract template takes from a request (the rest is left for staff to fill in). */
  const docDefaults = (c: (typeof contracts)[number]) =>
    Object.fromEntries(Object.entries(contractValues(c, listed)).filter(([key]) => !key.startsWith("__")));

  const rows: TableRow[] = contracts.map((c) => {
    const person = c.applicantType === "PERSON";
    const periodOf = (i: number) => PERIODS[c.productPeriods?.[i] ?? c.billingPeriod] ?? c.billingPeriod;
    const periods = [...new Set(c.products.map((_, i) => periodOf(i)))];
    const period = periods.length > 1 ? "Хугацаа өөр өөр" : (periods[0] ?? PERIODS[c.billingPeriod] ?? c.billingPeriod);
    const person2 = (last: string, first: string, ...rest: (string | null)[]) => [`${last} ${first}`, ...rest].filter(Boolean).join(", ");
    return {
      id: c.id,
      title: c.orgName,
      subtitle: `${person ? "Хувь хүн" : "Байгууллага"} · Регистр: ${c.regNo}`,
      badges: <StatusBadge status={c.status} />,
      unread: c.status === "NEW",
      search: [c.orgName, c.regNo, c.email, c.phone, c.businessArea, c.address, ...c.products].filter(Boolean).join(" "),
      cells: {
        who: <TwoLine main={c.orgName} sub={`${person ? "Хувь хүн" : "Байгууллага"} · ${c.regNo}`} />,
        contact: <TwoLine main={c.email} sub={c.phone} />,
        products: <TwoLine main={c.products.join(", ")} sub={`${c.userCount} хэрэглэгч`} />,
        billing: (
          <TwoLine main={c.totalPrice != null ? formatMnt(c.totalPrice) : "—"} sub={period} />
        ),
        date: <span className="whitespace-nowrap text-muted">{shortDate(c.createdAt)}</span>,
        status: <StatusBadge status={c.status} />,
      },
      detail: (
        <RequestDetail kind="contract" item={c} history={history.get(c.id)} email={c.email} subject={kind === "RENEWAL" ? "MACS ERP — гэрээ сунгах хүсэлтийн хариу" : "MACS ERP — гэрээний хүсэлтийн хариу"}>
          <ContractDocPanel id={c.id} email={c.email} defaults={docDefaults(c)} saved={drafts.get(c.id) ?? null} pricing={docPricing(c)} fields={docFieldsFor(c.kind === "RENEWAL" ? "RENEWAL" : "NEW")} />
          <DetailSection title={person ? "Хувь хүн" : "Компани"}>
            <DetailList
              rows={[
                [person ? "Овог, нэр" : "Нэр", c.orgName],
                ["Регистр", c.regNo],
                ["Үйл ажиллагаа", c.businessArea],
                ["Хаяг", c.address],
              ]}
            />
            <div className="mt-3">
              <ContactLinks email={c.email} phone={c.phone} />
            </div>
            {c.logo && (
              <a
                href={`/admin/contract-logo/${c.logo.id}`}
                target="_blank"
                rel="noopener"
                title={c.logo.name}
                className="mt-4 inline-block rounded-lg border border-line bg-white p-2"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/admin/contract-logo/${c.logo.id}`} alt="Лого" className="max-h-20 max-w-48 object-contain" />
              </a>
            )}
          </DetailSection>

          {!person && (
            <>
              <DetailSection title="Захирал">
                <DetailList
                  rows={[
                    ["Овог, нэр", `${c.approverLastName} ${c.approverFirstName}`],
                    ["Албан тушаал", c.approverPosition],
                    ["Утас", c.approverPhone],
                    ["И-мэйл", c.approverEmail],
                  ]}
                />
              </DetailSection>
              <DetailSection title="Гэрээ төлөөлөх ажилтан">
                <DetailList
                  rows={[
                    ["Овог, нэр", person2(c.repLastName, c.repFirstName)],
                    ["Албан тушаал", c.repPosition],
                    ["Утас", c.repPhone],
                    ["И-мэйл", c.repEmail],
                  ]}
                />
              </DetailSection>
              <DetailSection title="Нэхэмжлэх, мессеж">
                <DetailList rows={[["Нэхэмжлэх авах и-мэйл", c.invoiceEmail], ["Мессеж хүлээн авах утас", c.smsPhone]]} />
              </DetailSection>
            </>
          )}

          <DetailSection title="Захиалга">
            <Chips items={c.products} />
            <div className="mt-3">
              <DetailList
                rows={[
                  ["Хэрэглэгчийн тоо", c.products.map((n, i) => `${n}: ${c.productUsers?.[i] ?? c.userCount}`).join(", ") || c.userCount],
                  ["Төлбөрийн хугацаа", c.products.map((n, i) => `${n}: ${periodOf(i)}`).join(", ") || period],
                  ["Төлөх дүн", c.totalPrice != null ? formatMnt(c.totalPrice) : null],
                ]}
              />
            </div>
          </DetailSection>

          {c.message && (
            <DetailSection title="Нэмэлт мэдээлэл">
              <p className="text-sm whitespace-pre-line">{c.message}</p>
            </DetailSection>
          )}
        </RequestDetail>
      ),
    };
  });

  return (
    <>
      <StatusFilter basePath={basePath} filter={filter} counts={counts} />
      <DataTable
        rows={rows}
        empty="Хүсэлт алга."
        searchPlaceholder="Байгууллага, регистр, имэйлээр хайх…"
        columns={[
          { key: "who", label: "Хүсэлт гаргагч" },
          { key: "contact", label: "Холбоо барих", className: "hidden xl:table-cell" },
          { key: "products", label: "Бүтээгдэхүүн", className: "hidden md:table-cell" },
          { key: "billing", label: "Төлбөр", className: "hidden lg:table-cell" },
          { key: "date", label: "Огноо" },
          { key: "status", label: "Төлөв" },
        ]}
      />
    </>
  );
}
