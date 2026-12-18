"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { refresh, revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { getSession, hashPassword, requireAdmin, safeNext, startSession, verifyPassword } from "@/lib/auth";
import { CONTENT_TAG, fallbackContent, overlay } from "@/lib/content";
import { notifySupportStatus, PRIMARY_NOTIFY_EMAIL, sendAdminReply } from "@/lib/mail";
import { contactInfoSchema, sectionSchemas, type SectionKey } from "@/content/schema";
import { fieldLabels } from "@/content/admin-labels";
import { logSentEmail } from "@/lib/sent-emails";
import { sendContractDocument } from "@/lib/mail";
import type { PreviewPage } from "@/lib/contract-doc-fields";
import { buildContractDocx, contractFor, contractPreviewHtml, contractTitle } from "@/lib/contract-docx";
import { isDocKey } from "@/lib/contract-doc-fields";

/* ---------- Session ---------- */

export type FormState = { ok?: boolean; error?: string };
export type LoginState = { error?: string };

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILURES = 5;

/**
 * Failed logins per IP+email, kept in memory: enough to slow down password guessing
 * on a single server, and resets on restart.
 */
const loginFailures = new Map<string, number[]>();

function recentFailures(key: string) {
  const cutoff = Date.now() - LOGIN_WINDOW_MS;
  const times = (loginFailures.get(key) ?? []).filter((t) => t > cutoff);
  if (times.length) loginFailures.set(key, times);
  else loginFailures.delete(key);
  return times;
}

/** Compared against when the email is unknown, so both cases take the same time. */
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= hashPassword("not-a-real-password"));

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Имэйл болон нууц үгээ оруулна уу" };

  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const key = `${ip}|${email}`;
  const failures = recentFailures(key);
  if (failures.length >= LOGIN_MAX_FAILURES) {
    const minutes = Math.ceil((failures[0] + LOGIN_WINDOW_MS - Date.now()) / 60000);
    return { error: `Олон удаа буруу оролдлоо. ${minutes} минутын дараа дахин оролдоно уу` };
  }

  const user = await db.adminUser.findUnique({ where: { email } });
  const valid = await verifyPassword(password, user?.passwordHash ?? (await getDummyHash()));
  if (!user || !valid) {
    failures.push(Date.now());
    loginFailures.set(key, failures);
    const left = LOGIN_MAX_FAILURES - failures.length;
    return {
      error:
        left > 0 && left <= 2
          ? `Имэйл эсвэл нууц үг буруу байна. ${left} оролдлого үлдлээ`
          : "Имэйл эсвэл нууц үг буруу байна",
    };
  }

  loginFailures.delete(key);
  await db.adminUser.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await startSession(user, formData.get("remember") === "on");

  redirect(safeNext(formData.get("next")));
}

export async function logout() {
  const session = await getSession();
  session.destroy();
  redirect("/admin/login");
}

/* ---------- Content ---------- */

export type SaveResult = { ok: boolean; errors?: string[]; savedAt?: string };

const LOCALE_LABEL: Record<string, string> = { mn: "MN", en: "EN", all: "" };

function issuePaths(locale: string, error: z.ZodError) {
  return error.issues.map((i) =>
    [LOCALE_LABEL[locale], ...i.path.map((p) => (typeof p === "number" ? `#${p + 1}` : (fieldLabels[String(p)] ?? String(p))))]
      .filter(Boolean)
      .join(" › ") + `: ${i.message}`,
  );
}

/** First place where the MN and EN trees differ in shape (list lengths / keys), if any. */
function shapeMismatch(a: unknown, b: unknown, path: string[] = []): string | null {
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return [...path, "мөрийн тоо"].join(" › ");
    for (let i = 0; i < a.length; i++) {
      const m = shapeMismatch(a[i], b[i], [...path, `#${i + 1}`]);
      if (m) return m;
    }
  } else if (a && b && typeof a === "object" && typeof b === "object") {
    for (const k of Object.keys(a)) {
      const m = shapeMismatch((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], [...path, k]);
      if (m) return m;
    }
  }
  return null;
}

/**
 * Saves one content section. `payload` is JSON: { mn, en } for translated sections,
 * { all } for the language-independent "contact" section.
 */
