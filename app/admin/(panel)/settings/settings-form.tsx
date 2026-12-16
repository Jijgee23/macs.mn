"use client";

import { useActionState, useState } from "react";
import { ImagePlus, LoaderCircle } from "lucide-react";
import { saveContractTemplate, type FormState } from "../../actions";
import { adminButton, adminCard, adminInput } from "@/components/admin/styles";
import { uploadImage } from "@/components/admin/upload";
import type { ContractTemplateSettings } from "@/lib/contract-template";

export function ContractTemplateSettingsForm({ initial }: { initial: ContractTemplateSettings }) {
  const [state, action, pending] = useActionState(saveContractTemplate, {} as FormState);
  const [media, setMedia] = useState({ logoUrl: initial.logoUrl, stampUrl: initial.stampUrl, signatureUrl: initial.signatureUrl });

  return (
    <form action={action} className={`${adminCard} h-fit space-y-5`}>
      <div>
        <h2 className="font-semibold">Гэрээний маягтын мэдээлэл</h2>
        <p className="mt-1 text-xs leading-5 text-muted">Энд хадгалсан мэдээлэл A4 урьдчилан харах хэсэг болон сунгалтын имэйлд ашиглагдана.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Компанийн нэр" name="companyName" required defaultValue={initial.companyName} />
        <Field label="Регистрийн дугаар" name="registrationNo" defaultValue={initial.registrationNo} />
        <Field label="Утас" name="phone" defaultValue={initial.phone} />
        <Field label="И-мэйл" name="email" type="email" defaultValue={initial.email} />
        <Field label="Захирлын нэр" name="directorName" defaultValue={initial.directorName} />
        <Field label="Хаяг" name="address" defaultValue={initial.address} />
      </div>
      <div className="space-y-3 border-t border-line pt-4">
        <p className="text-sm font-semibold">Маягтад хэвлэх зураг</p>
        <UploadField label="Компанийн лого" name="logoUrl" value={media.logoUrl} onChange={(logoUrl) => setMedia((current) => ({ ...current, logoUrl }))} />
        <UploadField label="Тамга" name="stampUrl" value={media.stampUrl} onChange={(stampUrl) => setMedia((current) => ({ ...current, stampUrl }))} />
        <UploadField label="Захирлын гарын үсэг" name="signatureUrl" value={media.signatureUrl} onChange={(signatureUrl) => setMedia((current) => ({ ...current, signatureUrl }))} />
      </div>
      {state.error && <p className="text-sm text-brand" role="alert">{state.error}</p>}
      {state.ok && <p className="text-sm text-ok" role="status">Тохиргоо хадгалагдлаа.</p>}
      <button disabled={pending} className={adminButton}>{pending ? "Хадгалж байна…" : "Тохиргоо хадгалах"}</button>
    </form>
  );
}

function Field({ label, name, defaultValue, type = "text", required = false }: { label: string; name: string; defaultValue: string; type?: string; required?: boolean }) {
  return (
    <label className="block text-sm font-medium">
      {label}
      <input name={name} type={type} required={required} defaultValue={defaultValue} className={`mt-1 ${adminInput}`} />
    </label>
  );
}

function UploadField({ label, name, value, onChange }: { label: string; name: string; value: string; onChange: (url: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onFile(file?: File) {
    if (!file) return;
    setError("");
    setBusy(true);
    try {
      onChange((await uploadImage(file, 1000)).url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Зураг оруулж чадсангүй");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line p-3">
      {value ? <img src={value} alt="" className="size-12 rounded-lg border border-line bg-white object-contain p-1" /> : <span className="flex size-12 items-center justify-center rounded-lg bg-soft text-muted"><ImagePlus className="size-5" /></span>}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-muted">PNG, JPG эсвэл WebP</p>
        {error && <p className="mt-1 text-xs text-brand" role="alert">{error}</p>}
      </div>
      <input type="hidden" name={name} value={value} />
      <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line px-3 py-2 text-xs font-semibold hover:bg-soft">
        {busy && <LoaderCircle className="size-3.5 animate-spin" />}{value ? "Солих" : "Зураг сонгох"}
        <input className="sr-only" type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={(event) => { void onFile(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} />
      </label>
      {value && <button type="button" className="px-1 text-xs text-muted hover:text-brand" onClick={() => onChange("")}>Арилгах</button>}
    </div>
  );
}
