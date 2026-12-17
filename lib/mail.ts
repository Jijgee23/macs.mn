import "server-only";
import nodemailer from "nodemailer";
import type { ContactMessage, ContractRequest, QuoteRequest, SupportRequest, SupportStatus } from "@prisma/client";
import type { ContactTopic, QuoteProductId, SupportType, SupportUrgency } from "@/content/common";
import { loadAllContent } from "@/lib/content";
import { db } from "@/lib/db";
import { periodTotal, type BillingPeriod } from "@/lib/pricing";
import { isLocale, type Locale } from "@/lib/locale";
import { renderHtml, renderText, type MailModel } from "@/lib/mail-template";
import type { ContractTemplateSettings } from "@/lib/contract-template";

/**
 * Each new request sends two emails from SMTP_FROM (no_reply@infosystems.mn):
 *  - to the team: contact@infosystems.mn (always) plus the addresses managed in
 *    /admin/notify, with Reply-To set to the visitor so the team can answer directly;
 *  - to the visitor, when they left an address: their "we received it" confirmation
 *    (the text addresses them), with Reply-To contact@. They never see the team list.
 * Support requests confirm to every address the customer listed, and later status
 * updates go straight to those addresses.
 */

function transport() {
  const host = process.env.SMTP_HOST;
  if (!host) return null;
  return nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
  });
}

/** Product / topic labels as edited in /admin/content, in the given language. */
export async function inquiryLabels(locale: Locale = "mn") {
  const { content, contact } = await loadAllContent();
  const t = content[locale];
  return {
    company: t.company,
    contact,
    product: (id: string) => t.quote.form.products[id as QuoteProductId] ?? id,
    topic: (id: string) => t.contactPage.form.topics[id as ContactTopic] ?? id,
    supportType: (id: string) => t.supportPage.form.types[id as SupportType] ?? id,
    urgency: (id: string) => t.supportPage.form.urgencies[id as SupportUrgency] ?? id,
  };
}

