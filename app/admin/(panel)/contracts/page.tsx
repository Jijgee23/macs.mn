import type { Metadata } from "next";
import { ContractRequests } from "@/components/admin/ContractRequests";

export const metadata: Metadata = { title: "Гэрээний хүсэлт" };

export default function ContractRequestsPage({ searchParams }: PageProps<"/admin/contracts">) {
  return <ContractRequests kind="NEW" basePath="/admin/contracts" title="Гэрээний хүсэлтүүд" description="Шинээр гэрээ байгуулах хүсэлтүүд. Мөр дээр дарж дэлгэрэнгүйг нээнэ." searchParams={searchParams} />;
}
