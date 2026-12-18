/** The contract template's placeholders that staff can review and edit before the contract is previewed, downloaded or sent. */
export type ContractDocField = { key: string; label: string; group: "contract" | "client" | "money"; wide?: boolean; /** Only in this request kind's template (both when absent). */ only?: "NEW" | "RENEWAL" };

export const CONTRACT_DOC_FIELDS: ContractDocField[] = [
  { key: "Гэрээний дугаар", label: "Гэрээний дугаар", group: "contract" },
  { key: "20__ оны __ сарын __", label: "Гэрээ байгуулсан огноо", group: "contract" },
  { key: "Эхлэх огноо", label: "Эхлэх огноо", group: "contract" },
  { key: "Дуусах огноо", label: "Дуусах огноо", group: "contract" },
  { key: "Хугацаа", label: "Хугацаа (сар)", group: "contract" },
  { key: "Програм", only: "RENEWAL", label: "Програм (систем)", group: "contract", wide: true },
  { key: "Үндсэн гэрээний огноо", only: "RENEWAL", label: "Үндсэн гэрээний огноо", group: "contract" },
  { key: "Үндсэн гэрээний дугаар", only: "RENEWAL", label: "Үндсэн гэрээний дугаар", group: "contract" },
  { key: "Байгууллагын нэр", label: "Байгууллагын нэр", group: "client" },
  { key: "Регистрийн дугаар", label: "Регистрийн дугаар", group: "client" },
  { key: "Албан тушаал", label: "Төлөөлөгчийн албан тушаал", group: "client" },
  { key: "Овог, нэр", label: "Төлөөлөгчийн овог, нэр", group: "client" },
  { key: "Хаяг", label: "Хаяг", group: "client", wide: true },
  { key: "Утас", label: "Утас", group: "client" },
  { key: "Банк, дансны дугаар", only: "RENEWAL", label: "Банк, дансны дугаар", group: "client" },
  { key: "Хэрэглэгчийн тоо", only: "RENEWAL", label: "Нийт хэрэглэгчийн тоо", group: "money" },
  { key: "Нэг хэрэглэгчийн төлбөр", only: "RENEWAL", label: "Нэг хэрэглэгчийн улирлын төлбөр", group: "money" },
  { key: "Улирлын дүн", only: "RENEWAL", label: "Нэг улирлын дүн", group: "money" },
  { key: "Жилийн дүн", only: "RENEWAL", label: "Жилийн дүн", group: "money" },
  { key: "Лицензийн төлбөр эхлэх огноо", only: "NEW", label: "Лицензийн төлбөр эхлэх огноо", group: "contract" },
  { key: "Компьютерийн тоо", only: "NEW", label: "Суулгах компьютерийн тоо", group: "contract" },
  { key: "Улсын бүртгэлийн дугаар", only: "NEW", label: "Улсын бүртгэлийн дугаар", group: "client" },
  { key: "И-мэйл", only: "NEW", label: "И-мэйл", group: "client" },
  { key: "Төлөөлөгчийн нэр", only: "NEW", label: "Гэрээ хариуцах төлөөлөгч", group: "client" },
  { key: "Төлөөлөгчийн албан тушаал", only: "NEW", label: "Төлөөлөгчийн албан тушаал", group: "client" },
  { key: "Төлөөлөгчийн утас", only: "NEW", label: "Төлөөлөгчийн утас", group: "client" },
  { key: "Гэрээний нийт үнэ", only: "NEW", label: "Гэрээний нийт үнэ (хүснэгтийн нийлбэр)", group: "money" },
];

/** The fields of the template used for a request kind. */
export const docFieldsFor = (kind: "NEW" | "RENEWAL") => CONTRACT_DOC_FIELDS.filter((f) => !f.only || f.only === kind);

/** Keys a saved/sent value may have: the fields above plus the per-system table cells and totals of the new-contract template. */
export const isDocKey = (key: string) =>
  CONTRACT_DOC_FIELDS.some((f) => f.key === key) || /^Систем \d{1,2}: (нэр|хэрэглэгч|нэгж үнэ|нийт үнэ|улирал|жил)$/.test(key) || key === "Улирлын нийт дүн" || key === "Жилийн нийт дүн";

export const CONTRACT_DOC_GROUPS: Record<ContractDocField["group"], string> = {
  contract: "Гэрээний мэдээлэл",
  client: "Үйлчлүүлэгч",
  money: "Хэрэглэгч, төлбөр (үсгээр бичихийг автоматаар гүйцэтгэнэ)",
};

/** Field values travel in the query string as one JSON parameter, d. */
export const docQuery = (values: Record<string, string>) => `d=${encodeURIComponent(JSON.stringify(Object.fromEntries(Object.entries(values).filter(([k]) => isDocKey(k)))))}`;

export function docValuesFromQuery(params: URLSearchParams): Record<string, string> | null {
  const raw = params.get("d");
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    return Object.fromEntries(Object.entries(data).filter((e): e is [string, string] => isDocKey(e[0]) && typeof e[1] === "string").map(([k, v]) => [k, v.slice(0, 300)]));
  } catch {
    return null;
  }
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

/** The page of the contract in px (width and margins), so the preview can be laid out like the Word page. */
export type PreviewPage = { width: number; top: number; right: number; bottom: number; left: number };
