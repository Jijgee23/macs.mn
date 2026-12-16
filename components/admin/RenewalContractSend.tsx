"use client";

import { useActionState, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Mail } from "lucide-react";
import { sendRenewalContract, type FormState } from "@/app/admin/actions";
import { ContractFormSheet, type RenewalFormData } from "@/components/admin/ContractFormSheet";
import type { ContractTemplateSettings } from "@/lib/contract-template";
import { adminButton } from "@/components/admin/styles";

/** Shrinks fixed-width content (the A4 sheet) to fit its container, so it shows whole with no scrolling. */
function FitToWidth({ children }: { children: ReactNode }) {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ scale: number; left: number; height: number } | null>(null);

  useLayoutEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;
    const measure = () => {
      const available = outer.clientWidth;
      const width = inner.offsetWidth;
      const height = inner.offsetHeight;
      if (!available || !width) return;
      const scale = Math.min(1, available / width);
      setFit({ scale, left: (available - width * scale) / 2, height: height * scale });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(outer);
    observer.observe(inner);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={outerRef} className="relative w-full overflow-hidden" style={{ height: fit?.height }}>
      <div
        ref={innerRef}
        className="absolute top-0 w-fit origin-top-left"
        style={{ left: fit?.left ?? 0, transform: `scale(${fit?.scale ?? 1})`, visibility: fit ? "visible" : "hidden" }}
      >
        {children}
      </div>
    </div>
  );
}

export function RenewalContractSend({ id, request, settings }: { id: string; request: RenewalFormData; settings: ContractTemplateSettings }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(sendRenewalContract, {} as FormState);

  return (
    <section className="rounded-xl border border-brand-line bg-brand-soft p-4">
      <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 text-left">
        <span>
          <span className="block text-sm font-semibold">Гэрээний маягт илгээх</span>
          <span className="mt-1 block text-xs leading-5 text-muted">Илгээхээс өмнө A4 маягт болон хүсэлтийн мэдээллийг шалгана.</span>
        </span>
        <ChevronDown aria-hidden className={`size-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="mt-4 border-t border-brand-line pt-4">
          <p className="mb-3 text-sm font-medium">Энэ маягтыг <span className="font-bold">{request.email}</span> хаяг руу илгээх гэж байна.</p>
          <div className="rounded-xl border border-line bg-soft p-3 sm:p-5">
            <FitToWidth>
              <ContractFormSheet settings={settings} request={request} />
            </FitToWidth>
          </div>
          <form action={action} className="mt-4 flex flex-wrap items-center gap-3">
            <input type="hidden" name="id" value={id} />
            <button disabled={pending} className={`${adminButton} inline-flex items-center gap-2`}>
              <Mail className="size-4" />{pending ? "Илгээж байна…" : "Энэ маягтыг и-мэйлээр илгээх"}
            </button>
            {state.ok && <span className="text-sm text-ok" role="status">Маягтыг и-мэйлээр илгээлээ.</span>}
            {state.error && <span className="text-sm text-brand" role="alert">{state.error}</span>}
          </form>
        </div>
      )}
    </section>
  );
}
