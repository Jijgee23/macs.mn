import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";
import sharp from "sharp";
import { parseContractTemplate } from "@/lib/contract-template";
import { db } from "@/lib/db";
import { loadAllContent } from "@/lib/content";
import { formatMoney, isMoneyKey, MONEY_KEYS, WORDS_OF } from "@/lib/money";
import { mnWords } from "@/lib/mn-words";
import { MONTHS, periodTotal, type Priced } from "@/lib/pricing";
import { M, previewContext, renderBody } from "@/lib/docx-preview";

/**
 * The Word templates in geree_docs/, their yellow [placeholders] filled from a request: the licence contract for a new
 * request, the maintenance (renewal) contract for a renewal request.
 */
const TEMPLATES = {
  new: path.join(process.cwd(), "geree_docs", "new-contract-template.docx"),
  renewal: path.join(process.cwd(), "geree_docs", "contract-template.docx"),
} as const;
type TemplateKind = keyof typeof TEMPLATES;

export type ContractDocInput = {
  kind: string;
  applicantType: string;
  email: string;
  repLastName: string;
  repFirstName: string;
  repPosition: string;
  repPhone: string;
  orgName: string;
  regNo: string;
  address: string;
  phone: string;
  approverLastName: string;
  approverFirstName: string;
  approverPosition: string;
  products: string[];
  productUsers: number[];
  userCount: number;
};

export type ListedProduct = Priced & { name: string; priceHidden: boolean };

export type ContractImage = { url: string; png: Buffer; width: number; height: number };
export type ContractImages = Partial<Record<"logo" | "signature" | "stamp", ContractImage>>;

/** Logo, signature and stamp chosen in Settings, decoded to PNG (Word reads PNG everywhere; WebP it does not). */
export async function loadContractImages(): Promise<ContractImages> {
  const row = await db.contentSection.findUnique({ where: { key_locale: { key: "contract-template", locale: "all" } }, select: { data: true } });
  const settings = parseContractTemplate(row?.data);
  const images: ContractImages = {};
  for (const [kind, url] of [["logo", settings.logoUrl], ["signature", settings.signatureUrl], ["stamp", settings.stampUrl]] as const) {
    const id = url.match(/^\/media\/([a-zA-Z0-9_-]+)$/)?.[1];
    const media = id ? await db.media.findUnique({ where: { id }, select: { data: true } }) : null;
    if (!media) continue;
    try {
      const { data, info } = await sharp(media.data).png().toBuffer({ resolveWithObject: true });
      images[kind] = { url, png: data, width: info.width, height: info.height };
    } catch {
      // An unreadable picture is skipped rather than blocking the contract.
    }
  }
  return images;
}

const EMU_PER_CM = 360000;
/** Largest box (cm) each picture is scaled into, keeping its proportions. */
const BOX: Record<keyof ContractImages, [number, number]> = { logo: [5, 2], signature: [4.5, 1.8], stamp: [3.6, 3.6] };

