import "server-only";
import { db } from "@/lib/db";

export type RequestKind = "quote" | "contact" | "contract";
export type SentEmailRow = { id: string; toEmail: string; subject: string; body: string; attachmentName: string | null; sentBy: string; createdAt: Date };

/** Emails sent from the panel for these requests, newest first, grouped by request id (one query per list). */
export async function loadEmailHistory(kind: RequestKind, ids: string[]): Promise<Map<string, SentEmailRow[]>> {
  const rows = ids.length
    ? await db.sentEmail.findMany({ where: { kind, requestId: { in: ids } }, orderBy: { createdAt: "desc" } })
    : [];
  const byRequest = new Map<string, SentEmailRow[]>();
  for (const r of rows) byRequest.set(r.requestId, [...(byRequest.get(r.requestId) ?? []), r]);
  return byRequest;
}

export function logSentEmail(data: { kind: RequestKind; requestId: string; toEmail: string; subject: string; body: string; attachmentName?: string | null; sentBy: string }) {
  return db.sentEmail.create({ data: { ...data, attachmentName: data.attachmentName ?? null } });
}
