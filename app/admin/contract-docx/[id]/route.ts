import { requireAdmin } from "@/lib/auth";
import { buildContractDocx, contractFor, contractTitle } from "@/lib/contract-docx";
import { docValuesFromQuery } from "@/lib/contract-doc-fields";

/** The contract request filled into the Word contract template, admins only. Edited fields come as v0, v1 … in the query. */
export async function GET(request: Request, { params }: RouteContext<"/admin/contract-docx/[id]">) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[a-z0-9]{20,32}$/.test(id)) return new Response("Not found", { status: 404 });

  const found = await contractFor(id, docValuesFromQuery(new URL(request.url).searchParams));
  if (!found) return new Response("Not found", { status: 404 });
  const buffer = await buildContractDocx(found.values, found.images);

  const name = contractTitle(found.values, found.request.orgName);
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="contract.docx"; filename*=UTF-8''${encodeURIComponent(name)}.docx`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
