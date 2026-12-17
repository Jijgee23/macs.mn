import { Clock, Mail, Phone } from "lucide-react";
import { ContractForm } from "./ContractForm";
import { contractCopy, renewalCopy } from "./copy";
import { telHref } from "@/content/common";
import { recaptchaSiteKey } from "@/lib/recaptcha";
import { getContent } from "@/lib/content";

export type RequestKind = "NEW" | "RENEWAL";

export const copyFor = (kind: RequestKind, locale: "mn" | "en") => (kind === "RENEWAL" ? renewalCopy : contractCopy)[locale];

export async function ContractPageView({ kind }: { kind: RequestKind }) {
  const { locale, t, contact } = await getContent();
  const c = copyFor(kind, locale);
  const mainPhone = contact.phones[0].number;

  return (
    <div className="relative">
      <div aria-hidden className="bg-dots absolute inset-x-0 top-0 h-80 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
      <div className="container-wide relative grid gap-8 py-10 sm:py-12 lg:grid-cols-[1fr_2.4fr]">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <p className="text-sm font-semibold text-brand">{c.eyebrow}</p>
          <h1 className="mt-2 text-4xl font-bold tracking-[-0.03em] text-balance sm:text-5xl">{c.title}</h1>
          <p className="mt-5 text-lg text-muted text-pretty">{c.intro}</p>

          <ol className="mt-8 space-y-3">
            {c.steps.map((s, i) => (
              <li key={s} className="flex items-center gap-3 text-sm">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-xs font-bold text-brand shadow-card">
                  {i + 1}
                </span>
                {s}
              </li>
            ))}
          </ol>

          <div className="mt-10 space-y-3 border-t border-line pt-8 text-sm">
            <p className="font-semibold">{c.directTitle}</p>
            <p className="flex items-center gap-2.5">
              <Phone className="size-4 text-muted" aria-hidden />
              <a href={telHref(mainPhone)} className="hover:text-brand">
                {mainPhone}
              </a>
            </p>
            <p className="flex items-center gap-2.5">
              <Mail className="size-4 text-muted" aria-hidden />
              <a href={`mailto:${contact.email}`} className="hover:text-brand">
                {contact.email}
              </a>
            </p>
            <p className="flex items-center gap-2.5 text-muted">
              <Clock className="size-4" aria-hidden />
              {t.company.hours}
            </p>
          </div>
        </div>
        <ContractForm
          kind={kind}
          locale={locale}
          t={c}
          errors={t.formErrors}
          recaptchaSiteKey={recaptchaSiteKey()}
          products={t.products.items
            .filter((p) => !p.hidden)
            // A hidden price never reaches the browser: the form then shows no amounts for the product.
            .map((p) => ({
              name: p.name,
              logo: p.logo,
              purpose: p.purpose,
              price: p.priceHidden ? 0 : p.price,
              quarterDiscount: p.quarterDiscount,
              yearDiscount: p.yearDiscount,
            }))}
        />
      </div>
    </div>
  );
}
