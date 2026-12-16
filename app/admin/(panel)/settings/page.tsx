import type { Metadata } from "next";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseContractTemplate } from "@/lib/contract-template";
import { Loading, PageHeader } from "@/components/admin/Requests";
import { ContractFormSheet } from "@/components/admin/ContractFormSheet";
import { ContractTemplateSettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Тохиргоо" };

export default function AdminSettingsPage() {
  return (
    <Suspense fallback={<><PageHeader title="Тохиргоо" description="Гэрээний маягтын тохиргоог ачаалж байна." /><Loading /></>}>
      <SettingsContent />
    </Suspense>
  );
}

async function SettingsContent() {
  await requireAdmin();
  const stored = await db.contentSection.findUnique({
    where: { key_locale: { key: "contract-template", locale: "all" } },
    select: { data: true },
  });
  const settings = parseContractTemplate(stored?.data);
  const example = {
    applicantType: "ORG", orgName: "Жишээ байгууллага", regNo: "1234567", businessArea: "Үйлчилгээ",
    address: "Улаанбаатар хот", phone: "7700 0000", email: "info@example.mn",
    approverName: "Бат Болд", approverPosition: "Захирал", approverPhone: "9900 0000", approverEmail: "director@example.mn",
    representativeName: "Дорж Дулмаа", representativePosition: "Менежер", representativePhone: "9911 0000", representativeEmail: "staff@example.mn",
    invoiceEmail: "invoice@example.mn", smsPhone: "9900 0000", products: ["MACS ERP"], userCount: 10,
    billingPeriod: "YEAR", totalPrice: 1200000, message: "",
  };

  return (
    <>
      <PageHeader title="Тохиргоо" description="Гэрээ сунгах маягтад ашиглах байгууллагын мэдээлэл, лого, тамга болон захирлын гарын үсгийг тохируулна." />
      <div className="mt-7 grid gap-7 2xl:grid-cols-[minmax(20rem,0.8fr)_minmax(0,1.2fr)]">
        <ContractTemplateSettingsForm initial={settings} />
        <section className="min-w-0">
          <h2 className="mb-3 text-sm font-semibold">A4 маягтын жишээ</h2>
          <div className="overflow-auto rounded-2xl border border-line bg-soft p-4">
            <ContractFormSheet settings={settings} request={example} />
          </div>
        </section>
      </div>
    </>
  );
}
