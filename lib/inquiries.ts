import "server-only";
import { headers } from "next/headers";
import { after } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { loadAllContent } from "@/lib/content";
import { notifyNewContact, notifyNewContract, notifyNewQuote, notifySupportReceived } from "@/lib/mail";
import { verifyRecaptcha } from "@/lib/recaptcha";
import {
  contactTopics,
  SUPPORT_MAX_BYTES,
  SUPPORT_MAX_EMAILS,
  SUPPORT_MAX_FILES,
  supportFileExtensions,
  supportTypes,
  supportUrgencies,
  type FormErrorCode,
} from "@/content/common";
import type { Locale } from "@/lib/locale";
import { billingPeriods, periodTotal } from "@/lib/pricing";
import sharp from "sharp";

/**
 * Spam checks (reCAPTCHA, then per-IP rate limit; the honeypot is checked in the
 * actions), validation and storage for the quote and contact forms. Quote requests
 * need an email (the quote is sent there); everything else, and the whole contact
 * form apart from the message, is optional. Support requests (existing customers) need
 * the organization, a phone, at least one email and the message, and may carry files.
 */

export type InquiryResult = {
  ok: boolean;
  error?: FormErrorCode;
  errors?: Partial<Record<string, FormErrorCode[]>>;
};

const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX = 3;

const code = (c: FormErrorCode) => c;

const optionalText = (max: number) =>
  z.string().trim().max(max, code("tooLong")).transform((v) => v || null);
const requiredText = (max: number) => z.string().trim().min(1, code("required")).max(max, code("tooLong"));
const email = z.string().trim().toLowerCase().min(1, code("required")).pipe(z.email(code("invalidEmail")));
const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .refine((v) => v === "" || z.email().safeParse(v).success, code("invalidEmail"))
  .transform((v) => v || null);

const isPhone = (v: string) => {
  const digits = v.replace(/\D/g, "").length;
  return /^[+\d][\d\s-]*$/.test(v) && digits >= 8 && digits <= 15;
};
const optionalPhone = z
  .string()
  .trim()
  .refine((v) => v === "" || isPhone(v), code("invalidPhone"))
  .transform((v) => v || null);

const quoteSchema = z.object({
  email,
  phone: optionalPhone,
  name: optionalText(120),
  company: optionalText(200),
  message: optionalText(2000),
  products: z.array(z.string().trim().max(120)).max(30).catch([]),
  /** Users and billing period per system, keyed by product name. */
  productUsers: z.record(z.string(), z.string()).catch({}),
  productPeriods: z.record(z.string(), z.string()).catch({}),
});

const regNoText = z.string().trim().min(1, code("required")).transform((v) => v.replace(/\s+/g, "").toUpperCase());
/** Organization register: 7 digits. */
const orgRegNo = regNoText.refine((v) => /^\d{7}$/.test(v), code("invalidRegNo"));
/** Individual register: 2 letters + 8 digits (e.g. УБ12345678). */
const personRegNo = regNoText.refine((v) => /^\p{L}{2}\d{8}$/u.test(v), code("invalidRegNo"));
const userCount = z
  .string()
  .trim()
  .min(1, code("required"))
  .refine((v) => /^\d{1,6}$/.test(v) && Number(v) >= 1, code("invalidNumber"))
  .transform(Number);

const requiredPhone = z.string().trim().min(1, code("required")).refine(isPhone, code("invalidPhone"));

const contractCommon = {
  address: requiredText(300),
  phone: requiredPhone,
  email,
  products: z.array(z.string().trim().max(120)).max(30).catch([]),
  userCount,
  /** Users per system, keyed by product name (validated against the chosen products in createContract). */
  productUsers: z.record(z.string(), z.string()).catch({}),
  /** Billing period per system, keyed by product name. */
  productPeriods: z.record(z.string(), z.string()).catch({}),
  billingPeriod: z.enum(billingPeriods).catch("MONTH"),
  message: optionalText(2000),
};

