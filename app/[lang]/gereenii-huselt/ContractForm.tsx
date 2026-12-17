"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Building2, User } from "lucide-react";
import { submitContract, type ContractFormState } from "./actions";
import type { ContractCopy, ContractField } from "./copy";
import type { FormErrorCode } from "@/content/common";
import { FieldError, FormSuccess, Honeypot, inputClass as baseInput } from "@/components/FormParts";
import { MONTHS, billingPeriods, discountOf, formatMnt, periodTotal, type BillingPeriod, type Priced } from "@/lib/pricing";
import { SystemOption } from "./SystemOption";
import { Recaptcha } from "@/components/Recaptcha";
import type { Locale } from "@/lib/locale";

/** Compact inputs: this form is long, so fields are smaller and several share a row. */
const inputClass = baseInput.replace("px-3.5 py-2.5 text-base", "px-3 py-1.5 text-sm").replace("rounded-xl", "rounded-lg").replace("mt-1.5", "mt-1");

/** The «Төлөх дүн» summary is hidden for now. */
const SHOW_PRICE_SUMMARY = false;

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
  products: (Priced & { name: string; logo?: string; purpose: string })[];
};

export function ContractForm({ kind: requestKind, locale, t, errors, recaptchaSiteKey, products }: Props) {
  const [state, formAction, pending] = useActionState(submitContract, initialState);
  const [kind, setKind] = useState<Kind>(state.values?.type === "PERSON" ? "PERSON" : "ORG");
  const [chosen, setChosen] = useState<string[]>(state.values?.products ?? []);
  const [usersBy, setUsersBy] = useState<Record<string, string>>(state.values?.productUsers ?? {});
  const [periodBy, setPeriodBy] = useState<Record<string, BillingPeriod>>(() =>
    Object.fromEntries(Object.entries(state.values?.productPeriods ?? {}).map(([n, v]) => [n, billingPeriods.find((p) => p === v) ?? "MONTH"])),
  );

  const formRef = useRef<HTMLFormElement>(null);
  const [regNo, setRegNo] = useState(state.values?.regNo ?? "");
  const [lookup, setLookup] = useState<"idle" | "loading" | "found" | "missing">("idle");
  /** Names the visitor typed themselves are never overwritten by a lookup. */
  const edited = useRef(new Set<string>());

  // A complete register number fetches its registered name: the organization name, or the individual's last/first name.
  useEffect(() => {
    const clean = regNo.replace(/\s+/g, "").toUpperCase();
    const isOrg = /^\d{7}$/.test(clean);
    if (!isOrg && !/^\p{L}{2}\d{8}$/u.test(clean)) {
      setLookup("idle");
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLookup("loading");
      try {
        const res = await fetch(`/api/regno?regno=${encodeURIComponent(clean)}`, { signal: controller.signal });
        const { name } = (await res.json()) as { name?: string | null };
        if (!res.ok || !name) return setLookup("missing");
        const fill = (field: string, value: string) => {
          const el = formRef.current?.querySelector<HTMLInputElement>(`input[name="${field}"]:not(:disabled)`);
          if (el && !edited.current.has(field)) el.value = value;
        };
        if (isOrg) fill("orgName", name);
        else {
          const parts = name.split(/[\s.]+/).filter(Boolean);
          const first = parts.length > 1 ? parts.pop()! : (parts[0] ?? "");
          fill("personFirstName", first);
          fill("personLastName", parts.length ? parts.join(" ") : "");
        }
        setLookup("found");
      } catch {
        if (!controller.signal.aborted) setLookup("idle");
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [regNo]);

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
      className={opts.first ? "" : "mt-5 border-t border-line pt-4"}
      hidden={opts.off}
      disabled={opts.off}
    >
      <legend className="mb-2.5 text-sm font-bold">{title}</legend>
      {children}
    </fieldset>
  );

  const lookupHint = (hint: string) => (lookup === "loading" ? t.lookupLoading : lookup === "found" ? t.lookupFound : lookup === "missing" ? t.lookupMissing : hint);

  const chosenProducts = products.filter((p) => chosen.includes(p.name));
  const usersOf = (name: string) => (/^\d{1,6}$/.test((usersBy[name] ?? "").trim()) ? Number(usersBy[name]) : 0);
  /** Every chosen system gets its own line: its amount, or a quote tag when it has no (visible) price. */
  const periodOf = (name: string): BillingPeriod => periodBy[name] ?? "MONTH";
  const priced = chosenProducts.filter((p) => p.price > 0 && usersOf(p.name) >= 1);
  const summary =
    chosenProducts.length > 0 && chosenProducts.every((p) => usersOf(p.name) >= 1)
      ? (() => {
          const lines = chosenProducts.map((p) => ({ name: p.name, users: usersOf(p.name), period: periodOf(p.name), total: p.price > 0 ? periodTotal(p, usersOf(p.name), periodOf(p.name)) : null }));
          const total = priced.reduce((sum, p) => sum + periodTotal(p, usersOf(p.name), periodOf(p.name)), 0);
          const saving = priced.reduce((sum, p) => sum + periodTotal(p, usersOf(p.name), "MONTH") * MONTHS[periodOf(p.name)] - periodTotal(p, usersOf(p.name), periodOf(p.name)), 0);
          const uniform = chosenProducts.every((p) => periodOf(p.name) === periodOf(chosenProducts[0].name));
          return { lines, total, saving: Math.max(0, saving), uniform, partial: priced.length < chosenProducts.length };
        })()
      : null;

  const kinds: { id: Kind; label: string; Icon: typeof User }[] = [
    { id: "ORG", label: t.typeOrg, Icon: Building2 },
    { id: "PERSON", label: t.typePerson, Icon: User },
  ];

  return (
    <form
      ref={formRef}
      action={formAction}
      onInput={(ev) => {
        const el = ev.target as HTMLInputElement;
        if (el.name === "regNo") setRegNo(el.value);
        else if (ev.isTrusted && ["orgName", "personFirstName", "personLastName"].includes(el.name)) edited.current.add(el.name);
      }}
      className="rounded-2xl border border-line bg-surface p-4 shadow-pop sm:p-5" noValidate>
      <input type="hidden" name="lang" value={locale} />
      <input type="hidden" name="kind" value={requestKind} />

      <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <legend className="sr-only">{t.whoTitle}</legend>
        <span className="text-sm font-bold" aria-hidden>{t.whoTitle}</span>
        <div className="grid min-w-52 flex-1 grid-cols-2 gap-1.5 sm:max-w-sm" role="radiogroup" aria-label={t.whoTitle}>
          {kinds.map(({ id, label, Icon }) => (
            <label
              key={id}
              className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-line px-3 py-1 text-xs font-semibold transition-colors hover:border-line-strong has-checked:border-brand has-checked:bg-brand-soft has-checked:text-brand"
            >
              <input
                type="radio"
                name="type"
                value={id}
                checked={kind === id}
                onChange={() => setKind(id)}
                className="sr-only"
              />
              <Icon className="size-3.5" aria-hidden />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      {section(
        t.org,
        <div className="grid gap-x-3 gap-y-2.5 sm:grid-cols-3">
          {field("regNo", t.regNo, { inputMode: "numeric", hint: lookupHint(t.regNoHintOrg) })}
          {field("orgName", t.orgName, { autoComplete: "organization" })}
          {field("businessArea", t.businessArea)}
          <div className="sm:col-span-3">{field("address", t.address, { autoComplete: "street-address" })}</div>
          {field("phone", t.phone, { type: "tel", autoComplete: "tel", inputMode: "tel", placeholder: t.phonePlaceholder })}
          {field("email", t.email, { type: "email", autoComplete: "email" })}
          <label className="block text-sm font-medium sm:col-span-3">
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
        <div className="grid gap-x-3 gap-y-2.5 sm:grid-cols-3">
          {field("regNo", t.regNo, { hint: lookupHint(t.regNoHintPerson) })}
          {field("personLastName", t.lastName, { autoComplete: "family-name" })}
          {field("personFirstName", t.firstName, { autoComplete: "given-name" })}
        </div>,
        { off: !person },
      )}

      {section(
        t.contactPerson,
        <div className="grid gap-x-3 gap-y-2.5 sm:grid-cols-3">
          <div className="sm:col-span-3">{field("address", t.address, { autoComplete: "street-address" })}</div>
          {field("phone", t.phone, { type: "tel", autoComplete: "tel", inputMode: "tel", placeholder: t.phonePlaceholder })}
          {field("email", t.email, { type: "email", autoComplete: "email" })}
        </div>,
        { off: !person },
      )}

      {section(
        t.director,
        <div className="grid gap-x-3 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {field("directorLastName", t.lastName)}
          {field("directorFirstName", t.firstName)}
          {field("directorPhone", t.phone, { type: "tel", autoComplete: "off", inputMode: "tel", placeholder: t.phonePlaceholder })}
          {field("directorEmail", t.email, { type: "email", autoComplete: "off", optional: true })}
        </div>,
        { off: person },
      )}

      {section(
        t.representative,
        <div className="grid gap-x-3 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {field("repLastName", t.lastName)}
          {field("repFirstName", t.firstName)}
          {field("repPosition", t.position)}
          {field("repPhone", t.phone, { type: "tel", autoComplete: "off", inputMode: "tel", placeholder: t.phonePlaceholder })}
          <div className="sm:col-span-2 lg:col-span-4">{field("repEmail", t.email, { type: "email", autoComplete: "off" })}</div>
        </div>,
        { off: person },
      )}

      {section(
        t.billing,
        <div className="grid gap-x-3 gap-y-2.5 sm:grid-cols-2">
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
          <div className="mt-1.5 grid gap-1.5 " aria-describedby={e.products ? "products-error" : undefined}>
            {products.map((p) => (
              <SystemOption
                key={p.name}
                name={p.name}
                logo={p.logo}
                note={p.price > 0 ? `${formatMnt(p.price)} / ${t.perUserMonth}` : p.purpose || t.quoteTag}
                selected={chosen.includes(p.name)}
                users={usersBy[p.name] ?? ""}
                usersLabel={t.userCount}
                invalid={!!e.userCount}
                onSelect={(on) => {
                  setChosen((c) => (on ? [...c, p.name] : c.filter((n) => n !== p.name)));
                  if (on) setUsersBy((u) => ({ ...u, [p.name]: u[p.name] || "1" }));
                }}
                period={periodOf(p.name)}
                periodLabel={t.period}
                periodOptions={billingPeriods.map((id) => {
                  const off = discountRange([p], id);
                  return { id, label: t.periods[id], sub: off ? t.discount.replace("{n}", off) : undefined };
                })}
                onPeriod={(id) => setPeriodBy((m) => ({ ...m, [p.name]: id as BillingPeriod }))}
                onUsers={(n) => setUsersBy((u) => ({ ...u, [p.name]: n }))}
              />
            ))}
          </div>
          <FieldError id="products-error" codes={e.products} messages={errors} />
          <FieldError id="userCount-error" codes={e.userCount} messages={errors} />

          {SHOW_PRICE_SUMMARY && summary && (
            <div className="mt-3 rounded-lg border border-brand-line bg-brand-soft/50 p-3 text-sm" aria-live="polite">
              <p className="font-semibold">{t.priceTitle}</p>
              <ul className="mt-2 space-y-1">
                {summary.lines.map((l) => (
                  <li key={l.name} className="flex justify-between gap-4">
                    <span>{l.name} · {l.users} · {t.periods[l.period]}</span>
                    <span className="tabular-nums">{l.total == null ? t.quoteTag : formatMnt(l.total)}</span>
                  </li>
                ))}
              </ul>
              {summary.total > 0 && summary.uniform && (
                <p className="mt-2 flex justify-between gap-4 border-t border-line pt-2 text-base font-bold">
                  <span>
                    {t.total} · {t.periods[periodOf(chosenProducts[0].name)]}
                  </span>
                  <span className="tabular-nums">{formatMnt(summary.total)}</span>
                </p>
              )}
              {summary.saving > 0 && (
                <p className="mt-1 flex justify-between gap-4 text-ok">
                  <span>{t.saving}</span>
                  <span className="tabular-nums">{formatMnt(summary.saving)}</span>
                </p>
              )}
              <p className="mt-2 text-xs text-muted">{summary.partial ? t.priceUnknown : t.priceNote}</p>
            </div>
          )}

          <label className="mt-3 block text-sm font-medium">
            {t.message}
            <textarea
              name="message"
              defaultValue={v?.message}
              rows={2}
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
        className="mt-4 w-full rounded-full bg-cta px-6 py-2.5 font-semibold text-white transition-colors hover:bg-cta-hover disabled:opacity-60"
      >
        {pending ? t.submitting : t.submit}
      </button>
      <p className="mt-3 text-center text-xs text-muted">{t.privacy}</p>
    </form>
  );
}
