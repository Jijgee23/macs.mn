"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Download, Eye, FileText, Mail, RotateCcw, Save } from "lucide-react";
import { previewContractDoc, saveContractDraft, sendContractDoc } from "@/app/admin/actions";
import { CONTRACT_DOC_FIELDS, CONTRACT_DOC_GROUPS, docQuery, endOfTerm } from "@/lib/contract-doc-fields";
import { formatMoney, MONEY_KEYS } from "@/lib/money";
import { mnWords } from "@/lib/mn-words";
import { periodTotal, type Priced } from "@/lib/pricing";
import { adminButton } from "@/components/admin/styles";

const inputClass = "mt-1 w-full rounded-lg border border-line bg-surface px-3 py-1.5 text-sm";
const ghostButton = "inline-flex items-center gap-2 rounded-lg border border-line px-4 py-2 text-sm font-semibold hover:border-line-strong disabled:opacity-50";

const MONEY = MONEY_KEYS;
const mnt = (n: number) => n.toLocaleString("en-US").replace(/,/g, " ");

/** Fill in what the request could not supply, preview the Word contract, then download it or email it to the applicant. */
export function ContractDocPanel({ id, email, defaults, saved, pricing }: { id: string; email: string; defaults: Record<string, string>; saved: Record<string, string> | null; pricing: Priced | null }) {
  // A saved draft wins over the request's own defaults, field by field.
  const [values, setValues] = useState<Record<string, string>>(() => ({ ...defaults, ...(saved ?? {}) }));
  const [hasDraft, setHasDraft] = useState(!!saved);
  const [preview, setPreview] = useState<{ html: string; open: string[] } | null>(null);
  const [note, setNote] = useState("");
  const [force, setForce] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const sheet = useRef<HTMLDivElement>(null);
  // The preview is editable, so React must not rewrite its HTML on later renders (that duplicated or reverted typed text):
  // it is written once per preview, here, and edited in place afterwards.
  const previewHtml = preview?.html;
  useEffect(() => {
    if (sheet.current && previewHtml != null) sheet.current.innerHTML = previewHtml;
  }, [previewHtml]);

  const change = (key: string, value: string) => {
    setValues((v) => {
      const nextValues = { ...v, [key]: value };
      if (key === "Хугацаа" || key === "Эхлэх огноо") {
        const end = endOfTerm(nextValues["Эхлэх огноо"] ?? "", nextValues["Хугацаа"] ?? "");
        if (end) nextValues["Дуусах огноо"] = end;
      }
      return nextValues;
    });
    setPreview(null);
    setForce(false);
    setMessage(null);
  };
  /** Sets every preview span of `key` (except the one being typed in) and the form value. */
  const paint = (key: string, text: string, except?: Element | null) =>
    sheet.current?.querySelectorAll<HTMLElement>(`[data-key="${CSS.escape(key)}"]`).forEach((el) => {
      if (el !== except && el.textContent !== text) el.textContent = text;
    });
  const openFields = () =>
    [...(sheet.current?.querySelectorAll<HTMLElement>("[data-ph]") ?? [])].filter((el) => !(el.textContent ?? "").trim()).map((el) => el.dataset.ph!);

  /** Typing in the preview: the form values follow, a user count re-prices a single-system contract, amounts re-spell their words. */
  const onSheetInput = (ev: React.FormEvent<HTMLDivElement>) => {
    const el = (ev.target as HTMLElement).closest<HTMLElement>("[data-key]");
    if (!el?.dataset.key) return;
    let typed = (el.textContent ?? "").replace(/\s*\n\s*/g, " ");
    if (MONEY.includes(el.dataset.key)) {
      // Amounts group their thousands as you type; the caret stays at the end.
      const grouped = formatMoney(typed);
      if (grouped !== typed) {
        typed = grouped;
        el.textContent = grouped;
        const range = document.createRange();
        range.selectNodeContents(el);
        range.collapse(false);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
      }
    }
    const next: Record<string, string> = { [el.dataset.key]: typed };
    if (el.dataset.key === "Хугацаа" || el.dataset.key === "Эхлэх огноо") {
      // The end date follows the start date and the term in months.
      const end = endOfTerm(next["Эхлэх огноо"] ?? values["Эхлэх огноо"] ?? "", next["Хугацаа"] ?? values["Хугацаа"] ?? "");
      if (end) {
        next["Дуусах огноо"] = end;
        paint("Дуусах огноо", end);
      }
    }
    if (el.dataset.key === "Хэрэглэгчийн тоо" && pricing && /^\d{1,6}$/.test(next["Хэрэглэгчийн тоо"].trim())) {
      const users = Number(next["Хэрэглэгчийн тоо"]);
      next["Нэг хэрэглэгчийн төлбөр"] = mnt(periodTotal(pricing, 1, "QUARTER"));
      next["Улирлын дүн"] = mnt(periodTotal(pricing, users, "QUARTER"));
      next["Жилийн дүн"] = mnt(periodTotal(pricing, users, "YEAR"));
    }
    for (const [key, text] of Object.entries(next)) paint(key, text, key === el.dataset.key ? el : null);
    MONEY.forEach((key, i) => {
      const v = formatMoney(next[key] ?? values[key] ?? "").trim();
      if (key in next) paint(`__w${i}`, /^\d[\d\s]*$/.test(v) ? mnWords(Number(v.replace(/\s+/g, ""))) : "");
    });
    setValues((v) => ({ ...v, ...next }));
    setMessage(null);
    setPreview((p) => (p ? { ...p, open: openFields() } : p));
  };

  const runPreview = () =>
    start(async () => {
      const res = await previewContractDoc(id, values);
      if (res.html) setPreview({ html: res.html, open: res.open ?? [] });
      else setMessage({ ok: false, text: res.error ?? "Харуулж чадсангүй" });
    });
  const ready = !!preview && preview.open.length === 0;
  const save = () =>
    start(async () => {
      const res = await saveContractDraft(id, values);
      if (res.ok) setHasDraft(true);
      setMessage(res.ok ? { ok: true, text: "Гэрээний мэдээлэл хадгалагдлаа. Дараа нээхэд энэ утгууд гарна." } : { ok: false, text: res.error ?? "Хадгалж чадсангүй" });
    });
  const reset = () => {
    if (!window.confirm("Хадгалсан болон гараар бичсэн утгыг арилгаж, хүсэлтийн анхны утга руу буцаах уу? (Хадгалахад л баазад шинэчлэгдэнэ.)")) return;
    setValues(defaults);
    setPreview(null);
    setMessage(null);
  };
  const send = () => {
    if (!window.confirm(`Гэрээг ${email} хаяг руу илгээх үү?`)) return;
    start(async () => {
      const res = await sendContractDoc(id, values, note);
      setMessage(res.ok ? { ok: true, text: `Гэрээг ${email} хаяг руу илгээлээ.` } : { ok: false, text: res.error ?? "Илгээж чадсангүй" });
    });
  };
  const download = `/admin/contract-docx/${id}?${docQuery(values)}`;

  return (
    <section className="rounded-xl border border-brand-line bg-brand-soft p-4">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <FileText className="size-4" aria-hidden /> Гэрээ бэлтгэх
      </p>
      <p className="mt-1 text-xs leading-5 text-muted">Хүсэлтээс бөглөгдсөн мэдээллийг шалгаж, дутууг нөхөөд урьдчилан харна. Дараа нь татах эсвэл имэйлээр илгээнэ.</p>

      {(["contract", "client", "money"] as const).map((group) => (
        <fieldset key={group} className="mt-3">
          <legend className="text-xs font-bold">{CONTRACT_DOC_GROUPS[group]}</legend>
          <div className="mt-1 grid gap-x-3 gap-y-2 sm:grid-cols-2">
            {CONTRACT_DOC_FIELDS.filter((f) => f.group === group).map((f) => {
              const empty = !(values[f.key] ?? "").trim();
              return (
                <label key={f.key} className={`block text-xs font-medium ${f.wide ? "sm:col-span-2" : ""}`}>
                  {f.label}
                  <input
                    value={values[f.key] ?? ""}
                    onChange={(ev) => change(f.key, MONEY.includes(f.key) ? formatMoney(ev.target.value) : ev.target.value)}
                    inputMode={MONEY.includes(f.key) ? "numeric" : undefined}
                    className={`${inputClass} ${empty ? "border-yellow-400 bg-yellow-50" : ""}`}
                  />
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" onClick={runPreview} disabled={pending} className={ghostButton}>
          <Eye className="size-4" aria-hidden /> {pending && !preview ? "Бэлтгэж байна…" : "Урьдчилан харах"}
        </button>
        <button type="button" onClick={save} disabled={pending} className={ghostButton}>
          <Save className="size-4" aria-hidden /> Хадгалах
        </button>
        <a href={download} download className={ghostButton}>
          <Download className="size-4" aria-hidden /> Татах (.docx)
        </a>
        <button type="button" onClick={reset} className="inline-flex items-center gap-1.5 px-2 py-2 text-xs text-muted hover:text-brand">
          <RotateCcw className="size-3.5" aria-hidden /> Анхны утга
        </button>
        {hasDraft && <span className="text-xs text-muted">Хадгалсан мэдээлэл ачаалагдсан</span>}
      </div>

      {preview && (
        <div className="mt-4">
          {ready ? (
            <p className="mb-2 rounded-lg bg-green-50 px-3 py-2 text-xs text-green-900">Гэрээ бэлэн боллоо — бүх талбар бөглөгдсөн. Илгээж болно.</p>
          ) : (
            <p className="mb-2 rounded-lg bg-yellow-50 px-3 py-2 text-xs text-yellow-900">
              Бөглөгдөөгүй (шараар тэмдэглэсэн): {preview.open.join(", ")}. Дээрх талбарт нөхөөд дахин урьдчилан харна уу. Бэлэн болтол илгээх товч идэвхгүй.
            </p>
          )}
          <div className="max-h-[70vh] overflow-auto rounded-xl border border-line bg-soft p-3 sm:p-5">
            <p className="mx-auto mb-2 max-w-[794px] text-xs text-muted">Шар болон тасархай хүрээтэй хэсэг дээр дарж шууд засна (програм, хэрэглэгчийн тоо, дүн, огноо гэх мэт).</p>
            <div
              ref={sheet}
              onInput={onSheetInput}
              onBlur={(ev) => {
                const el = (ev.target as HTMLElement).closest<HTMLElement>("[data-key]");
                const key = el?.dataset.key;
                if (!el || !key || !MONEY.includes(key)) return;
                const text = formatMoney(el.textContent ?? "");
                if (text !== el.textContent) {
                  paint(key, text);
                  setValues((v) => ({ ...v, [key]: text }));
                }
              }}
              className="mx-auto max-w-[794px] [&_[data-key]]:rounded-sm [&_[data-key]]:bg-yellow-100 [&_[data-key]]:outline-1 [&_[data-key]]:outline-dashed [&_[data-key]]:outline-yellow-500 [&_[data-key]:empty]:inline-block [&_[data-key]:empty]:min-w-16 [&_[data-key]:empty]:bg-yellow-300 [&_[data-key]:empty]:before:content-['………………'] [&_[data-key]:empty]:before:text-black/40 [&_[data-key]:focus]:bg-yellow-200 [&_[data-key]:focus]:outline-solid [&_[data-auto]]:bg-transparent [&_[data-auto]]:outline-0 bg-white p-8 text-[13px] leading-[1.45] text-black shadow-card sm:p-12"
              style={{ fontFamily: '"Times New Roman", Times, serif' }}
            />
          </div>
          <label className="mt-3 block text-xs font-medium">
            Имэйлд нэмэх тэмдэглэл (заавал биш)
            <textarea value={note} onChange={(ev) => setNote(ev.target.value)} rows={2} maxLength={1000} className={inputClass} />
          </label>
          {!ready && (
            <label className="mt-3 flex items-center gap-2 text-xs">
              <input type="checkbox" checked={force} onChange={(ev) => setForce(ev.target.checked)} />
              Дутуу байсан ч илгээнэ (хүлээн авагч Word дээр нөхнө)
            </label>
          )}
          <button type="button" onClick={send} disabled={pending || (!ready && !force)} className={`${adminButton} mt-3 inline-flex items-center gap-2`}>
            <Mail className="size-4" aria-hidden /> {pending ? "Илгээж байна…" : `${email} руу илгээх`}
          </button>
        </div>
      )}
      {message && (
        <p className={`mt-3 text-sm ${message.ok ? "text-ok" : "text-brand"}`} role={message.ok ? "status" : "alert"}>
          {message.text}
        </p>
      )}
    </section>
  );
}
