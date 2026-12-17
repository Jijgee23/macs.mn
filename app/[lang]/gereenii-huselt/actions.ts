"use server";

import type { FormErrorCode } from "@/content/common";
import { createContract } from "@/lib/inquiries";
import { defaultLocale, isLocale } from "@/lib/locale";
import { contractFields, type ContractField } from "./copy";

export type ContractFormState = {
  ok: boolean;
  /** Error codes, translated by the form (Server Actions can't read the locale root param). */
  error?: FormErrorCode;
  errors?: Partial<Record<ContractField | "products" | "logo", FormErrorCode[]>>;
  /** Echoed back so the form keeps what the visitor typed after React resets it. */
  values?: Record<ContractField, string> & { products: string[]; productUsers: Record<string, string>; productPeriods: Record<string, string> };
};

/** Validates and stores the contract request, then emails the team and the visitor (lib/inquiries.ts). */
export async function submitContract(_prev: ContractFormState, formData: FormData): Promise<ContractFormState> {
  // Honeypot: real visitors never see or fill this field.
  if (formData.get("website")) return { ok: true };

  const text = (key: string) => String(formData.get(key) ?? "");
  const products = formData.getAll("products").map(String);
  // Each chosen system has its own user count, posted as "users:<system name>".
  const productUsers = Object.fromEntries(products.map((name) => [name, text(`users:${name}`).trim()]));
  const productPeriods = Object.fromEntries(products.map((name) => [name, text(`period:${name}`)]));
  const counts = Object.values(productUsers).map((n) => (/^\d{1,6}$/.test(n) ? Number(n) : 0));
  const values = {
    ...(Object.fromEntries(contractFields.map((f) => [f, text(f)])) as Record<ContractField, string>),
    userCount: counts.length > 0 && counts.every((n) => n >= 1) ? String(Math.max(...counts)) : "",
    products,
    productUsers,
    productPeriods,
  };

  const lang = text("lang");
  const logo = formData.get("logo");
  const res = await createContract(
    values,
    isLocale(lang) ? lang : defaultLocale,
    text("g-recaptcha-response"),
    logo instanceof File ? logo : null,
    text("kind") === "RENEWAL" ? "RENEWAL" : "NEW",
  );
  return res.ok ? { ok: true } : { ok: false, error: res.error, errors: res.errors as ContractFormState["errors"], values };
}