export async function saveSection(key: string, payload: string): Promise<SaveResult> {
  const admin = await requireAdmin();

  let data: Record<string, unknown>;
  try {
    data = JSON.parse(payload);
  } catch {
    return { ok: false, errors: ["Өгөгдөл уншигдсангүй"] };
  }

  const rows: { locale: string; data: unknown }[] = [];
  const errors: string[] = [];

  if (key === "contact") {
    const parsed = contactInfoSchema.safeParse(data.all);
    if (parsed.success) rows.push({ locale: "all", data: parsed.data });
    else errors.push(...issuePaths("all", parsed.error));
  } else if (key in sectionSchemas) {
    const schema = sectionSchemas[key as SectionKey];
    for (const locale of ["mn", "en"]) {
      // An editor opened before a new text field existed doesn't send it: fill it from the built-in text.
      const parsed = schema.safeParse(overlay(fallbackContent[locale as "mn" | "en"][key as SectionKey], data[locale]));
      if (parsed.success) rows.push({ locale, data: parsed.data });
      else errors.push(...issuePaths(locale, parsed.error));
    }
    const mismatch = errors.length === 0 ? shapeMismatch(data.mn, data.en) : null;
    if (mismatch) errors.push(`MN ба EN ялгаатай: ${mismatch}`);
  } else {
    return { ok: false, errors: ["Ийм хэсэг байхгүй"] };
  }

  if (errors.length) return { ok: false, errors };

  await db.$transaction(
    rows.map((r) =>
      db.contentSection.upsert({
        where: { key_locale: { key, locale: r.locale } },
        create: { key, locale: r.locale, data: r.data as object, updatedBy: admin.email },
        update: { data: r.data as object, updatedBy: admin.email },
      }),
    ),
  );
  updateTag(CONTENT_TAG);
  return { ok: true, savedAt: new Date().toISOString() };
}

/* ---------- Contract pictures (Settings) ---------- */

const mediaUrl = z.string().regex(/^(|\/media\/[a-zA-Z0-9_-]+)$/);
const contractTemplateSchema = z.object({ logoUrl: mediaUrl, stampUrl: mediaUrl, signatureUrl: mediaUrl });

export async function saveContractTemplate(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const parsed = contractTemplateSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: "Зургийн мэдээллийг шалгаад дахин хадгална уу" };
  await db.contentSection.upsert({
    where: { key_locale: { key: "contract-template", locale: "all" } },
    create: { key: "contract-template", locale: "all", data: parsed.data, updatedBy: admin.email },
    update: { data: parsed.data, updatedBy: admin.email },
  });
  revalidatePath("/admin/settings");
  return { ok: true };
}

/* ---------- Contract document (Word) ---------- */

const docValues = z.record(z.string(), z.string().max(300)).transform((v) => Object.fromEntries(Object.entries(v).filter(([k]) => isDocKey(k))));

/** HTML preview of the contract with the staff's edits; `open` lists the placeholders still empty. */
export async function previewContractDoc(id: string, values: Record<string, string>): Promise<{ html?: string; open?: string[]; page?: PreviewPage; error?: string }> {
  await requireAdmin();
  const edited = docValues.safeParse(values);
  const found = edited.success ? await contractFor(id, edited.data) : null;
  if (!found) return { error: "Хүсэлт олдсонгүй" };
  return contractPreviewHtml(found.values, found.images);
}

/** Saves the fields staff filled in for this request's contract, to reopen later. */
export async function saveContractDraft(id: string, values: Record<string, string>): Promise<FormState & { savedAt?: string }> {
  const admin = await requireAdmin();
  const edited = docValues.safeParse(values);
  if (!edited.success || !(await db.contractRequest.findUnique({ where: { id }, select: { id: true } }))) return { error: "Хадгалж чадсангүй" };
  const row = await db.contractDraft.upsert({
    where: { requestId: id },
    create: { requestId: id, values: edited.data, updatedBy: admin.email },
    update: { values: edited.data, updatedBy: admin.email },
  });
  return { ok: true, savedAt: row.updatedAt.toISOString() };
}

/** Emails the filled contract (.docx) to the applicant. */
export async function sendContractDoc(id: string, values: Record<string, string>, note: string): Promise<FormState> {
  const admin = await requireAdmin();
  const edited = docValues.safeParse(values);
  const found = edited.success ? await contractFor(id, edited.data) : null;
  if (!found) return { error: "Хүсэлт олдсонгүй" };
  try {
    await db.contractDraft.upsert({ where: { requestId: id }, create: { requestId: id, values: edited.success ? edited.data : {}, updatedBy: admin.email }, update: { values: edited.success ? edited.data : {}, updatedBy: admin.email } });
    const title = contractTitle(found.values, found.request.orgName);
    const text = note.trim().slice(0, 1000);
    await sendContractDocument(found.request, await buildContractDocx(found.values, found.images), text, title);
    await logSentEmail({ kind: "contract", requestId: id, toEmail: found.request.email, subject: title, body: text || "Гэрээг хавсралтаар илгээсэн.", attachmentName: `${title}.docx`, sentBy: admin.email }).catch((e) => console.error("[admin] failed to log sent email", e));
    await db.contractRequest.updateMany({ where: { id, status: "NEW" }, data: { status: "CONTACTED" } });
    revalidatePath("/admin/contracts");
    revalidatePath("/admin/renewals");
    return { ok: true };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Имэйл илгээж чадсангүй" };
  }
}