/** An inline picture in a paragraph of its own: it takes its own line, so it never lies over text. */
function pictureParagraph(kind: keyof ContractImages, img: ContractImage, rid: string, docId: number, align: "left" | "center") {
  const [maxW, maxH] = BOX[kind];
  const scale = Math.min(maxW / (img.width / 37.8), maxH / (img.height / 37.8), 1);
  const cx = Math.round((img.width / 37.8) * scale * EMU_PER_CM);
  const cy = Math.round((img.height / 37.8) * scale * EMU_PER_CM);
  const drawing =
    `<w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0">` +
    `<wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${docId}" name="${kind}" descr="${img.url}"/>` +
    `<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr>` +
    `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
    `<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${docId}" name="${kind}.png"/><pic:cNvPicPr/></pic:nvPicPr>` +
    `<pic:blipFill><a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
    `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>` +
    `</a:graphicData></a:graphic></wp:inline></w:drawing>`;
  return `<w:p><w:pPr><w:spacing w:before="60" w:after="60"/><w:jc w:val="${align}"/></w:pPr><w:r>${drawing}</w:r></w:p>`;
}

const xmlEscape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const mnt = (n: number) => n.toLocaleString("en-US").replace(/,/g, " ");
/** Last day of a term of `months` months that starts on `start`. */
export function endDate(start: Date, months: number) {
  const end = new Date(start);
  end.setMonth(end.getMonth() + months);
  end.setDate(end.getDate() - 1);
  return end;
}
export const dateText = (d: Date) => `${d.getFullYear()} оны ${d.getMonth() + 1} сарын ${d.getDate()}`;

/** "Б.Отгонжаргал": initial of the family name, then the given name. */
const shortName = (last: string, first: string) => (last ? `${last.trim().charAt(0).toUpperCase()}.${first.trim()}` : first.trim());

/** Placeholder text → value. A placeholder missing here (or with an empty value) stays yellow in the document for staff to complete. */
export function contractValues(r: ContractDocInput, listed: ListedProduct[], now = new Date()): Record<string, string> {
  if (r.kind !== "RENEWAL") return newContractValues(r, listed, now);
  const items = r.products.map((name, i) => ({ item: listed.find((p) => p.name === name), name, users: r.productUsers[i] ?? r.userCount }));
  const priced = items.length > 0 && items.every((x) => x.item && !x.item.priceHidden && x.item.price > 0);
  const users = items.reduce((sum, x) => sum + x.users, 0) || r.userCount;
  const person = r.applicantType === "PERSON";

  const end = endDate(now, 12);

  const values: Record<string, string> = {
    __template: "renewal",
    "20__ оны __ сарын __": dateText(now),
    "Байгууллагын нэр": r.orgName,
    "Регистрийн дугаар": r.regNo,
    "Албан тушаал": person ? "иргэн" : r.approverPosition || "Захирал",
    "Овог, нэр": person ? "" : shortName(r.approverLastName, r.approverFirstName),
    "Эхлэх огноо": dateText(now),
    "Дуусах огноо": dateText(end),
    "Хугацаа": "12",
    "Програм": r.products.join(", "),
    "Хэрэглэгчийн тоо": String(users),
    "Хаяг": r.address,
    "Утас": r.phone,
  };

  if (priced) {
    const quarter = (x: (typeof items)[number]) => periodTotal(x.item!, x.users, "QUARTER");
    const year = (x: (typeof items)[number]) => periodTotal(x.item!, x.users, "YEAR");
    const perUser = items.map((x) => Math.round(periodTotal(x.item!, 1, "QUARTER")));
    const multi = items.length > 1;
    values["Нэг хэрэглэгчийн төлбөр"] = multi ? items.map((x, i) => `${x.name} ${mnt(perUser[i])}`).join(", ") : mnt(perUser[0]);
    // The "(үсгээр)" placeholder appears three times; they are filled in order (see fill()).
    const words = [
      multi ? items.map((x, i) => `${x.name} ${mnWords(perUser[i])}`).join(", ") : mnWords(perUser[0]),
      mnWords(items.reduce((s, x) => s + quarter(x), 0)),
      mnWords(items.reduce((s, x) => s + year(x), 0)),
    ];
    values["__words"] = JSON.stringify(words);
    values["Улирлын дүн"] = mnt(items.reduce((s, x) => s + quarter(x), 0));
    values["Жилийн дүн"] = mnt(items.reduce((s, x) => s + year(x), 0));
  }
  return values;
}


/** Values of the new-contract (licence) template; the per-system table cells are "Систем n: …". */
function newContractValues(r: ContractDocInput, listed: ListedProduct[], now: Date): Record<string, string> {
  const items = r.products.map((name, i) => ({ item: listed.find((p) => p.name === name), name, users: r.productUsers[i] ?? r.userCount }));
  const person = r.applicantType === "PERSON";
  const sameDayNextYear = new Date(now);
  sameDayNextYear.setFullYear(sameDayNextYear.getFullYear() + 1);
  const known = (x: (typeof items)[number]) => !!x.item && !x.item.priceHidden && x.item.price > 0;

  const values: Record<string, string> = {
    __template: "new",
    __systems: String(items.length),
    "20__ оны __ сарын __": dateText(now),
    "Байгууллагын нэр": r.orgName,
    "Регистрийн дугаар": r.regNo,
    "Улсын бүртгэлийн дугаар": "",
    "Албан тушаал": person ? "иргэн" : r.approverPosition || "Захирал",
    "Овог, нэр": person ? "" : shortName(r.approverLastName, r.approverFirstName),
    "Хаяг": r.address,
    "Утас": r.phone,
    "И-мэйл": r.email,
    "Төлөөлөгчийн нэр": `${r.repLastName} ${r.repFirstName}`.trim(),
    "Төлөөлөгчийн албан тушаал": r.repPosition,
    "Төлөөлөгчийн утас": r.repPhone,
    "Эхлэх огноо": dateText(now),
    "Дуусах огноо": dateText(sameDayNextYear),
    "Хугацаа": "12",
    "Лицензийн төлбөр эхлэх огноо": dateText(sameDayNextYear),
    "Компьютерийн тоо": String(items.reduce((sum, x) => sum + x.users, 0) || r.userCount),
    "Гэрээний нийт үнэ": "",
  };
  items.forEach((x, i) => {
    const n = i + 1;
    values[`Систем ${n}: нэр`] = x.name;
    values[`Систем ${n}: хэрэглэгч`] = String(x.users);
    values[`Систем ${n}: нэгж үнэ`] = "";
    values[`Систем ${n}: нийт үнэ`] = "";
    values[`Систем ${n}: улирал`] = known(x) ? mnt(periodTotal(x.item!, x.users, "QUARTER")) : "";
    values[`Систем ${n}: жил`] = known(x) ? mnt(periodTotal(x.item!, x.users, "YEAR")) : "";
  });
  if (items.length > 0 && items.every(known)) {
    values["Улирлын нийт дүн"] = mnt(items.reduce((s, x) => s + periodTotal(x.item!, x.users, "QUARTER"), 0));
    values["Жилийн нийт дүн"] = mnt(items.reduce((s, x) => s + periodTotal(x.item!, x.users, "YEAR"), 0));
  }
  return values;
}

/**
 * Defaults from a request, overlaid with what staff typed. The three "(үсгээр)" amounts follow the money
 * fields: a plain number is spelled out, an untouched value keeps its computed words, an empty one stays open.
 */
export function mergeContractValues(auto: Record<string, string>, edited: Record<string, string> | null): Record<string, string> {
  const merged: Record<string, string> = { ...auto, ...(edited ?? {}), __template: auto["__template"] ?? "renewal", __systems: auto["__systems"] ?? "0" };
  for (const key of Object.keys(merged)) if (isMoneyKey(key) && merged[key]) merged[key] = formatMoney(merged[key]);
  // Amounts with an "(үсгээр)" line: a plain number is spelled out.
  for (const [base, words] of Object.entries(WORDS_OF)) {
    const v = (merged[base] ?? "").trim();
    merged[words] = /^\d[\d\s]*$/.test(v) ? mnWords(Number(v.replace(/\s+/g, ""))) : "";
  }
  const autoWords: string[] = auto["__words"] ? JSON.parse(auto["__words"]) : [];
  const words = MONEY_KEYS.map((key, i) => {
    const v = (merged[key] ?? "").trim();
    if (/^\d[\d\s]*$/.test(v)) return mnWords(Number(v.replace(/\s+/g, "")));
    return v && v === auto[key] ? (autoWords[i] ?? "") : "";
  });
  merged["__words"] = JSON.stringify(words);
  return merged;
}

/** A table cell's paragraph holding one yellow [placeholder] run (cleared of other runs). */
function cellWith(cell: string, text: string, highlight: boolean) {
  const run = `<w:r><w:rPr>${highlight ? '<w:highlight w:val="yellow"/>' : ""}</w:rPr><w:t xml:space="preserve">${xmlEscape(text)}</w:t></w:r>`;
  return cell.replace(/<w:r(?: [^>]*)?>[\s\S]*?<\/w:r>/g, "").replace(/<\/w:p>/, `${run}</w:p>`);
}

/**
 * The price tables of the new-contract template: one row per chosen system, cells as "Систем n: …" placeholders, and the
 * total rows as placeholders too. The sample rows of the template (package and role breakdowns) are dropped.
 */
function expandPriceTables(xml: string, n: number): string {
  let index = 0;
  return xml.replace(/<w:tbl>[\s\S]*?<\/w:tbl>/g, (tbl) => {
    const table = index++;
    if (table > 1 || n < 1) return tbl;
    const rows = [...tbl.matchAll(/<w:tr[ >][\s\S]*?<\/w:tr>/g)].map((m) => m[0]);
    const head = tbl.slice(0, tbl.indexOf(rows[0]));
    const tail = tbl.slice(tbl.lastIndexOf("</w:tr>") + "</w:tr>".length);
    const withCells = (row: string, texts: (string | null)[], hl: boolean[]) => {
      let i = 0;
      return row.replace(/<w:tc>[\s\S]*?<\/w:tc>/g, (cell) => {
        const t = texts[i];
        const h = hl[i] ?? false;
        i++;
        return t == null ? cell : cellWith(cell, t, h);
      });
    };
    const ph = (k: string) => `[${k}]`;
    const sys = (fn: (s: number) => (string | null)[], hl: boolean[], template: string) =>
      Array.from({ length: n }, (_, i) => withCells(template, fn(i + 1), hl)).join("");

    if (table === 0) {
      const body = sys((s) => [String(s), ph(`Систем ${s}: нэр`), ph(`Систем ${s}: хэрэглэгч`), ph(`Систем ${s}: нэгж үнэ`), ph(`Систем ${s}: нийт үнэ`)], [false, true, true, true, true], rows[1]);
      const total = withCells(rows[5], [null, ph("Гэрээний нийт үнэ")], [false, true]);
      return head + rows[0] + body + rows[4] + total + rows[6] + tail;
    }
    const body = sys((s) => [String(s), ph(`Систем ${s}: нэр`), ph(`Систем ${s}: хэрэглэгч`), ph(`Систем ${s}: улирал`), ph(`Систем ${s}: жил`)], [false, true, true, true, true], rows[1]);
    const extra = withCells(rows[2], [String(n + 1)], [false]);
    const total = withCells(rows[3], [null, ph("Улирлын нийт дүн"), ph("Жилийн нийт дүн")], [false, true, true]);
    return head + rows[0] + body + extra + total + tail;
  });
}

/** Placeholders that are filled from another value (spelled-out amounts) and not typed in themselves. */
const AUTO_KEYS = new Set(Object.values(WORDS_OF));

const templateOf = (values: Record<string, string>): TemplateKind => (values["__template"] === "new" ? "new" : "renewal");

async function filledXml(values: Record<string, string>, mark = false, images: ContractImages = {}) {
  const kind = templateOf(values);
  const zip = await JSZip.loadAsync(await readFile(TEMPLATES[kind]));
  const file = zip.file("word/document.xml");
  if (!file) throw new Error("contract template has no document.xml");
  let xml = await file.async("string");
  if (kind === "new") xml = expandPriceTables(xml, Number(values["__systems"] ?? 0));

  const words: string[] = values["__words"] ? (JSON.parse(values["__words"]) as string[]) : [];
  let wordIndex = 0;
  const out = xml.replace(/<w:r(?: [^>]*)?>((?:(?!<\/w:r>)[\s\S])*?)<w:t(?: [^>]*)?>\[([^\]]+)\]<\/w:t><\/w:r>/g, (run, props: string, key: string) => {
    const isWords = key === "үсгээр";
    const wi = isWords ? wordIndex++ : -1;
    const value = isWords ? words[wi] : values[key];
    if (mark) {
      const k = isWords ? `__w${wi}` : key;
      const auto = isWords || AUTO_KEYS.has(key);
      return `<w:r>${props.replace(/<w:highlight [^>]*\/>/, "")}<w:t xml:space="preserve">${M.start}${xmlEscape(k)}${M.sep}${xmlEscape(value ?? "")}${M.sep}${xmlEscape(auto ? "" : key)}${M.end}</w:t></w:r>`;
    }
    if (!value) return run;
    const clean = props.replace(/<w:highlight [^>]*\/>/, "");
    return `<w:r>${clean}<w:t xml:space="preserve">${xmlEscape(value)}</w:t></w:r>`;
  });

  return { zip, out: await withPictures(zip, out, images, kind) };
}

/**
 * Adds the logo above the title and the signature and stamp under the contractor's "Гарын үсэг" and "Тамга" lines,
 * each in a paragraph of its own. Nothing is placed over existing text.
 */
async function withPictures(zip: JSZip, xml: string, images: ContractImages, kind: TemplateKind): Promise<string> {
  const kinds = (Object.keys(images) as (keyof ContractImages)[]).filter((k) => images[k]);
  if (kinds.length === 0) return xml;
  const pictureKinds = kinds;

  const relsPath = "word/_rels/document.xml.rels";
  let rels = await zip.file(relsPath)!.async("string");
  const rid: Record<string, string> = {};
  pictureKinds.forEach((pic, i) => {
    rid[pic] = `rIdPic${i + 1}`;
    zip.file(`word/media/contract-${pic}.png`, images[pic]!.png);
    rels = rels.replace("</Relationships>", `<Relationship Id="rIdPic${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/contract-${pic}.png"/></Relationships>`);
  });
  zip.file(relsPath, rels);
  const typesPath = "[Content_Types].xml";
  const types = await zip.file(typesPath)!.async("string");
  if (!/Extension="png"/i.test(types)) zip.file(typesPath, types.replace(/(<Types[^>]*>)/, '$1<Default Extension="png" ContentType="image/png"/>'));

  const para = (kind: keyof ContractImages, n: number, align: "left" | "center") => pictureParagraph(kind, images[kind]!, rid[kind], 9000 + n, align);
  const textOf = (p: string) => [...p.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((t) => t[1]).join("");
  const after = (doc: string, from: number, match: (text: string) => boolean, insert: string) => {
    for (const m of doc.slice(from).matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)) {
      if (match(textOf(m[0]))) {
        const end = from + m.index! + m[0].length;
        return { doc: doc.slice(0, end) + insert + doc.slice(end), end: end + insert.length };
      }
    }
    return { doc, end: from };
  };

  let out = xml;
  if (images.logo) out = out.replace(/(<w:body>)/, `$1${para("logo", 1, "center")}`);
  if (kind === "new") {
    // The licence contract signs with "Тамга / гарын үсэг": the contractor's is the last of them, so the signature and the stamp go under it.
    const marks = [...out.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)].filter((m) => textOf(m[0]).trim().startsWith("Тамга / гарын үсэг"));
    const last = marks[marks.length - 1];
    if (last) {
      const end = last.index! + last[0].length;
      const pics = (images.signature ? para("signature", 2, "left") : "") + (images.stamp ? para("stamp", 3, "left") : "");
      out = out.slice(0, end) + pics + out.slice(end);
    }
    return out;
  }
  // The first "Гарын үсэг:" and the "Тамга" after it belong to the contractor (its cell comes first in the table).
  let pos = out.indexOf("Гарын үсэг:") >= 0 ? 0 : -1;
  if (pos >= 0 && images.signature) {
    const r = after(out, 0, (t) => t.startsWith("Гарын үсэг:"), para("signature", 2, "left"));
    out = r.doc;
    pos = r.end;
  }
  if (images.stamp) {
    const start = pos >= 0 ? pos : 0;
    out = after(out, start, (t) => t.trim() === "Тамга", para("stamp", 3, "left")).doc;
  }
  return out;
}

/** Fills the template: one `[placeholder]` run at a time, dropping its yellow highlight when it got a value. */
export async function buildContractDocx(values: Record<string, string>, images: ContractImages = {}): Promise<Buffer> {
  const { zip, out } = await filledXml(values, false, images);
  zip.file("word/document.xml", out);
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

/** A read-only HTML preview of the filled contract, rendered from the document's own styles; open fields are yellow. */
export async function contractPreviewHtml(values: Record<string, string>, images: ContractImages = {}): Promise<{ html: string; open: string[]; page: { width: number; top: number; right: number; bottom: number; left: number } }> {
  const { zip, out } = await filledXml(values, true, images);
  const ctx = previewContext((await zip.file("word/styles.xml")?.async("string")) ?? "", (await zip.file("word/numbering.xml")?.async("string")) ?? "");
  return renderBody(ctx, out.match(/<w:body>([\s\S]*)<\/w:body>/)?.[1] ?? "");
}

/** Request → request-derived defaults and the contract values, ready for preview/download/send. */
export async function contractFor(id: string, edited: Record<string, string> | null) {
  const request = await db.contractRequest.findUnique({ where: { id } });
  if (!request) return null;
  // Without edits in hand, the saved draft (if any) is what staff last prepared.
  edited ??= (await savedDraft([id])).get(id) ?? null;
  const { content } = await loadAllContent();
  const auto = contractValues(request, content[request.locale === "en" ? "en" : "mn"].products.items);
  return { request, auto, values: mergeContractValues(auto, edited), images: await loadContractImages() };
}

/** "Гэрээ №Г-12 - Тест ХХК": the file name (no extension) and email subject share it. */
export function contractTitle(values: Record<string, string>, fallbackName: string) {
  const no = (values["Гэрээний дугаар"] ?? "").trim();
  const org = (values["Байгууллагын нэр"] ?? "").trim() || fallbackName;
  return `Гэрээ${no ? ` №${no}` : ""} - ${org}`.replace(/[\\/:*?"<>|\r\n]/g, "_").slice(0, 120);
}

/** Saved drafts of contract requests, by request id (only string values are trusted). */
export async function savedDraft(ids: string[]): Promise<Map<string, Record<string, string>>> {
  const rows = ids.length ? await db.contractDraft.findMany({ where: { requestId: { in: ids } } }) : [];
  return new Map(
    rows.map((r) => [
      r.requestId,
      Object.fromEntries(Object.entries((r.values ?? {}) as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === "string")),
    ]),
  );
}
