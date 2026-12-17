import type { ContractTemplateSettings } from "@/lib/contract-template";

export type RenewalFormData = {
  applicantType: string;
  orgName: string;
  regNo: string;
  businessArea: string;
  address: string;
  phone: string;
  email: string;
  approverName: string;
  approverPosition: string;
  approverPhone: string;
  approverEmail: string;
  representativeName: string;
  representativePosition: string;
  representativePhone: string;
  representativeEmail: string;
  invoiceEmail: string;
  smsPhone: string;
  products: string[];
  userCount: number;
  productUsers?: number[];
  productPeriods?: string[];
  billingPeriod: string;
  totalPrice: number | null;
  message: string;
};

const periods: Record<string, string> = { MONTH: "Сараар", QUARTER: "Улирлаар", YEAR: "Жилээр" };

export function ContractFormSheet({ settings, request }: { settings: ContractTemplateSettings; request: RenewalFormData }) {
  const rows: [string, string][] = [
    ["Хүсэлт гаргагчийн төрөл", request.applicantType === "PERSON" ? "Хувь хүн" : "Байгууллага"],
    [request.applicantType === "PERSON" ? "Овог, нэр" : "Байгууллагын нэр", request.orgName],
    ["Регистрийн дугаар", request.regNo],
    ["Үйл ажиллагааны чиглэл", request.businessArea || "—"],
    ["Сунгах гэрээний дугаар", "____________________________"],
    ["Хаяг", request.address],
    ["Холбоо барих утас", request.phone],
    ["И-мэйл", request.email],
  ];
  const serviceRows: [string, string][] = [
    ["Үйлчилгээ", request.products.join(", ") || "—"],
    ["Сунгах хугацаа", "Эхлэх огноо: ____________ · Дуусах огноо: ____________"],
    ["Хэрэглэгчийн тоо", request.products.map((n, i) => `${n}: ${request.productUsers?.[i] ?? request.userCount}`).join(", ") || String(request.userCount)],
    ["Төлбөрийн хугацаа", request.products.map((n, i) => `${n}: ${periods[request.productPeriods?.[i] ?? request.billingPeriod] ?? ""}`).join(", ") || (periods[request.billingPeriod] ?? request.billingPeriod)],
    ["Нэг хугацаанд төлөх дүн", request.totalPrice == null ? "Үнийн санал шаардлагатай" : `${request.totalPrice.toLocaleString("mn-MN")} ₮`],
  ];
  const personRows: [string, string][] = [
    ["Захирал / эрх бүхий төлөөлөгч", request.approverName],
    ["Албан тушаал", request.approverPosition || "—"],
    ["Утас, и-мэйл", [request.approverPhone, request.approverEmail].filter(Boolean).join(" · ") || "—"],
    ["Гэрээ хариуцах ажилтан", request.representativeName],
    ["Албан тушаал", request.representativePosition || "—"],
    ["Утас, и-мэйл", [request.representativePhone, request.representativeEmail].filter(Boolean).join(" · ") || "—"],
    ["Нэхэмжлэх хүлээн авах и-мэйл", request.invoiceEmail || "—"],
    ["Мессеж хүлээн авах утас", request.smsPhone || "—"],
  ];

  function rowsTable(items: [string, string][]) {
    return (
      <table className="mt-3 w-full border-collapse text-xs">
        <tbody>
          {items.map(([label, value], index) => (
            <tr key={`${index}-${label}`}>
              <th className="w-[36%] border border-zinc-300 bg-zinc-50 px-2.5 py-1.5 text-left font-semibold">{label}</th>
              <td className="border border-zinc-300 px-2.5 py-1.5">{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  return (
    <article className="contract-sheet mx-auto box-border bg-white p-[10mm_15mm] text-zinc-900 shadow-xl print:shadow-none">
      <header className="flex min-h-16 items-center justify-between gap-8 border-b-2 border-red-700 pb-3">
        {settings.logoUrl ? <img src={settings.logoUrl} alt="Компанийн лого" className="max-h-16 max-w-40 object-contain" /> : <strong className="text-lg">{settings.companyName}</strong>}
        <div className="text-right text-xs leading-6 text-zinc-600">
          <p className="font-semibold text-zinc-900">{settings.companyName}</p>
          {settings.registrationNo && <p>Регистр: {settings.registrationNo}</p>}
          {settings.address && <p>{settings.address}</p>}
          <p>{[settings.phone, settings.email].filter(Boolean).join(" · ")}</p>
        </div>
      </header>

      <p className="mt-5 text-right text-xs text-zinc-500">Огноо: {new Intl.DateTimeFormat("mn-MN", { dateStyle: "long", timeZone: "Asia/Ulaanbaatar" }).format(new Date())}</p>
      <h2 className="mt-3 text-center text-xl font-bold tracking-wide">ГЭРЭЭ СУНГАХ МАЯГТ</h2>
      <p className="mt-1 text-center text-xs text-zinc-500">Хүсэлтийн мэдээллийг баталгаажуулах зориулалттай</p>
      <p className="mt-3 text-xs leading-5">Сайн байна уу, <strong>{request.orgName}</strong>. Гэрээ сунгах хүсэлтийн мэдээллээ шалгана уу. Засвар шаардлагатай бол манай байгууллагатай холбогдоно уу.</p>

      <h3 className="mt-3 text-xs font-bold uppercase tracking-wide">1. Харилцагчийн мэдээлэл</h3>
      {rowsTable(rows)}
      <h3 className="mt-3 text-xs font-bold uppercase tracking-wide">2. Үйлчилгээ ба төлбөрийн нөхцөл</h3>
      {rowsTable(serviceRows)}
      <h3 className="mt-3 text-xs font-bold uppercase tracking-wide">3. Эрх бүхий төлөөлөгч, холбоо барих мэдээлэл</h3>
      {rowsTable(personRows)}

      {request.message && <p className="mt-3 whitespace-pre-line text-xs leading-5"><strong>Нэмэлт тайлбар:</strong> {request.message}</p>}
      <p className="mt-3 text-[10px] leading-4 text-zinc-500">Энэхүү маягт нь сунгах хүсэлтийн мэдээллийг нягтлахад зориулагдсан. Гэрээний хүчинтэй хугацаа болон бусад нөхцөлийг талуудын баталгаажуулсан гэрээнд тусгана.</p>

      <div className="mt-5 grid grid-cols-2 gap-8 border-t border-zinc-300 pt-3 text-xs">
        <div>
          <p className="font-bold">ҮЙЛЧИЛГЭЭ ҮЗҮҮЛЭГЧ</p>
          <p className="mt-2">{settings.companyName}</p>
          <p className="mt-1 font-semibold">Захирал: {settings.directorName || "____________________"}</p>
          <div className="mt-2 flex h-14 items-center gap-2">
            {settings.signatureUrl && <img src={settings.signatureUrl} alt="Захирлын гарын үсэг" className="max-h-12 max-w-32 object-contain" />}
            <span className="text-[10px] text-zinc-500">Гарын үсэг</span>
          </div>
          {settings.stampUrl && <img src={settings.stampUrl} alt="Компанийн тамга" className="mt-1 size-20 object-contain" />}
        </div>
        <div>
          <p className="font-bold">ЗАХИАЛАГЧ</p>
          <p className="mt-2">{request.orgName}</p>
          <p className="mt-1 font-semibold">Төлөөлөгч: {request.approverName || "____________________"}</p>
          <div className="mt-2 h-14 border-b border-dashed border-zinc-400" />
          <p className="mt-1 text-[10px] text-zinc-500">Гарын үсэг, тамга</p>
        </div>
      </div>

      <footer className="mt-12 border-t border-zinc-200 pt-4 text-center text-xs leading-5 text-zinc-500">
        {settings.companyName}{settings.address ? ` · ${settings.address}` : ""}
      </footer>
    </article>
  );
}
