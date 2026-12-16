import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";

/**
 * Logo sent with a contract request, admins only. It was decoded and re-encoded to WebP when
 * it was received, so it is safe to show inline; the CSP and nosniff keep it inert regardless.
 */
export async function GET(_request: Request, { params }: RouteContext<"/admin/contract-logo/[id]">) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[a-z0-9]{20,32}$/.test(id)) return new Response("Not found", { status: 404 });

  const logo = await db.contractLogo.findUnique({ where: { id }, select: { mime: true, data: true } });
  if (!logo) return new Response("Not found", { status: 404 });

  return new Response(new Uint8Array(logo.data), {
    headers: {
      "Content-Type": logo.mime,
      "Content-Length": String(logo.data.length),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