const orgContractSchema = z.object({
  regNo: orgRegNo,
  orgName: requiredText(200),
  businessArea: requiredText(200),
  directorLastName: requiredText(80),
  directorFirstName: requiredText(80),
  directorPhone: requiredPhone,
  directorEmail: optionalEmail,
  repLastName: requiredText(80),
  repFirstName: requiredText(80),
  repPosition: requiredText(120),
  repPhone: requiredPhone,
  repEmail: email,
  invoiceEmail: email,
  smsPhone: requiredPhone,
  ...contractCommon,
});

const personContractSchema = z.object({
  regNo: personRegNo,
  personLastName: requiredText(80),
  personFirstName: requiredText(80),
  ...contractCommon,
});

/**
 * An organization is stored with its director in the approver* columns (no position) and the
 * employee who represents it in the rep* columns.
 */
const orgAsContract = ({
  directorLastName,
  directorFirstName,
  directorPhone,
  directorEmail,
  ...rest
}: z.infer<typeof orgContractSchema>) => ({
  ...rest,
  applicantType: "ORG",
  approverLastName: directorLastName,
  approverFirstName: directorFirstName,
  approverPosition: "",
  approverPhone: directorPhone,
  approverEmail: directorEmail,
});

/** An individual signs for themselves: stored like an organization whose name, director and representative are that person. */
const personAsContract = ({ personLastName: last, personFirstName: first, ...rest }: z.infer<typeof personContractSchema>) => ({
  ...rest,
  applicantType: "PERSON",
  orgName: `${last} ${first}`,
  businessArea: "",
  approverLastName: last,
  approverFirstName: first,
  approverPosition: "",
  approverPhone: rest.phone,
  approverEmail: rest.email,
  repLastName: last,
  repFirstName: first,
  repPosition: "",
  repPhone: rest.phone,
  repEmail: rest.email,
  invoiceEmail: rest.email,
  smsPhone: rest.phone,
});

const contactSchema = z.object({
  name: optionalText(120),
  email: optionalEmail,
  phone: optionalPhone,
  topic: z.enum(contactTopics).catch("general"),
  message: requiredText(4000),
});

/** "a@x.mn, b@y.mn" (commas, semicolons, spaces or new lines) → unique lowercase addresses. */
const emailList = z
  .string()
  .transform((v) => [...new Set(v.toLowerCase().split(/[\s,;]+/).filter(Boolean))])
  .pipe(
    z
      .array(z.email(code("invalidEmail")))
      .min(1, code("required"))
      .max(SUPPORT_MAX_EMAILS, code("tooManyEmails")),
  );

const supportSchema = z.object({
  company: requiredText(200),
  name: optionalText(120),
  phone: z.string().trim().min(1, code("required")).refine(isPhone, code("invalidPhone")),
  emails: emailList,
  type: z.enum(supportTypes).catch("other"),
  urgency: z.enum(supportUrgencies).catch("normal"),
  message: requiredText(4000),
});

const extensionOf = (name: string) => name.slice(name.lastIndexOf(".")).toLowerCase();

/** Drops empty inputs (no file chosen) and checks count, total size and extension. */
function checkFiles(files: File[]): { files: File[] } | { error: FormErrorCode } {
  const chosen = files.filter((f) => f.size > 0 && f.name);
  if (chosen.length > SUPPORT_MAX_FILES) return { error: "tooManyFiles" };
  if (chosen.reduce((sum, f) => sum + f.size, 0) > SUPPORT_MAX_BYTES) return { error: "filesTooLarge" };
  if (chosen.some((f) => !(supportFileExtensions as readonly string[]).includes(extensionOf(f.name)))) {
    return { error: "fileType" };
  }
  return { files: chosen };
}

