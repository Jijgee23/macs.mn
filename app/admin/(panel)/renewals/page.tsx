import type { Metadata } from "next";
import { ContractRequests } from "@/components/admin/ContractRequests";

export const metadata: Metadata = { title: "Сунгах хүсэлт" };

export default function RenewalRequestsPage({ searchParams }: PageProps<"/admin/renewals">) {
  return <ContractRequests kind="RENEWAL" basePath="/admin/renewals" title="Гэрээ сунгах хүсэлтүүд" description="Одоо байгаа гэрээгээ сунгах хүсэлтүүд. Мөр дээр дарж дэлгэрэнгүйг нээнэ." searchParams={searchParams} />;
}
