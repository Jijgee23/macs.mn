"use client";

import { useActionState, useState } from "react";
import { submitQuote, type QuoteFormState } from "./actions";
import type { FormErrorCode } from "@/content/common";
import { FieldError, FormSuccess, Honeypot, inputClass } from "@/components/FormParts";
import { Recaptcha } from "@/components/Recaptcha";
import type { SiteContent } from "@/content/schema";
import type { Locale } from "@/lib/locale";
import { SystemOption } from "../gereenii-huselt/SystemOption";
import type { ContractCopy } from "../gereenii-huselt/copy";
import { billingPeriods, discountOf, formatMnt, type BillingPeriod, type Priced } from "@/lib/pricing";

const initialState: QuoteFormState = { ok: false };

type Props = {
  locale: Locale;
  t: SiteContent["quote"]["form"];
  success: SiteContent["quote"]["success"];
  errors: Record<FormErrorCode, string>;
  recaptchaSiteKey: string | null;
  /** Products listed on the site (managed in the admin); price is 0 when hidden or not set. */
  products: (Priced & { name: string; logo?: string; purpose: string })[];
  /** Labels shared with the contract form (users, billing period, discounts). */
  c: ContractCopy;
};

export function QuoteForm({ locale, t, success, errors, recaptchaSiteKey, products, c }: Props) {
  const [state, formAction, pending] = useActionState(submitQuote, initialState);
  const [chosen, setChosen] = useState<string[]>(state.values?.products ?? []);
  const [usersBy, setUsersBy] = useState<Record<string, string>>(state.values?.productUsers ?? {});
  const [periodBy, setPeriodBy] = useState<Record<string, BillingPeriod>>(() =>
    Object.fromEntries(Object.entries(state.values?.productPeriods ?? {}).map(([n, v]) => [n, billingPeriods.find((p) => p === v) ?? "MONTH"])),
  );

  if (state.ok) {
    return <FormSuccess {...success} />;
  }

  const e = state.errors ?? {};
  const v = state.values;

  return (
    <form
      action={formAction}
      className="rounded-3xl border border-line bg-surface p-6 shadow-pop sm:p-8"
      noValidate
    >
      <input type="hidden" name="lang" value={locale} />
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          {t.email} <span className="text-brand">*</span>
          <input
            name="email"
            defaultValue={v?.email}
            type="email"
            required
            autoComplete="email"
            className={inputClass}
            aria-invalid={!!e.email}
            aria-describedby={e.email ? "email-error" : undefined}
          />
          <FieldError id="email-error" codes={e.email} messages={errors} />
        </label>
        <label className="block text-sm font-medium">
          {t.phone}
          <input
            name="phone"
            defaultValue={v?.phone}
            type="tel"
            autoComplete="tel"
            placeholder={t.phonePlaceholder}
            className={inputClass}
            aria-invalid={!!e.phone}
            aria-describedby={e.phone ? "phone-error" : undefined}
          />
          <FieldError id="phone-error" codes={e.phone} messages={errors} />
        </label>
        <label className="block text-sm font-medium">
          {t.name}
          <input
            name="name"
            defaultValue={v?.name}
            autoComplete="name"
            className={inputClass}
            aria-invalid={!!e.name}
          />
          <FieldError id="name-error" codes={e.name} messages={errors} />
        </label>
        <label className="block text-sm font-medium">
          {t.company}
          <input
            name="company"
            defaultValue={v?.company}
            autoComplete="organization"
            className={inputClass}
            aria-invalid={!!e.company}
          />
          <FieldError id="company-error" codes={e.company} messages={errors} />
        </label>
      </div>
      <p className="mt-3 text-xs text-muted">{t.contactHint}</p>

      <fieldset className="mt-6">
        <legend className="text-sm font-medium">{t.productsLegend}</legend>
        <div className="mt-2 grid gap-1.5">
          {products.map((p) => (
            <SystemOption
              key={p.name}
              name={p.name}
              logo={p.logo}
              note={p.price > 0 ? `${formatMnt(p.price)} / ${c.perUserMonth}` : p.purpose || c.quoteTag}
              selected={chosen.includes(p.name)}
              users={usersBy[p.name] ?? ""}
              usersLabel={c.userCount}
              onSelect={(on) => {
                setChosen((l) => (on ? [...l, p.name] : l.filter((n) => n !== p.name)));
                if (on) setUsersBy((u) => ({ ...u, [p.name]: u[p.name] || "1" }));
              }}
              period={periodBy[p.name] ?? "MONTH"}
              periodLabel={c.period}
              periodOptions={billingPeriods.map((id) => {
                const off = p.price > 0 ? discountOf(p, id) : 0;
                return { id, label: c.periods[id], sub: off > 0 ? c.discount.replace("{n}", String(off)) : undefined };
              })}
              onPeriod={(id) => setPeriodBy((m) => ({ ...m, [p.name]: id as BillingPeriod }))}
              onUsers={(n) => setUsersBy((u) => ({ ...u, [p.name]: n }))}
            />
          ))}
        </div>
      </fieldset>

      <label className="mt-6 block text-sm font-medium">
        {t.message}
        <textarea
          name="message"
          defaultValue={v?.message}
          rows={4}
          placeholder={t.messagePlaceholder}
          className={inputClass}
          aria-invalid={!!e.message}
        />
        <FieldError id="message-error" codes={e.message} messages={errors} />
      </label>

      <Honeypot />
      {recaptchaSiteKey && <Recaptcha siteKey={recaptchaSiteKey} lang={locale} resetKey={state} />}

      {state.error && (
        <p className="mt-5 rounded-xl bg-brand-soft px-4 py-3 text-sm text-brand" role="alert">
          {errors[state.error]}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="mt-6 w-full rounded-full bg-cta px-6 py-3 font-semibold text-white transition-colors hover:bg-cta-hover disabled:opacity-60"
      >
        {pending ? t.submitting : t.submit}
      </button>
      <p className="mt-3 text-center text-xs text-muted">{t.privacy}</p>
    </form>
  );
}
