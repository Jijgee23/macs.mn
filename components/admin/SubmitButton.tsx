"use client";

import { useFormStatus } from "react-dom";
import { adminButton } from "./styles";

/** Submit button that shows progress while its form's Server Action runs. */
export function SubmitButton({ children = "Хадгалах", pending: pendingLabel = "Хадгалж байна…" }: { children?: string; pending?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={adminButton}>
      {pending ? pendingLabel : children}
    </button>
  );
}
