import type { Metadata } from "next";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseContractTemplate } from "@/lib/contract-template";
import { Loading, PageHeader } from "@/components/admin/Requests";
import { ContractTemplateSettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Гэрээний тохиргоо" };

export default function AdminSettingsPage() {
  return (
    <Suspense fallback={<><PageHeader title="Гэрээний тохиргоо" description="Ачаалж байна." /><Loading /></>}>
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
  return (
    <>
      <PageHeader title="Гэрээний тохиргоо" description="Word гэрээнд автоматаар орох лого, тамга, захирлын гарын үсэг. Зургууд текстийг дарахгүй, тусдаа мөрөнд байрлана." />
      <div className="mt-7 max-w-2xl">
        <ContractTemplateSettingsForm initial={parseContractTemplate(stored?.data)} />
      </div>
    </>
  );
}
