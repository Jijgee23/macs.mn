"use client";

import { useActionState } from "react";
import { Send } from "lucide-react";
import { replyToRequest, type FormState } from "@/app/admin/actions";
import { adminButton, adminInput } from "./styles";

/** Compose an email reply to the sender of a request; sending also marks the request as contacted. */
export function ReplyForm({ kind, id, to, defaultSubject }: { kind: "quote" | "contact" | "contract"; id: string; to: string | null; defaultSubject: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(replyToRequest, {});

  if (!to) {
    return <p className="rounded-xl border border-line bg-soft p-4 text-sm text-muted">Илгээгч имэйл үлдээгээгүй тул имэйлээр хариу бичих боломжгүй.</p>;
  }

  return (
    <form action={action} className="space-y-3 rounded-xl border border-line p-4">
      <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">Имэйлээр хариу бичих</h3>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <p className="text-sm">
        <span className="text-muted">Хэнд: </span>
        {to}
      </p>
      <label className="block text-sm font-medium">
        Гарчиг
        <input name="subject" defaultValue={defaultSubject} required maxLength={200} className={`${adminInput} mt-1`} />
      </label>
      <label className="block text-sm font-medium">
        Хариу
        <textarea name="body" required rows={5} maxLength={8000} placeholder="Сайн байна уу…" className={`${adminInput} mt-1 field-sizing-content`} />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={`${adminButton} inline-flex items-center gap-2`}>
          <Send className="size-4" aria-hidden />
          {pending ? "Илгээж байна…" : "Илгээх"}
        </button>
        {state.ok && <span className="text-sm text-ok" role="status">Илгээлээ. Тэмдэглэлд бүртгэгдлээ.</span>}
        {state.error && <span className="text-sm text-brand" role="alert">{state.error}</span>}
      </div>
    </form>
  );
}
