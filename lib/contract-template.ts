/** Admin-managed company details used on the renewal contract form. */
export type ContractTemplateSettings = {
  companyName: string;
  registrationNo: string;
  address: string;
  phone: string;
  email: string;
  directorName: string;
  logoUrl: string;
  stampUrl: string;
  signatureUrl: string;
};

export const DEFAULT_CONTRACT_TEMPLATE: ContractTemplateSettings = {
  companyName: "Infosystems LLC",
  registrationNo: "",
  address: "",
  phone: "",
  email: "contact@infosystems.mn",
  directorName: "",
  logoUrl: "",
  stampUrl: "",
  signatureUrl: "",
};

export function parseContractTemplate(value: unknown): ContractTemplateSettings {
  if (!value || typeof value !== "object" || Array.isArray(value)) return DEFAULT_CONTRACT_TEMPLATE;
  const data = value as Record<string, unknown>;
  return Object.fromEntries(
    Object.keys(DEFAULT_CONTRACT_TEMPLATE).map((key) => [
      key,
      typeof data[key] === "string" ? data[key] : DEFAULT_CONTRACT_TEMPLATE[key as keyof ContractTemplateSettings],
    ]),
  ) as ContractTemplateSettings;
}
