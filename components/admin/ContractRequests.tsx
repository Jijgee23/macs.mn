import { Suspense } from "react";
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
import { parseContractTemplate } from "@/lib/contract-template";
import { RenewalContractSend } from "@/components/admin/RenewalContractSend";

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

  const [contracts, counts, templateRow] = await Promise.all([
    db.contractRequest.findMany({
      where: { kind, ...(filter && { status: filter }) },
      include: { logo: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    db.contractRequest.groupBy({ by: ["status"], where: { kind }, _count: true }),
    kind === "RENEWAL"
      ? db.contentSection.findUnique({ where: { key_locale: { key: "contract-template", locale: "all" } }, select: { data: true } })
      : Promise.resolve(null),
  ]);
  const template = parseContractTemplate(templateRow?.data);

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
        <RequestDetail kind="contract" item={c} email={c.email} subject={kind === "RENEWAL" ? "MACS ERP — гэрээ сунгах хүсэлтийн хариу" : "MACS ERP — гэрээний хүсэлтийн хариу"}>
          {kind === "RENEWAL" && (
            <RenewalContractSend
              id={c.id}
              settings={template}
              request={{
                applicantType: c.applicantType,
                orgName: c.orgName,
                regNo: c.regNo,
                businessArea: c.businessArea,
                address: c.address,
                phone: c.phone,
                email: c.email,
                approverName: `${c.approverLastName} ${c.approverFirstName}`.trim(),
                approverPosition: c.approverPosition,
                approverPhone: c.approverPhone,
                approverEmail: c.approverEmail ?? "",
                representativeName: `${c.repLastName} ${c.repFirstName}`.trim(),
                representativePosition: c.repPosition,
                representativePhone: c.repPhone,
                representativeEmail: c.repEmail,
                invoiceEmail: c.invoiceEmail,
                smsPhone: c.smsPhone,
                products: c.products,
                userCount: c.userCount,
                productUsers: c.productUsers,
                productPeriods: c.productPeriods,
                billingPeriod: c.billingPeriod,
                totalPrice: c.totalPrice,
                message: c.message ?? "",
              }}
            />
          )}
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
