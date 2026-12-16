import type { Metadata } from "next";
import { ContractPageView, copyFor } from "./ContractPageView";
import { isLocale, localeHref } from "@/lib/locale";

export async function generateMetadata({ params }: PageProps<"/[lang]/gereenii-huselt">): Promise<Metadata> {
  const { lang } = await params;
  const locale = isLocale(lang) ? lang : "mn";
  const c = copyFor("NEW", locale);
  return {
    title: c.metaTitle,
    description: c.metaDescription,
    alternates: {
      canonical: localeHref(locale, "/gereenii-huselt"),
      languages: { mn: "/gereenii-huselt", en: "/en/gereenii-huselt" },
    },
  };
}

export default function ContractRequestPage() {
  return <ContractPageView kind="NEW" />;
}
