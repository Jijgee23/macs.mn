import type { Metadata } from "next";
import { ContractPageView, copyFor } from "../gereenii-huselt/ContractPageView";
import { isLocale, localeHref } from "@/lib/locale";

export async function generateMetadata({ params }: PageProps<"/[lang]/sungah-huselt">): Promise<Metadata> {
  const { lang } = await params;
  const locale = isLocale(lang) ? lang : "mn";
  const c = copyFor("RENEWAL", locale);
  return {
    title: c.metaTitle,
    description: c.metaDescription,
    alternates: {
      canonical: localeHref(locale, "/sungah-huselt"),
      languages: { mn: "/sungah-huselt", en: "/en/sungah-huselt" },
    },
  };
}

export default function RenewalRequestPage() {
  return <ContractPageView kind="RENEWAL" />;
}