export const mailCopy = {
  mn: {
    quoteKind: "Үнийн саналын хүсэлт",
    contractKind: "Гэрээний хүсэлт",
    renewalKind: "Гэрээ сунгах хүсэлт",
    regNo: "Регистрийн дугаар",
    orgName: "Байгууллагын нэр",
    approver: "Захирал",
    representative: "Гэрээ төлөөлөх ажилтан",
    businessArea: "Үйл ажиллагааны чиглэл",
    invoiceEmail: "Нэхэмжлэх авах и-мэйл",
    smsPhone: "Мессеж хүлээн авах утас",
    billingPeriod: "Төлбөрийн хугацаа",
    periods: { MONTH: "Сараар", QUARTER: "Улирлаар", YEAR: "Жилээр" } as Record<string, string>,
    totalPrice: "Төлөх дүн",
    quoteNeeded: "Үнийн санал авах",
    logoAttached: "Лого хавсаргасан (админаас харна)",
    address: "Хаяг",
    userCount: "Хэрэглэгчийн тоо",
    applicantType: "Төрөл",
    typeOrg: "Байгууллага",
    typePerson: "Хувь хүн",
    personName: "Овог, нэр",
    contactKind: "Санал хүсэлт",
    title: "Таны хүсэлтийг хүлээн авлаа",
    intro: (hours: string) =>
      `Сайн байна уу, MACS ERP-д хандсанд баярлалаа. Манай мэргэжилтэн ажлын цагаар (${hours}) тантай удахгүй холбогдоно.`,
    yours: "Таны илгээсэн мэдээлэл",
    name: "Нэр",
    company: "Байгууллага",
    email: "Имэйл",
    phone: "Утас",
    products: "Сонирхож буй систем",
    topic: "Сэдэв",
    message: "Мессеж",
    regards: "Хүндэтгэсэн,",
    noReply: "Энэ мэйл автоматаар илгээгдсэн. Асуух зүйл байвал дээрх утас эсвэл имэйлээр холбогдоно уу.",
    supportKind: "Хэрэглэгчийн хүсэлт",
    supportIntro: (hours: string) =>
      `Сайн байна уу, таны хүсэлтийг бүртгэж авлаа. Манай мэргэжилтэн ажлын цагаар (${hours}) шалгаж, явцын талаар энэ хаягуудаар мэдэгдэнэ.`,
    type: "Хүсэлтийн төрөл",
    urgency: "Яаралтай эсэх",
    emails: "Хариу авах имэйл",
    files: "Хавсралт",
    requestNo: "Хүсэлтийн дугаар",
    statusTitle: (status: string) => `Таны хүсэлтийн төлөв: ${status}`,
    statusIntro: (status: string) => `Таны илгээсэн хүсэлтийн төлөв «${status}» болж өөрчлөгдлөө.`,
    statusReply: "Тайлбар",
    yourRequest: "Таны хүсэлт",
    statuses: {
      NEW: "Шинэ",
      RECEIVED: "Хүлээн авсан",
      IN_PROGRESS: "Хийгдэж байна",
      RESOLVED: "Шийдвэрлэсэн",
      REJECTED: "Татгалзсан",
    } satisfies Record<SupportStatus, string>,
  },
  en: {
    quoteKind: "Price quote request",
    contractKind: "Contract request",
    renewalKind: "Contract renewal request",
    regNo: "Register number",
    orgName: "Organization name",
    approver: "Director",
    representative: "Contract representative",
    businessArea: "Line of business",
    invoiceEmail: "Email for invoices",
    smsPhone: "Phone for text messages",
    billingPeriod: "Billing period",
    periods: { MONTH: "Monthly", QUARTER: "Quarterly", YEAR: "Yearly" } as Record<string, string>,
    totalPrice: "Amount due",
    quoteNeeded: "Quote on request",
    logoAttached: "Logo attached (see the admin)",
    address: "Address",
    userCount: "Number of users",
    applicantType: "Type",
    typeOrg: "Organization",
    typePerson: "Individual",
    personName: "Full name",
    contactKind: "Message",
    title: "We've received your request",
    intro: (hours: string) =>
      `Hello, thank you for contacting MACS ERP. Our specialist will get back to you soon during business hours (${hours}).`,
    yours: "Your submission",
    name: "Name",
    company: "Organization",
    email: "Email",
    phone: "Phone",
    products: "Systems of interest",
    topic: "Topic",
    message: "Message",
    regards: "Best regards,",
    noReply: "This is an automated message. For questions, please use the phone or email above.",
    supportKind: "Customer request",
    supportIntro: (hours: string) =>
      `Hello, we've logged your request. Our specialist will review it during business hours (${hours}) and keep these addresses posted on its progress.`,
    type: "Request type",
    urgency: "Urgency",
    emails: "Updates to",
    files: "Attachments",
    requestNo: "Request no.",
    statusTitle: (status: string) => `Your request is now: ${status}`,
    statusIntro: (status: string) => `The status of your request has changed to “${status}”.`,
    statusReply: "Details",
    yourRequest: "Your request",
    statuses: {
      NEW: "New",
      RECEIVED: "Received",
      IN_PROGRESS: "In progress",
      RESOLVED: "Resolved",
      REJECTED: "Declined",
    } satisfies Record<SupportStatus, string>,
  },
} as const;

const localeOf = (l: string): Locale => (isLocale(l) ? l : "mn");
const siteUrl = () => (process.env.SITE_URL ?? "https://macs.mn").replace(/\/$/, "");

function baseModel(locale: Locale, kicker: string, label: Awaited<ReturnType<typeof inquiryLabels>>) {
  const c = mailCopy[locale];
  return {
    lang: locale,
    kicker,
    title: c.title,
    intro: c.intro(label.company.hours),
    sectionTitle: c.yours,
    regards: c.regards,
    company: label.company.name,
    contactLine: [label.contact.phones[0]?.number, label.contact.email].filter((v): v is string => !!v),
    siteUrl: siteUrl(),
    footnote: c.noReply,
  };
}

/**
 * Always gets new-request emails and cannot be removed in /admin/notify; also the
 * Reply-To of every email sent to customers.
 */
export const PRIMARY_NOTIFY_EMAIL = "contact@infosystems.mn";

/**
 * contact@ is the real team mailbox: only the production site uses it, as a recipient and as the
 * Reply-To of customer emails. Local and preview runs leave it out (see DEV_MAIL_TO in deliver).
 */
