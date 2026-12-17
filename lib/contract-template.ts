/** Pictures placed on the Word contract: kept in Settings, stored as Media (/media/<id>). */
export type ContractTemplateSettings = {
  logoUrl: string;
  stampUrl: string;
  signatureUrl: string;
};

export const DEFAULT_CONTRACT_TEMPLATE: ContractTemplateSettings = { logoUrl: "", stampUrl: "", signatureUrl: "" };

export function parseContractTemplate(value: unknown): ContractTemplateSettings {
  const data = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const pick = (key: keyof ContractTemplateSettings) => (typeof data[key] === "string" && /^\/media\/[a-zA-Z0-9_-]+$/.test(data[key] as string) ? (data[key] as string) : "");
  return { logoUrl: pick("logoUrl"), stampUrl: pick("stampUrl"), signatureUrl: pick("signatureUrl") };
}
