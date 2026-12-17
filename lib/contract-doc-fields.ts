/** The contract template's placeholders that staff can review and edit before the contract is previewed, downloaded or sent. */
export type ContractDocField = { key: string; label: string; group: "contract" | "client" | "money"; wide?: boolean };

export const CONTRACT_DOC_FIELDS: ContractDocField[] = [
  { key: "Гэрээний дугаар", label: "Гэрээний дугаар", group: "contract" },
  { key: "20__ оны __ сарын __", label: "Гэрээ байгуулсан огноо", group: "contract" },
  { key: "Эхлэх огноо", label: "Эхлэх огноо", group: "contract" },
  { key: "Дуусах огноо", label: "Дуусах огноо", group: "contract" },
  { key: "Хугацаа", label: "Хугацаа (сар)", group: "contract" },
  { key: "Програм", label: "Програм (систем)", group: "contract", wide: true },
  { key: "Үндсэн гэрээний огноо", label: "Үндсэн гэрээний огноо", group: "contract" },
  { key: "Үндсэн гэрээний дугаар", label: "Үндсэн гэрээний дугаар", group: "contract" },
  { key: "Байгууллагын нэр", label: "Байгууллагын нэр", group: "client" },
  { key: "Регистрийн дугаар", label: "Регистрийн дугаар", group: "client" },
  { key: "Албан тушаал", label: "Төлөөлөгчийн албан тушаал", group: "client" },
  { key: "Овог, нэр", label: "Төлөөлөгчийн овог, нэр", group: "client" },
  { key: "Хаяг", label: "Хаяг", group: "client", wide: true },
  { key: "Утас", label: "Утас", group: "client" },
  { key: "Банк, дансны дугаар", label: "Банк, дансны дугаар", group: "client" },
  { key: "Хэрэглэгчийн тоо", label: "Нийт хэрэглэгчийн тоо", group: "money" },
  { key: "Нэг хэрэглэгчийн төлбөр", label: "Нэг хэрэглэгчийн улирлын төлбөр", group: "money" },
  { key: "Улирлын дүн", label: "Нэг улирлын дүн", group: "money" },
  { key: "Жилийн дүн", label: "Жилийн дүн", group: "money" },
];

export const CONTRACT_DOC_GROUPS: Record<ContractDocField["group"], string> = {
  contract: "Гэрээний мэдээлэл",
  client: "Үйлчлүүлэгч",
  money: "Хэрэглэгч, төлбөр (үсгээр бичихийг автоматаар гүйцэтгэнэ)",
};

/** Field values travel in the query string as v0, v1 … in the order of CONTRACT_DOC_FIELDS. */
export const docQuery = (values: Record<string, string>) =>
  CONTRACT_DOC_FIELDS.map((f, i) => `v${i}=${encodeURIComponent(values[f.key] ?? "")}`).join("&");

export function docValuesFromQuery(params: URLSearchParams): Record<string, string> | null {
  if (!CONTRACT_DOC_FIELDS.some((_, i) => params.has(`v${i}`))) return null;
  return Object.fromEntries(CONTRACT_DOC_FIELDS.map((f, i) => [f.key, (params.get(`v${i}`) ?? "").slice(0, 300)]));
}

/** "2026 оны 12 сарын 17" ⇄ Date, and the end of a term of `months` months starting then (null when the date can't be read). */
export function endOfTerm(start: string, months: string): string | null {
  const m = start.match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
  const n = Number(months);
  if (!m || !/^\d{1,3}$/.test(months.trim()) || n < 1) return null;
  const end = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  end.setMonth(end.getMonth() + n);
  end.setDate(end.getDate() - 1);
  return `${end.getFullYear()} оны ${end.getMonth() + 1} сарын ${end.getDate()}`;
}