/** Client IP as set by nginx (which overwrites any client-supplied X-Forwarded-For). */
async function clientIp() {
  return (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || null;
}

const since = () => new Date(Date.now() - RATE_LIMIT_WINDOW_MS);

function invalid(error: z.ZodError): InquiryResult {
  return { ok: false, errors: z.flattenError(error).fieldErrors as InquiryResult["errors"] };
}

export async function createQuote(input: unknown, locale: Locale, captchaToken: string): Promise<InquiryResult> {
  const ip = await clientIp();
  if (!(await verifyRecaptcha(captchaToken, ip))) return { ok: false, error: "captcha" };

  const parsed = quoteSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  try {
    // Only products the site actually lists are accepted.
    const { content } = await loadAllContent();
    const allowed = new Set([...content[locale].products.items.filter((p) => !p.hidden).map((p) => p.name)]);
    const products = [...new Set(parsed.data.products)].filter((p) => allowed.has(p));
    const { productUsers: usersByName, productPeriods: periodsByName, ...rest } = parsed.data;
    const productUsers = products.map((name) => (/^\d{1,6}$/.test(usersByName[name]?.trim() ?? "") ? Math.max(1, Number(usersByName[name])) : 1));
    const productPeriods = products.map((name) => billingPeriods.find((b) => b === periodsByName[name]) ?? "MONTH");

    if (ip && (await db.quoteRequest.count({ where: { ip, createdAt: { gte: since() } } })) >= RATE_LIMIT_MAX) {
      return { ok: false, error: "rateLimited" };
    }
    const record = await db.quoteRequest.create({ data: { ...rest, products, productUsers, productPeriods, locale, ip } });
    after(() => notifyNewQuote(record));
    return { ok: true };
  } catch (err) {
    console.error("[inquiry] failed to save quote request", err);
    return { ok: false, error: "unavailable" };
  }
}

const LOGO_MAX_BYTES = 2 * 1024 * 1024;
const LOGO_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

/**
 * Optional company logo: PNG/JPG/WebP up to 2MB. It is decoded and re-encoded to WebP ≤800px,
 * which proves it is a real image and strips metadata. null = none chosen.
 */
async function checkLogo(file: File | null): Promise<{ logo: { name: string; mime: string; size: number; data: Buffer<ArrayBuffer> } | null } | { error: FormErrorCode }> {
  if (!file || file.size === 0 || !file.name) return { logo: null };
  if (file.size > LOGO_MAX_BYTES) return { error: "filesTooLarge" };
  if (!LOGO_TYPES.has(file.type)) return { error: "fileType" };
  try {
    const encoded = await sharp(Buffer.from(await file.arrayBuffer()), { animated: false })
      .rotate()
      .resize({ width: 800, height: 800, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();
    const data = Buffer.from(encoded);
    const base = file.name.replace(/\.[^.]*$/, "").replace(/[\\/\r\n"]/g, "_").slice(0, 120) || "logo";
    return { logo: { name: `${base}.webp`, mime: "image/webp", size: data.length, data } };
  } catch {
    return { error: "fileType" };
  }
}

export async function createContract(
  input: unknown,
  locale: Locale,
  captchaToken: string,
  logoFile: File | null = null,
  kind: "NEW" | "RENEWAL" = "NEW",
): Promise<InquiryResult> {
  const ip = await clientIp();
  if (!(await verifyRecaptcha(captchaToken, ip))) return { ok: false, error: "captcha" };

  const isPerson = (input as { type?: unknown } | null)?.type === "PERSON";
  const result = isPerson ? personContractSchema.safeParse(input) : orgContractSchema.safeParse(input);
  const checked = isPerson ? { logo: null } : await checkLogo(logoFile);
  if (!result.success || "error" in checked) {
    const errors = result.success ? {} : invalid(result.error).errors;
    return { ok: false, errors: { ...errors, ...("error" in checked && { logo: [checked.error] }) } };
  }
  const data = isPerson
    ? personAsContract(result.data as z.infer<typeof personContractSchema>)
    : orgAsContract(result.data as z.infer<typeof orgContractSchema>);

  try {
    // Only products the site actually lists are accepted, and at least one must be chosen.
    const { content } = await loadAllContent();
    const listed = content[locale].products.items.filter((p) => !p.hidden);
    const allowed = new Set(listed.map((p) => p.name));
    const products = [...new Set(data.products)].filter((p) => allowed.has(p));
    if (products.length === 0) return { ok: false, errors: { products: ["required"] } };

    // Every chosen system needs its own user count.
    const { productUsers: usersByName, productPeriods: periodsByName, ...rest } = data;
    const productUsers = products.map((name) => (/^\d{1,6}$/.test(usersByName[name]?.trim() ?? "") ? Number(usersByName[name]) : 0));
    if (productUsers.some((n) => n < 1)) return { ok: false, errors: { userCount: ["invalidNumber"] } };

    const productPeriods = products.map((name) => billingPeriods.find((b) => b === periodsByName[name]) ?? "MONTH");

    // The total is always computed here from the saved prices; null when any price is hidden or unset.
    const chosen = listed.filter((p) => products.includes(p.name));
    // Amounts of different billing periods can't be added up, so the total needs one common period.
    const sameBilling = productPeriods.every((b) => b === productPeriods[0]);
    const totalPrice =
      !sameBilling || chosen.some((p) => p.priceHidden || p.price <= 0)
        ? null
        : chosen.reduce((sum, p) => {
            const i = products.indexOf(p.name);
            return sum + periodTotal(p, productUsers[i], productPeriods[i]);
          }, 0);

    if (ip && (await db.contractRequest.count({ where: { ip, createdAt: { gte: since() } } })) >= RATE_LIMIT_MAX) {
      return { ok: false, error: "rateLimited" };
    }
    const record = await db.contractRequest.create({
      data: {
        ...rest,
        userCount: Math.max(...productUsers),
        kind,
        products,
        productUsers,
        productPeriods,
        billingPeriod: productPeriods[0],
        totalPrice,
        locale,
        ip,
        ...(checked.logo && { logo: { create: checked.logo } }),
      },
      include: { logo: { select: { id: true } } },
    });
    after(() => notifyNewContract(record));
    return { ok: true };
  } catch (err) {
    console.error("[inquiry] failed to save contract request", err);
    return { ok: false, error: "unavailable" };
  }
}

export async function createContact(input: unknown, locale: Locale, captchaToken: string): Promise<InquiryResult> {
  const ip = await clientIp();
  if (!(await verifyRecaptcha(captchaToken, ip))) return { ok: false, error: "captcha" };

  const parsed = contactSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  try {
    if (ip && (await db.contactMessage.count({ where: { ip, createdAt: { gte: since() } } })) >= RATE_LIMIT_MAX) {
      return { ok: false, error: "rateLimited" };
    }
    const record = await db.contactMessage.create({ data: { ...parsed.data, locale, ip } });
    after(() => notifyNewContact(record));
    return { ok: true };
  } catch (err) {
    console.error("[inquiry] failed to save contact message", err);
    return { ok: false, error: "unavailable" };
  }
}

export async function createSupport(
  input: unknown,
  files: File[],
  locale: Locale,
  captchaToken: string,
): Promise<InquiryResult> {
  const ip = await clientIp();
  if (!(await verifyRecaptcha(captchaToken, ip))) return { ok: false, error: "captcha" };

  const parsed = supportSchema.safeParse(input);
  const checked = checkFiles(files);
  if (!parsed.success || "error" in checked) {
    const errors = parsed.success ? {} : invalid(parsed.error).errors;
    return { ok: false, errors: { ...errors, ...("error" in checked && { files: [checked.error] }) } };
  }

  try {
    if (ip && (await db.supportRequest.count({ where: { ip, createdAt: { gte: since() } } })) >= RATE_LIMIT_MAX) {
      return { ok: false, error: "rateLimited" };
    }
    const attachments = await Promise.all(
      checked.files.map(async (f) => ({
        name: f.name.slice(0, 200),
        mime: f.type || "application/octet-stream",
        size: f.size,
        data: Buffer.from(await f.arrayBuffer()),
      })),
    );
    const record = await db.supportRequest.create({
      data: { ...parsed.data, locale, ip, attachments: { create: attachments } },
      include: { attachments: { select: { name: true } } },
    });
    after(() => notifySupportReceived(record));
    return { ok: true };
  } catch (err) {
    console.error("[inquiry] failed to save support request", err);
    return { ok: false, error: "unavailable" };
  }
}