const primaryEmails = () => (process.env.NODE_ENV === "production" ? [PRIMARY_NOTIFY_EMAIL] : []);

/** contact@ plus the addresses managed in /admin/notify, without duplicates. */
async function teamRecipients() {
  try {
    const extra = await db.notifyRecipient.findMany({ select: { email: true }, orderBy: { createdAt: "asc" } });
    return [...new Set([...primaryEmails(), ...extra.map((r) => r.email)])];
  } catch (err) {
    // Still reach contact@ if the database is unavailable.
    console.error("[notify] could not load recipients from /admin/notify", err);
    return primaryEmails();
  }
}

type Envelope = { to: string[]; replyTo?: string[] };

/** Never throws — the request is already saved and listed in /admin. */
async function deliver(id: string, subject: string, model: MailModel, { to, replyTo }: Envelope) {
  // Local and preview runs mail only DEV_MAIL_TO (set in .env), never customers or the team.
  const dev = process.env.NODE_ENV === "production" ? null : (process.env.DEV_MAIL_TO ?? "").split(/[\s,;]+/).filter(Boolean);
  if (dev) {
    to = dev;
    replyTo = undefined;
    subject = `[DEV] ${subject}`;
  }
  if (!to.length) {
    console.warn(`[notify] no recipients; skipped email for ${id}`);
    return;
  }
  const mailer = transport();
  if (!mailer) {
    console.warn(`[notify] SMTP not configured; skipped email for ${id}`);
    return;
  }
  try {
    await mailer.sendMail({
      from: process.env.SMTP_FROM ?? process.env.SMTP_USER,
      to,
      replyTo: replyTo?.length ? replyTo : undefined,
      subject,
      text: renderText(model),
      html: renderHtml(model),
    });
  } catch (err) {
    console.error(`[notify] failed to email ${id}`, err);
  }
}

/**
 * The team's copy of a new request: same fields, but the text speaks to the team (always
 * in Mongolian) instead of thanking the visitor, and links to the request in /admin.
 */
function teamModel(model: MailModel, visitors: string[], adminPath: string): MailModel {
  const from = model.lang === "en" ? " Сайтын англи хувилбараас илгээсэн." : "";
  return {
    ...model,
    lang: "mn",
    title: "Сайтаас шинэ хүсэлт ирлээ",
    intro:
      (visitors.length
        ? "Доорх мэдээллийг шалгаад илгээгчтэй холбогдоно уу. Энэ имэйл дээр «Reply» дарвал хариу шууд илгээгч рүү очно."
        : "Доорх мэдээллийг шалгаад илгээгчтэй холбогдоно уу. Илгээгч имэйл үлдээгээгүй тул утсаар холбогдоно уу.") + from,
    sectionTitle: "Илгээсэн мэдээлэл",
    footnote: `Хүсэлтийн төлөвийг админ хэсэгт шинэчилнэ үү: ${model.siteUrl}${adminPath}`,
  };
}

/**
 * New request: one email to the team (Reply-To the visitor) and a separate confirmation
 * to the visitor (Reply-To contact@), so the visitor never sees the team's addresses.
 */
async function notifyNew(id: string, subject: string, model: MailModel, visitors: string[], adminPath: string) {
  const team = await teamRecipients();
  await Promise.all([
    deliver(id, subject, teamModel(model, visitors, adminPath), { to: team, replyTo: visitors }),
    visitors.length > 0 && deliver(`${id} (confirmation)`, subject, model, { to: visitors, replyTo: primaryEmails() }),
  ]);
}

/** Email to a customer only (status updates); replies go to contact@. */
async function notifyCustomer(id: string, subject: string, model: MailModel, to: string[]) {
  if (!to.length) return;
  await deliver(id, subject, model, { to, replyTo: primaryEmails() });
}

export async function notifyNewQuote(quote: QuoteRequest) {
  const locale = localeOf(quote.locale);
  const c = mailCopy[locale];
  const label = await inquiryLabels(locale);
  const model: MailModel = {
    ...baseModel(locale, c.quoteKind, label),
    fields: [
      { label: c.name, value: quote.name },
      { label: c.company, value: quote.company },
      { label: c.email, value: quote.email },
      { label: c.phone, value: quote.phone },
      { label: c.products, value: quote.products.map(label.product).join(", ") },
    ],
    message: { label: c.message, value: quote.message },
  };
  const who = quote.company ?? quote.name ?? quote.email ?? quote.phone;
  await notifyNew(`quote ${quote.id}`, `${c.quoteKind}${who ? ` — ${who}` : ""} · MACS ERP`, model, quote.email ? [quote.email] : [], "/admin/requests");
}

