import { z } from "zod";
import {
  contactTopics,
  formErrorCodes,
  moduleKeys,
  phoneKinds,
  quoteProductIds,
  supportTypes,
  supportUrgencies,
} from "./common";

/**
 * Shape of all editable site content. Each top-level key is one row per locale in
 * the ContentSection table; content/mn.ts and content/en.ts are the seed and the
 * fallback when the database is empty or unreachable. Used to validate both DB reads
 * and admin saves.
 */

const text = z.string().trim().min(1, "Хоосон байж болохгүй");
const item = z.object({ title: text, body: text });
/**
 * Optional link. Always stored as https://: "macs.mn/x" gets the scheme added and
 * "http://…" is upgraded; anything else (mailto:, javascript:, a bare word) is refused.
 */
const toHttps = (v: string) => {
  if (v === "") return v;
  if (/^https:\/\//i.test(v)) return `https://${v.slice(8)}`;
  if (/^http:\/\//i.test(v)) return `https://${v.slice(7)}`;
  return /^[\w-]+(\.[\w-]+)+([/?#:]|$)/.test(v) ? `https://${v}` : v;
};
const optionalLink = z
  .string()
  .trim()
  .transform(toHttps)
  .pipe(
    z
      .string()
      .max(300, "Холбоос хэт урт")
      .refine(
        (v) => v === "" || /^https:\/\/[^\s/]+\S*$/.test(v),
        "Холбоос вэб хаяг байх ёстой (жишээ: macs.mn эсвэл https://macs.mn)",
      ),
  )
  .default("");
/** Optional picture uploaded through the admin (stored as /media/<id>). */
const optionalLogo = z
  .string()
  .trim()
  .refine((v) => v === "" || /^\/media\/[a-z0-9]{20,32}$/.test(v), "Лого зөвхөн админаар оруулсан зураг байна")
  .default("");
const fixedKeys = <K extends readonly [string, ...string[]], V extends z.ZodType>(keys: K, value: V) =>
  z.record(z.enum(keys), value);

export const sectionSchemas = {
  meta: z.object({
    title: text,
    description: text,
    ogLocale: text,
    quoteTitle: text,
    quoteDescription: text,
    contactTitle: text,
    contactDescription: text,
  }),
  nav: z.object({
    home: text,
    products: text,
    modules: text,
    why: text,
    implementation: text,
    contact: text,
    news: text,
    docs: text,
    quote: text,
    contract: text,
    renewal: text,
    menu: text,
    mainNav: text,
    mobileNav: text,
    theme: text,
    language: text,
  }),
  company: z.object({
    name: text,
    address: text,
    hours: text,
    phoneKinds: fixedKeys(phoneKinds, text),
  }),
  hero: z.object({
    badge: text,
    titleStart: text,
    titleAccent: text,
    lead: text,
    primary: text,
    secondary: text,
  }),
  stats: z.array(z.object({ value: text, label: text })).min(1),
  mockup: z.object({
    sidebar: z.array(text).min(1),
    kpis: z.array(z.object({ label: text, value: text })).min(1),
    chartTitle: text,
    rows: z.array(z.object({ name: text, amount: text })).min(1),
  }),
  products: z.object({
    eyebrow: text,
    title: text,
    intro: text,
    items: z
      .array(
        z.object({
          name: text,
          purpose: text,
          highlight: text,
          href: optionalLink,
          /** Mobile apps: App Store (iOS) and Google Play (Android) links. */
          appStore: optionalLink,
          playStore: optionalLink,
          hidden: z.boolean().default(false),
          comingSoon: z.boolean().default(false),
          logo: optionalLogo,
          /** Longer description (HTML from the rich editor, so tags count) shown on the product's own page; empty = the card has no detail page. */
          /** Uploaded brochure (PDF, PowerPoint ...); opened from the card when there is no detail page. */
          brochure: z
            .string()
            .trim()
            .refine((v) => v === "" || /^\/media\/[a-z0-9]{20,32}$/.test(v), "Файл зөвхөн админаар оруулсан байна")
            .default(""),
          details: z.string().trim().max(100000, "Тайлбар хэт урт").default(""),
          /** Monthly price per user in ₮ (0 = not set), used by the contract request form. */
          price: z.number().int("Үнэ бүхэл тоо байна").min(0, "Үнэ сөрөг байж болохгүй").max(1_000_000_000).default(0),
          /** Hide the price from the site; the request form then shows no amounts for this product. */
          priceHidden: z.boolean().default(false),
          /** Discount in % when paid per quarter / per year instead of monthly. */
          quarterDiscount: z.number().min(0, "Хямдрал 0–100% байна").max(100, "Хямдрал 0–100% байна").default(0),
          yearDiscount: z.number().min(0, "Хямдрал 0–100% байна").max(100, "Хямдрал 0–100% байна").default(0),
        }),
      )
      .min(1),
    moreLabel: text,
    comingSoonLabel: text,
  }),
  modules: z.object({
    eyebrow: text,
    title: text,
    intro: text,
    docsLink: text,
    featuresLabel: text,
    items: fixedKeys(moduleKeys, z.object({ title: text, summary: text, features: z.array(text).min(1) })),
  }),
  integrations: z.object({
    eyebrow: text,
    title: text,
    intro: text,
    items: z.array(z.object({ name: text, body: text })).min(1),
  }),
  why: z.object({ eyebrow: text, title: text, items: z.array(item).min(1) }),
  implementation: z.object({ eyebrow: text, title: text, intro: text, steps: z.array(item).min(1) }),
  trust: z.object({
    partnersTitle: text,
    partnersIntro: text,
    partners: z.array(text),
    membershipsTitle: text,
    memberships: z.array(text),
  }),
  cta: z.object({ title: text, body: text, button: text, secondary: text }),
  faq: z.object({
    eyebrow: text,
    title: text,
    intro: text,
    items: z.array(z.object({ question: text, answer: text })).min(1),
  }),
  news: z.object({
    eyebrow: text,
    title: text,
    intro: text,
    all: text,
    newsLabel: text,
    tipLabel: text,
    empty: text,
    readMore: text,
    latestTitle: text,
    latestAll: text,
    share: text,
    copyLink: text,
    copied: text,
    back: text,
    readTime: text,
    relatedTitle: text,
    onlyInMongolian: text,
  }),
  footer: z.object({
    /** "{year}" is replaced with the founding year. */
    tagline: text,
    contactTitle: text,
    linksTitle: text,
    docs: text,
    licence: text,
  }),
  formErrors: fixedKeys(formErrorCodes, text),
  quote: z.object({
    eyebrow: text,
    title: text,
    intro: text,
    steps: z.array(text).min(1),
    directTitle: text,
    success: z.object({ title: text, body: text }),
    form: z.object({
      email: text,
      phone: text,
      phonePlaceholder: text,
      contactHint: text,
      name: text,
      company: text,
      productsLegend: text,
      products: z.preprocess(
        (v) => (v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== "other")) : v),
        fixedKeys(quoteProductIds, text),
      ),
      message: text,
      messagePlaceholder: text,
      submit: text,
      submitting: text,
      privacy: text,
    }),
  }),
  contactPage: z.object({
    eyebrow: text,
    title: text,
    intro: text,
    quoteHint: text,
    quoteLink: text,
    supportHint: text,
    supportLink: text,
    addressTitle: text,
    phonesTitle: text,
    emailTitle: text,
    hoursTitle: text,
    success: z.object({ title: text, body: text }),
    form: z.object({
      name: text,
      email: text,
      phone: text,
      contactHint: text,
      topic: text,
      topics: fixedKeys(contactTopics, text),
      message: text,
      messagePlaceholder: text,
      submit: text,
      submitting: text,
      privacy: text,
    }),
  }),
  supportPage: z.object({
    eyebrow: text,
    title: text,
    intro: text,
    points: z.array(text),
    success: z.object({ title: text, body: text }),
    form: z.object({
      company: text,
      name: text,
      phone: text,
      emails: text,
      emailsHint: text,
      type: text,
      types: fixedKeys(supportTypes, text),
      urgency: text,
      urgencies: fixedKeys(supportUrgencies, text),
      message: text,
      messagePlaceholder: text,
      files: text,
      filesHint: text,
      submit: text,
      submitting: text,
      privacy: text,
    }),
  }),
};

export type SectionKey = keyof typeof sectionSchemas;
export const sectionKeys = Object.keys(sectionSchemas) as SectionKey[];

export const siteContentSchema = z.object(sectionSchemas);
export type SiteContent = z.infer<typeof siteContentSchema>;

/** Language-independent contact details (ContentSection key "contact", locale "all"). */
export const contactInfoSchema = z.object({
  email: z.string().trim().pipe(z.email("Имэйл буруу байна")),
  web: z.string().trim().pipe(z.url("Хаяг буруу байна")),
  founded: z.coerce.number().int().min(1900).max(2100),
  phones: z.array(z.object({ number: text, kind: z.enum(phoneKinds) })).min(1),
});

export type ContactInfo = z.infer<typeof contactInfoSchema>;