/* ---------- Requests ---------- */

const updateSchema = z.object({
  kind: z.enum(["quote", "contact", "contract"]),
  id: z.string().min(1),
  status: z.enum(["NEW", "CONTACTED", "CLOSED"]),
  note: z
    .string()
    .trim()
    .max(2000)
    .transform((v) => v || null),
});

/** Updates status/note on a quote request or a contact message. */
export async function updateRequest(formData: FormData) {
  await requireAdmin();

  const parsed = updateSchema.safeParse({
    kind: formData.get("kind"),
    id: formData.get("id"),
    status: formData.get("status"),
    note: formData.get("note") ?? "",
  });
  if (!parsed.success) return;

  const { kind, id, ...data } = parsed.data;
  if (kind === "quote") {
    await db.quoteRequest.update({ where: { id }, data });
    revalidatePath("/admin/requests");
  } else if (kind === "contract") {
    await db.contractRequest.update({ where: { id }, data });
    revalidatePath("/admin/contracts");
    revalidatePath("/admin/renewals");
  } else {
    await db.contactMessage.update({ where: { id }, data });
    revalidatePath("/admin/messages");
  }
  revalidatePath("/admin");
}

const replySchema = z.object({
  kind: z.enum(["quote", "contact", "contract"]),
  id: z.string().min(1),
  subject: z.string().trim().min(1, "Гарчиг оруулна уу").max(200),
  body: z.string().trim().min(1, "Хариуны текст бичнэ үү").max(8000),
});

/** Emails the admin's reply to whoever sent the request, marks it as contacted and logs the reply in its note. */
export async function replyToRequest(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const parsed = replySchema.safeParse({
    kind: formData.get("kind"),
    id: formData.get("id"),
    subject: formData.get("subject") ?? "",
    body: formData.get("body") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { kind, id, subject, body } = parsed.data;

  const target =
    kind === "quote"
      ? await db.quoteRequest.findUnique({ where: { id }, select: { email: true, locale: true, note: true, status: true } })
      : kind === "contract"
        ? await db.contractRequest.findUnique({ where: { id }, select: { email: true, locale: true, note: true, status: true } })
        : await db.contactMessage.findUnique({ where: { id }, select: { email: true, locale: true, note: true, status: true } });
  if (!target) return { error: "Хүсэлт олдсонгүй" };
  if (!target.email) return { error: "Илгээгч имэйл хаяг үлдээгээгүй байна" };

  try {
    await sendAdminReply({ to: target.email, locale: target.locale, subject, body });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Имэйл илгээж чадсангүй" };
  }

  await logSentEmail({ kind, requestId: id, toEmail: target.email, subject, body, sentBy: admin.email }).catch((e) => console.error("[admin] failed to log sent email", e));

  const stamp = new Intl.DateTimeFormat("mn-MN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ulaanbaatar" }).format(new Date());
  const data = {
    status: target.status === "NEW" ? ("CONTACTED" as const) : target.status,
    note: [target.note, `[${stamp}] Имэйл хариу илгээсэн: ${subject}`].filter(Boolean).join("\n").slice(0, 2000),
  };
  if (kind === "quote") await db.quoteRequest.update({ where: { id }, data });
  else if (kind === "contract") await db.contractRequest.update({ where: { id }, data });
  else await db.contactMessage.update({ where: { id }, data });
  for (const path of ["/admin/requests", "/admin/contracts", "/admin/renewals", "/admin/messages", "/admin"]) revalidatePath(path);
  return { ok: true };
}

const supportUpdateSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["NEW", "RECEIVED", "IN_PROGRESS", "RESOLVED", "REJECTED"]),
  note: z
    .string()
    .trim()
    .max(2000)
    .transform((v) => v || null),
  reply: z
    .string()
    .trim()
    .max(4000)
    .transform((v) => v || null),
  notify: z.boolean(),
});