export async function notifyNewContract(contract: ContractRequest & { logo?: { id: string } | null }) {
  const locale = localeOf(contract.locale);
  const c = mailCopy[locale];
  const label = await inquiryLabels(locale);
  const renewal = contract.kind === "RENEWAL";
  const kindLabel = renewal ? c.renewalKind : c.contractKind;
  const person = (last: string, first: string, position: string, phone: string, mail?: string | null) =>
    [`${last} ${first}`, position, phone, mail].filter(Boolean).join(", ");
  const isPerson = contract.applicantType === "PERSON";
  const hasLogo = contract.logo !== undefined ? !!contract.logo : (await db.contractLogo.count({ where: { requestId: contract.id } })) > 0;
  // One price line per chosen system: its amount for the chosen period, or a quote note when it has no visible price.
  const listed = (await loadAllContent()).content[locale].products.items;
  const perSystem = contract.products.map((name, i) => {
    const users = contract.productUsers[i] ?? contract.userCount;
    const period = contract.productPeriods[i] ?? contract.billingPeriod;
    const item = listed.find((p) => p.name === name);
    const amount = item && !item.priceHidden && item.price > 0 ? periodTotal(item, users, period as BillingPeriod) : null;
    return { label: `${name} · ${users} · ${c.periods[period] ?? period}`, value: amount == null ? c.quoteNeeded : `${amount.toLocaleString("en-US").replace(/,/g, " ")}₮` };
  });
  const model: MailModel = {
    ...baseModel(locale, kindLabel, label),
    fields: [
      { label: c.applicantType, value: isPerson ? c.typePerson : c.typeOrg },
      { label: isPerson ? c.personName : c.orgName, value: contract.orgName },
      { label: c.regNo, value: contract.regNo },
      ...(isPerson
        ? []
        : [
            { label: c.businessArea, value: contract.businessArea },
            { label: c.approver, value: person(contract.approverLastName, contract.approverFirstName, "", contract.approverPhone, contract.approverEmail) },
            { label: c.representative, value: person(contract.repLastName, contract.repFirstName, contract.repPosition, contract.repPhone, contract.repEmail) },
            { label: c.invoiceEmail, value: contract.invoiceEmail },
            { label: c.smsPhone, value: contract.smsPhone },
          ]),
      { label: c.address, value: contract.address },
      { label: c.phone, value: contract.phone },
      { label: c.email, value: contract.email },
      { label: c.products, value: contract.products.join(", ") },
      ...perSystem,
      ...(contract.totalPrice != null
        ? [{ label: c.totalPrice, value: `${contract.totalPrice.toLocaleString("en-US").replace(/,/g, " ")}₮` }]
        : []),
      ...(hasLogo ? [{ label: "Logo", value: c.logoAttached }] : []),
    ],
    message: { label: c.message, value: contract.message },
  };
  await notifyNew(`contract ${contract.id}`, `${kindLabel} — ${contract.orgName} · MACS ERP`, model, [contract.email], renewal ? "/admin/renewals" : "/admin/contracts");
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

/** Sends the print-ready renewal form to the applicant after the admin confirms the preview. */
export async function sendRenewalContractForm(contract: ContractRequest, settings: ContractTemplateSettings) {
  const mailer = transport();
  if (!mailer) throw new Error("Имэйл серверийн тохиргоо байхгүй байна");
  const dev = process.env.NODE_ENV === "production" ? null : (process.env.DEV_MAIL_TO ?? "").split(/[\s,;]+/).filter(Boolean);
  const to = dev?.length ? dev : process.env.NODE_ENV === "production" ? [contract.email] : [];
  if (!to.length) throw new Error("Хөгжүүлэлтийн имэйл хаяг тохируулаагүй байна");
  const origin = (process.env.SITE_URL ?? "https://macs.mn").replace(/\/$/, "");
  const image = (url: string) => (url ? `${origin}${url}` : "");
  const e = escapeHtml;
  const logo = settings.logoUrl ? `<img src="${e(image(settings.logoUrl))}" alt="" style="max-width:150px;max-height:64px;object-fit:contain">` : "";
  const stamp = settings.stampUrl ? `<img src="${e(image(settings.stampUrl))}" alt="Тамга" style="width:110px;height:110px;object-fit:contain">` : "";
  const signature = settings.signatureUrl ? `<img src="${e(image(settings.signatureUrl))}" alt="Гарын үсэг" style="width:150px;height:70px;object-fit:contain">` : "";
  const period = ({ MONTH: "Сараар", QUARTER: "Улирлаар", YEAR: "Жилээр" } as Record<string, string>)[contract.billingPeriod] ?? contract.billingPeriod;
  const rows: [string, string][] = [
    ["Хүсэлт гаргагчийн төрөл", contract.applicantType === "PERSON" ? "Хувь хүн" : "Байгууллага"],
    [contract.applicantType === "PERSON" ? "Овог, нэр" : "Байгууллагын нэр", contract.orgName],
    ["Регистрийн дугаар", contract.regNo],
    ["Үйл ажиллагааны чиглэл", contract.businessArea || "—"],
    ["Сунгах гэрээний дугаар", "____________________________"],
    ["Хаяг", contract.address],
    ["Холбоо барих утас", contract.phone],
    ["И-мэйл", contract.email],
    ["Захирал / эрх бүхий төлөөлөгч", `${contract.approverLastName} ${contract.approverFirstName}`.trim()],
    ["Захирлын албан тушаал", contract.approverPosition || "—"],
    ["Захирлын утас, и-мэйл", [contract.approverPhone, contract.approverEmail].filter(Boolean).join(" · ") || "—"],
    ["Гэрээ хариуцах ажилтан", `${contract.repLastName} ${contract.repFirstName}`.trim()],
    ["Ажилтны албан тушаал", contract.repPosition || "—"],
    ["Ажилтны утас, и-мэйл", [contract.repPhone, contract.repEmail].filter(Boolean).join(" · ") || "—"],
    ["Нэхэмжлэх хүлээн авах и-мэйл", contract.invoiceEmail || "—"],
    ["Мессеж хүлээн авах утас", contract.smsPhone || "—"],
    ["Үйлчилгээ", contract.products.join(", ")],
    ["Сунгах хугацаа", "Эхлэх огноо: ____________ · Дуусах огноо: ____________"],
    ["Хэрэглэгчийн тоо", contract.products.map((n, i) => `${n}: ${contract.productUsers[i] ?? contract.userCount}`).join(", ")],
    ["Төлбөрийн хугацаа", contract.products.map((n, i) => `${n}: ${({ MONTH: "Сараар", QUARTER: "Улирлаар", YEAR: "Жилээр" } as Record<string, string>)[contract.productPeriods[i] ?? contract.billingPeriod] ?? ""}`).join(", ")],
    ["Нэг хугацаанд төлөх дүн", contract.totalPrice == null ? "Үнийн санал шаардлагатай" : `${contract.totalPrice.toLocaleString("mn-MN")} ₮`],
  ];
  const requestNote = contract.message ? `<p style="margin-top:12px;font-size:11px;line-height:1.5"><strong>Нэмэлт тайлбар:</strong> ${e(contract.message).replace(/\n/g, "<br>")}</p>` : "";
  const table = (items: [string, string][]) => `<table style="width:100%;border-collapse:collapse;font-size:10px">${items.map(([label, value]) => `<tr><td style="width:38%;padding:6px 8px;border:1px solid #d4d4d8;background:#fafafa;font-weight:bold">${e(label)}</td><td style="padding:6px 8px;border:1px solid #d4d4d8">${e(value)}</td></tr>`).join("")}</table>`;
  const html = `<!doctype html><html><body style="margin:0;background:#f4f4f5;font-family:Arial,sans-serif;color:#18181b"><div style="padding:24px 12px"><div style="box-sizing:border-box;width:100%;max-width:794px;min-height:1123px;margin:0 auto;background:#fff;padding:46px 56px;border:1px solid #e4e4e7"><header style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #b91c1c;padding-bottom:16px">${logo}<div style="text-align:right;font-size:11px;line-height:1.6;color:#52525b"><strong>${e(settings.companyName)}</strong><br>${e(settings.registrationNo)}<br>${e(settings.address)}<br>${e(settings.phone)} · ${e(settings.email)}</div></header><h1 style="margin:24px 0 4px;text-align:center;font-size:20px">ГЭРЭЭ СУНГАХ МАЯГТ</h1><p style="text-align:center;color:#71717a;font-size:10px">Хүсэлтийн мэдээллийг баталгаажуулах зориулалттай · Огноо: ${new Intl.DateTimeFormat("mn-MN", { dateStyle: "long", timeZone: "Asia/Ulaanbaatar" }).format(new Date())}</p><p style="margin:18px 0 12px;font-size:11px;line-height:1.5">Сайн байна уу, ${e(contract.orgName)}. Гэрээ сунгах хүсэлтийн мэдээллээ шалгана уу. Засвар шаардлагатай бол манай байгууллагатай холбогдоно уу.</p><h2 style="margin:14px 0 6px;font-size:11px">1. ХАРИЛЦАГЧИЙН МЭДЭЭЛЭЛ</h2>${table(rows.slice(0, 8))}<h2 style="margin:12px 0 6px;font-size:11px">2. ҮЙЛЧИЛГЭЭ, ТӨЛБӨРИЙН НӨХЦӨЛ</h2>${table(rows.slice(16))}<h2 style="margin:12px 0 6px;font-size:11px">3. ЭРХ БҮХИЙ ТӨЛӨӨЛӨГЧ, ХОЛБОО БАРИХ МЭДЭЭЛЭЛ</h2>${table(rows.slice(8, 16))}${requestNote}<p style="margin-top:12px;font-size:9px;line-height:1.4;color:#52525b">Энэхүү маягт нь сунгах хүсэлтийн мэдээллийг нягтлахад зориулагдсан. Гэрээний хүчинтэй хугацаа болон бусад нөхцөлийг талуудын баталгаажуулсан гэрээнд тусгана.</p><div style="display:flex;justify-content:space-between;align-items:flex-start;gap:32px;margin-top:24px;border-top:1px solid #d4d4d8;padding-top:12px;font-size:10px"><div style="width:50%"><strong>ҮЙЛЧИЛГЭЭ ҮЗҮҮЛЭГЧ</strong><p>${e(settings.companyName)}</p><p><strong>Захирал: ${e(settings.directorName || "________________")}</strong></p>${signature}<p>Гарын үсэг</p>${stamp}</div><div style="width:50%"><strong>ЗАХИАЛАГЧ</strong><p>${e(contract.orgName)}</p><p><strong>Төлөөлөгч: ${e(`${contract.approverLastName} ${contract.approverFirstName}`.trim() || "________________")}</strong></p><div style="height:60px;border-bottom:1px dashed #a1a1aa"></div><p>Гарын үсэг, тамга</p></div></div><p style="margin-top:18px;border-top:1px solid #e4e4e7;padding-top:10px;text-align:center;color:#71717a;font-size:9px">${e(settings.companyName)} · ${e(settings.address)}</p></div></div></body></html>`;
  await mailer.sendMail({
    from: process.env.SMTP_FROM ?? process.env.SMTP_USER,
    to,
    subject: `${dev ? "[DEV] " : ""}Гэрээ сунгах хүсэлтийн маягт — ${contract.orgName}`,
    text: `Сайн байна уу, ${contract.orgName}. Гэрээ сунгах хүсэлтийн мэдээллийг бүрэн агуулсан маягтыг хүргүүлж байна. Үйлчилгээ: ${contract.products.join(", ")}. Төлбөрийн хугацаа: ${period}. Нэг хугацаанд төлөх дүн: ${contract.totalPrice == null ? "Үнийн санал шаардлагатай" : `${contract.totalPrice.toLocaleString("mn-MN")} ₮`}.`,
    html,
  });
}

export async function notifyNewContact(message: ContactMessage) {
  const locale = localeOf(message.locale);
  const c = mailCopy[locale];
  const label = await inquiryLabels(locale);
  const model: MailModel = {
    ...baseModel(locale, label.topic(message.topic), label),
    fields: [
      { label: c.name, value: message.name },
      { label: c.email, value: message.email },
      { label: c.phone, value: message.phone },
      { label: c.topic, value: label.topic(message.topic) },
    ],
    message: { label: c.message, value: message.message },
  };
  const who = message.name ?? message.email ?? message.phone;
  await notifyNew(`contact ${message.id}`, `${label.topic(message.topic)}${who ? ` — ${who}` : ""} · MACS ERP`, model, message.email ? [message.email] : [], "/admin/messages");
}

const shortId = (id: string) => id.slice(-8).toUpperCase();

function supportFields(req: SupportRequest, c: (typeof mailCopy)[Locale], label: Awaited<ReturnType<typeof inquiryLabels>>) {
  return [
    { label: c.requestNo, value: shortId(req.id) },
    { label: c.company, value: req.company },
    { label: c.name, value: req.name },
    { label: c.phone, value: req.phone },
    { label: c.emails, value: req.emails.join(", ") },
    { label: c.type, value: label.supportType(req.type) },
    { label: c.urgency, value: label.urgency(req.urgency) },
  ];
}

export async function notifySupportReceived(req: SupportRequest & { attachments: { name: string }[] }) {
  const locale = localeOf(req.locale);
  const c = mailCopy[locale];
  const label = await inquiryLabels(locale);
  const model: MailModel = {
    ...baseModel(locale, `${c.supportKind} · ${label.supportType(req.type)}`, label),
    intro: c.supportIntro(label.company.hours),
    fields: [...supportFields(req, c, label), { label: c.files, value: req.attachments.map((a) => a.name).join(", ") }],
    message: { label: c.message, value: req.message },
  };
  const subject = `${label.supportType(req.type)} [${label.urgency(req.urgency)}] — ${req.company} · #${shortId(req.id)}`;
  await notifyNew(`support ${req.id}`, subject, model, req.emails, "/admin/support");
}

/** Sent to the customer's addresses when an admin changes the status. */
export async function notifySupportStatus(req: SupportRequest) {
  const locale = localeOf(req.locale);
  const c = mailCopy[locale];
  const label = await inquiryLabels(locale);
  const status = c.statuses[req.status];
  const model: MailModel = {
    ...baseModel(locale, `${c.supportKind} #${shortId(req.id)}`, label),
    title: c.statusTitle(status),
    intro: c.statusIntro(status),
    sectionTitle: c.yourRequest,
    fields: supportFields(req, c, label),
    // The admin's explanation when there is one, otherwise the original request.
    message: req.reply ? { label: c.statusReply, value: req.reply } : { label: c.message, value: req.message },
  };
  await notifyCustomer(`support status ${req.id}`, `${c.statusTitle(status)} · #${shortId(req.id)} · MACS ERP`, model, req.emails);
}

/**
 * An admin's own reply to a request, emailed to the person who sent it (Reply-To contact@).
 * Unlike the automatic notifications this throws, so the admin sees when it could not be sent.
 */
export async function sendAdminReply({ to, locale: rawLocale, subject, body }: { to: string; locale: string; subject: string; body: string }) {
  const mailer = transport();
  if (!mailer) throw new Error("Имэйл серверийн тохиргоо байхгүй байна");
  const dev = process.env.NODE_ENV === "production" ? null : (process.env.DEV_MAIL_TO ?? "").split(/[\s,;]+/).filter(Boolean);
  const recipients = dev?.length ? dev : process.env.NODE_ENV === "production" ? [to] : [];
  if (!recipients.length) throw new Error("Хөгжүүлэлтийн имэйл хаяг тохируулаагүй байна");
  const locale = localeOf(rawLocale);
  const label = await inquiryLabels(locale);
  const model: MailModel = {
    ...baseModel(locale, "MACS ERP", label),
    title: subject,
    intro: body,
    sectionTitle: "",
    fields: [],
    footnote: "",
  };
  await mailer.sendMail({
    from: process.env.SMTP_FROM ?? process.env.SMTP_USER,
    to: recipients,
    replyTo: primaryEmails(),
    subject: `${dev ? "[DEV] " : ""}${subject}`,
    text: renderText(model),
    html: renderHtml(model),
  });
}
