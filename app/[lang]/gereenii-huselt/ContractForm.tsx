"use client";

import { useActionState, useState } from "react";
import { Building2, User } from "lucide-react";
import { submitContract, type ContractFormState } from "./actions";
import type { ContractCopy, ContractField } from "./copy";
import type { FormErrorCode } from "@/content/common";
import { FieldError, FormSuccess, Honeypot, inputClass } from "@/components/FormParts";
import { billingPeriods, discountOf, formatMnt, periodTotal, type BillingPeriod, type Priced } from "@/lib/pricing";
import { Recaptcha } from "@/components/Recaptcha";
import type { Locale } from "@/lib/locale";

const initialState: ContractFormState = { ok: false };

type Kind = "ORG" | "PERSON";

/** "10" or "5–10": the discount of paying per `period` over the chosen priced products; null when there is none. */
function discountRange(items: Priced[], period: BillingPeriod): string | null {
  const ds = items.filter((p) => p.price > 0).map((p) => discountOf(p, period));
  if (ds.length === 0) return null;
  const lo = Math.min(...ds);
  const hi = Math.max(...ds);
  if (hi <= 0) return null;
  return lo === hi ? String(hi) : `${lo}–${hi}`;
}

type Props = {
  kind: "NEW" | "RENEWAL";
  locale: Locale;
  t: ContractCopy;
  errors: Record<FormErrorCode, string>;
  recaptchaSiteKey: string | null;
  /** Products listed on the site (managed in the admin). price is 0 when it is hidden or not set. */
  products: (Priced & { name: string })[];
};