/**
 * Updates a customer request. A new reply replaces the last one shown on the card; when
 * "notify" is ticked and the status changed or a reply was written, the customer's
 * addresses get an email with the new status and that reply.
 */
export async function updateSupportRequest(formData: FormData) {
  await requireAdmin();

  const parsed = supportUpdateSchema.safeParse({
    id: formData.get("id"),
    status: formData.get("status"),
    note: formData.get("note") ?? "",
    reply: formData.get("reply") ?? "",
    notify: formData.get("notify") === "on",
  });
  if (!parsed.success) return;

  const { id, status, note, reply, notify } = parsed.data;
  const before = await db.supportRequest.findUnique({ where: { id }, select: { status: true } });
  if (!before) return;

  const updated = await db.supportRequest.update({
    where: { id },
    data: { status, note, ...(reply && { reply }) },
  });
  if (notify && (status !== before.status || reply)) {
    // Only this update's reply goes out, not an older one still stored on the request.
    after(() => notifySupportStatus({ ...updated, reply }));
  }
  revalidatePath("/admin/support");
  revalidatePath("/admin");
}

/* ---------- Admin users ---------- */

const password = z.string().min(8, "Нууц үг дор хаяж 8 тэмдэгт байна").max(200);

const newAdminSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Имэйл буруу байна")),
  name: z
    .string()
    .trim()
    .max(120)
    .transform((v) => v || null),
  password,
});

export async function createAdmin(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();

  const parsed = newAdminSchema.safeParse({
    email: formData.get("email") ?? "",
    name: formData.get("name") ?? "",
    password: formData.get("password") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { email, name } = parsed.data;
  if (await db.adminUser.findUnique({ where: { email } })) {
    return { error: "Энэ имэйлтэй админ аль хэдийн бүртгэлтэй" };
  }
  await db.adminUser.create({ data: { email, name, passwordHash: await hashPassword(parsed.data.password) } });
  refresh();
  return { ok: true };
}

export async function deleteAdmin(id: string) {
  const me = await requireAdmin();
  if (id === me.id) return;
  if ((await db.adminUser.count()) <= 1) return;
  await db.adminUser.delete({ where: { id } });
  revalidatePath("/admin/users");
}

export async function setAdminPassword(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = password.safeParse(formData.get("password") ?? "");
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  await db.adminUser.update({ where: { id }, data: { passwordHash: await hashPassword(parsed.data) } });
  return { ok: true };
}

export async function changeOwnPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const user = await db.adminUser.findUniqueOrThrow({ where: { id: me.id } });

  if (!(await verifyPassword(String(formData.get("current") ?? ""), user.passwordHash))) {
    return { error: "Одоогийн нууц үг буруу байна" };
  }
  const parsed = password.safeParse(formData.get("password") ?? "");
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (parsed.data !== formData.get("confirm")) return { error: "Шинэ нууц үг таарахгүй байна" };

  await db.adminUser.update({ where: { id: me.id }, data: { passwordHash: await hashPassword(parsed.data) } });
  return { ok: true };
}

/* ---------- Notification recipients ---------- */

const notifyEmail = z.string().trim().toLowerCase().pipe(z.email("Имэйл буруу байна"));

/** Validates an address for /admin/notify; `exceptId` is the row being edited. */
async function checkNotifyEmail(raw: FormDataEntryValue | null, exceptId?: string) {
  const parsed = notifyEmail.safeParse(raw ?? "");
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const email = parsed.data;
  const existing = await db.notifyRecipient.findUnique({ where: { email } });
  if (email === PRIMARY_NOTIFY_EMAIL || (existing && existing.id !== exceptId)) {
    return { error: "Энэ имэйл жагсаалтад аль хэдийн байна" };
  }
  return { email };
}

/** Adds an address that gets every new-request email (on top of contact@). */
export async function addNotifyRecipient(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const checked = await checkNotifyEmail(formData.get("email"));
  if (!checked.email) return { error: checked.error };
  await db.notifyRecipient.create({ data: { email: checked.email, createdBy: admin.email } });
  refresh();
  return { ok: true };
}

export async function updateNotifyRecipient(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const checked = await checkNotifyEmail(formData.get("email"), id);
  if (!checked.email) return { error: checked.error };
  await db.notifyRecipient.updateMany({ where: { id }, data: { email: checked.email } });
  refresh();
  return { ok: true };
}

export async function deleteNotifyRecipient(id: string) {
  await requireAdmin();
  await db.notifyRecipient.deleteMany({ where: { id } });
  revalidatePath("/admin/notify");
}