export function ContractForm({ kind: requestKind, locale, t, errors, recaptchaSiteKey, products }: Props) {
  const [state, formAction, pending] = useActionState(submitContract, initialState);
  const [kind, setKind] = useState<Kind>(state.values?.type === "PERSON" ? "PERSON" : "ORG");
  const [chosen, setChosen] = useState<string[]>(state.values?.products ?? []);
  const [userCount, setUserCount] = useState(state.values?.userCount ?? "");
  const [period, setPeriod] = useState<BillingPeriod>(
    billingPeriods.find((p) => p === state.values?.billingPeriod) ?? "MONTH",
  );

  if (state.ok) {
    return <FormSuccess title={t.successTitle} body={t.successBody} />;
  }

  const e = state.errors ?? {};
  const v = state.values;
  const person = kind === "PERSON";

  /** One labelled text input; every field of this form is required unless marked optional. */
  const field = (
    name: ContractField,
    label: string,
    extra: { type?: string; autoComplete?: string; hint?: string; placeholder?: string; inputMode?: "numeric" | "tel"; optional?: boolean } = {},
  ) => (
    <label className="block text-sm font-medium">
      {label} {extra.optional ? <span className="font-normal text-muted">({t.optional})</span> : <span className="text-brand">*</span>}
      <input
        name={name}
        defaultValue={v?.[name]}
        type={extra.type ?? "text"}
        required={!extra.optional}
        autoComplete={extra.autoComplete}
        inputMode={extra.inputMode}
        placeholder={extra.placeholder}
        className={inputClass}
        aria-invalid={!!e[name]}
        aria-describedby={e[name] ? `${name}-error` : undefined}
      />
      {extra.hint && !e[name] && <span className="mt-1 block text-xs font-normal text-muted">{extra.hint}</span>}
      <FieldError id={`${name}-error`} codes={e[name]} messages={errors} />
    </label>
  );

  /**
   * A form section. Sections of the other applicant type stay mounted (so typed text survives
   * switching back) but are hidden and disabled, which keeps them out of the submission.
   */
  const section = (title: string, children: React.ReactNode, opts: { first?: boolean; off?: boolean } = {}) => (
    <fieldset
      className={opts.first ? "" : "mt-8 border-t border-line pt-6"}
      hidden={opts.off}
      disabled={opts.off}
    >
      <legend className="mb-4 text-base font-bold">{title}</legend>
      {children}
    </fieldset>
  );

  const chosenProducts = products.filter((p) => chosen.includes(p.name));
  const users = /^\d{1,6}$/.test(userCount.trim()) ? Number(userCount) : 0;
  /** Amounts are shown only when every chosen product has a (visible) price. */
  const summary =
    chosenProducts.length > 0 && users >= 1 && chosenProducts.every((p) => p.price > 0)
      ? (() => {
          const lines = chosenProducts.map((p) => ({ name: p.name, total: periodTotal(p, users, period) }));
          const total = lines.reduce((sum, l) => sum + l.total, 0);
          const monthly = chosenProducts.reduce((sum, p) => sum + periodTotal(p, users, "MONTH") * (period === "QUARTER" ? 3 : period === "YEAR" ? 12 : 1), 0);
          return { lines, total, saving: Math.max(0, monthly - total) };
        })()
      : null;

  const kinds: { id: Kind; label: string; Icon: typeof User }[] = [
    { id: "ORG", label: t.typeOrg, Icon: Building2 },
    { id: "PERSON", label: t.typePerson, Icon: User },
  ];

  return (
    <form action={formAction} className="rounded-3xl border border-line bg-surface p-6 shadow-pop sm:p-8" noValidate>
      <input type="hidden" name="lang" value={locale} />
      <input type="hidden" name="kind" value={requestKind} />

      <fieldset>
        <legend className="mb-3 text-base font-bold">{t.whoTitle}</legend>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t.whoTitle}>
          {kinds.map(({ id, label, Icon }) => (
            <label
              key={id}
              className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-line px-3.5 py-3 text-sm font-semibold transition-colors hover:border-line-strong has-checked:border-brand has-checked:bg-brand-soft has-checked:text-brand"
            >
              <input
                type="radio"
                name="type"
                value={id}
                checked={kind === id}
                onChange={() => setKind(id)}
                className="sr-only"
              />
              <Icon className="size-4" aria-hidden />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      {section(
        t.org,
        <div className="grid gap-5 sm:grid-cols-2">
          {field("regNo", t.regNo, { inputMode: "numeric", hint: t.regNoHintOrg })}
          {field("orgName", t.orgName, { autoComplete: "organization" })}
          <div className="sm:col-span-2">{field("businessArea", t.businessArea)}</div>
          <label className="block text-sm font-medium sm:col-span-2">
            {t.logo} <span className="font-normal text-muted">({t.optional})</span>
            <input
              name="logo"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className={`${inputClass} file:mr-3 file:rounded-md file:border-0 file:bg-soft file:px-3 file:py-1 file:text-sm`}
              aria-invalid={!!e.logo}
              aria-describedby={e.logo ? "logo-error" : undefined}
            />
            {!e.logo && <span className="mt-1 block text-xs font-normal text-muted">{t.logoHint}</span>}
            <FieldError id="logo-error" codes={e.logo} messages={errors} />
          </label>
        </div>,
        { off: person },
      )}

      {section(
        t.person,
        <div className="grid gap-5 sm:grid-cols-3">
          {field("regNo", t.regNo, { hint: t.regNoHintPerson })}
          {field("personLastName", t.lastName, { autoComplete: "family-name" })}
          {field("personFirstName", t.firstName, { autoComplete: "given-name" })}
        </div>,
        { off: !person },
      )}

      {section(
        person ? t.contactPerson : t.contact,
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2">{field("address", t.address, { autoComplete: "street-address" })}</div>
          {field("phone", t.phone, { type: "tel", autoComplete: "tel", inputMode: "tel", placeholder: t.phonePlaceholder })}
          {field("email", t.email, { type: "email", autoComplete: "email" })}
        </div>,
      )}

      {section(
        t.director,
        <div className="grid gap-5 sm:grid-cols-2">
          {field("directorLastName", t.lastName)}
          {field("directorFirstName", t.firstName)}
          {field("directorPhone", t.phone, { type: "tel", autoComplete: "off", inputMode: "tel", placeholder: t.phonePlaceholder })}
          {field("directorEmail", t.email, { type: "email", autoComplete: "off", optional: true })}
        </div>,
        { off: person },
      )}

      {section(
        t.representative,
        <div className="grid gap-5 sm:grid-cols-2">
          {field("repLastName", t.lastName)}
          {field("repFirstName", t.firstName)}
          {field("repPosition", t.position)}
          {field("repPhone", t.phone, { type: "tel", autoComplete: "off", inputMode: "tel", placeholder: t.phonePlaceholder })}
          <div className="sm:col-span-2">{field("repEmail", t.email, { type: "email", autoComplete: "off" })}</div>
        </div>,
        { off: person },
      )}

      {section(
        t.billing,
        <div className="grid gap-5 sm:grid-cols-2">
          {field("invoiceEmail", t.invoiceEmail, { type: "email", autoComplete: "off" })}
          {field("smsPhone", t.smsPhone, { type: "tel", autoComplete: "off", inputMode: "tel", placeholder: t.phonePlaceholder })}
        </div>,
        { off: person },
      )}

      {section(
        t.program,
        <>
          <p className="text-sm font-medium">
            {t.products} <span className="text-brand">*</span>
          </p>
          <p className="text-xs text-muted">{t.productsHint}</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2" aria-describedby={e.products ? "products-error" : undefined}>
            {products.map((p) => (
              <label
                key={p.name}
                className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-line px-3.5 py-2.5 text-sm transition-colors hover:border-line-strong has-checked:border-brand has-checked:bg-brand-soft"
              >
                <input
                  type="checkbox"
                  name="products"
                  value={p.name}
                  checked={chosen.includes(p.name)}
                  onChange={(ev) =>
                    setChosen((c) => (ev.target.checked ? [...c, p.name] : c.filter((n) => n !== p.name)))
                  }
                  className="size-4 accent-[#b91c1c]"
                />
                <span className="min-w-0 flex-1">
                  {p.name}
                  {p.price > 0 && (
                    <span className="block text-xs text-muted">
                      {formatMnt(p.price)} / {t.perUserMonth}
                    </span>
                  )}
                </span>
              </label>
            ))}
          </div>
          <FieldError id="products-error" codes={e.products} messages={errors} />

          <div className="mt-5 sm:max-w-xs">
            <label className="block text-sm font-medium">
              {t.userCount} <span className="text-brand">*</span>
              <input
                name="userCount"
                type="number"
                inputMode="numeric"
                min={1}
                required
                value={userCount}
                onChange={(ev) => setUserCount(ev.target.value)}
                className={inputClass}
                aria-invalid={!!e.userCount}
                aria-describedby={e.userCount ? "userCount-error" : undefined}
              />
              <FieldError id="userCount-error" codes={e.userCount} messages={errors} />
            </label>
          </div>

          <fieldset className="mt-5">
            <legend className="text-sm font-medium">{t.period}</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label={t.period}>
              {billingPeriods.map((id) => {
                const off = discountRange(chosenProducts, id);
                return (
                  <label
                    key={id}
                    className="flex cursor-pointer flex-col rounded-xl border border-line px-3.5 py-2.5 text-sm font-semibold transition-colors hover:border-line-strong has-checked:border-brand has-checked:bg-brand-soft has-checked:text-brand"
                  >
                    <input
                      type="radio"
                      name="billingPeriod"
                      value={id}
                      checked={period === id}
                      onChange={() => setPeriod(id)}
                      className="sr-only"
                    />
                    {t.periods[id]}
                    {off && <span className="text-xs font-normal">{t.discount.replace("{n}", off)}</span>}
                  </label>
                );
              })}
            </div>
          </fieldset>

          {summary && (
            <div className="mt-4 rounded-xl border border-brand-line bg-brand-soft/50 p-4 text-sm" aria-live="polite">
              <p className="font-semibold">{t.priceTitle}</p>
              <ul className="mt-2 space-y-1">
                {summary.lines.map((l) => (
                  <li key={l.name} className="flex justify-between gap-4">
                    <span>{l.name}</span>
                    <span className="tabular-nums">{formatMnt(l.total)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 flex justify-between gap-4 border-t border-line pt-2 text-base font-bold">
                <span>
                  {t.total} · {t.periods[period]}
                </span>
                <span className="tabular-nums">{formatMnt(summary.total)}</span>
              </p>
              {summary.saving > 0 && (
                <p className="mt-1 flex justify-between gap-4 text-ok">
                  <span>{t.saving}</span>
                  <span className="tabular-nums">{formatMnt(summary.saving)}</span>
                </p>
              )}
              <p className="mt-2 text-xs text-muted">{t.priceNote}</p>
            </div>
          )}

          <label className="mt-5 block text-sm font-medium">
            {t.message}
            <textarea
              name="message"
              defaultValue={v?.message}
              rows={3}
              placeholder={t.messagePlaceholder}
              className={inputClass}
              aria-invalid={!!e.message}
            />
            <FieldError id="message-error" codes={e.message} messages={errors} />
          </label>
        </>,
      )}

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
