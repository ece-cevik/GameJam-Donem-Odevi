"use client";
import { createContext, useActionState, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { CheckCircle2, AlertTriangle, Loader2 } from "lucide-react";
import { cx, inputCls } from "./ui";
import type { ActionResult } from "@/server/errors";

type Act = (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>;
const ErrCtx = createContext<Record<string, string[]> | undefined>(undefined);

/**
 * Genel form: sunucu eylemini çağırır, yükleniyor/başarı/hata durumlarını gösterir,
 * alan hatalarını ilgili alanlara dağıtır. Sunucu her durumda yeniden doğrular.
 */
export function ActionForm({ action, children, className, resetOnSuccess, successMessage }: { action: Act; children: ReactNode; className?: string; resetOnSuccess?: boolean; successMessage?: string }) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);
  return (
    <ErrCtx.Provider value={state && !state.ok ? state.fieldErrors : undefined}>
      <form ref={ref} action={formAction} className={cx("space-y-4", className)} noValidate>
        {children}
        <FormStatus state={state} successMessage={successMessage} />
      </form>
    </ErrCtx.Provider>
  );
}

function FormStatus({ state, successMessage }: { state: ActionResult | null; successMessage?: string }) {
  if (!state) return null;
  return (
    <div role="status" aria-live="polite" className={cx("flex items-start gap-2 rounded-none border px-3 py-2 text-sm", state.ok ? "border-ok/40 bg-ok/10 text-ok" : "border-danger/40 bg-danger/10 text-danger")}>
      {state.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> : <AlertTriangle className="mt-0.5 size-4 shrink-0" />}
      <span>{state.ok ? (state.message ?? successMessage ?? "Kaydedildi.") : state.error}</span>
    </div>
  );
}

export function Submit({ children, variant = "primary", className, name, value }: { children: ReactNode; variant?: "primary" | "secondary" | "danger"; className?: string; name?: string; value?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={pending}
      aria-busy={pending}
      className={cx(
        "inline-flex h-10 items-center justify-center gap-2 rounded-none px-4 text-sm font-medium transition disabled:opacity-60",
        variant === "primary" && "bg-brand text-white shadow-[0_8px_30px_-10px_var(--brand)] hover:brightness-110",
        variant === "secondary" && "glass hover:border-brand/60",
        variant === "danger" && "bg-danger text-white",
        className,
      )}
    >
      {pending && <Loader2 className="size-4 animate-spin" />} {children}
    </button>
  );
}

type FieldProps = {
  name: string;
  label: string;
  type?: string;
  required?: boolean;
  hint?: ReactNode;
  defaultValue?: string | number;
  placeholder?: string;
  as?: "input" | "textarea" | "select";
  options?: { value: string; label: string }[];
  accept?: string;
  min?: number | string;
  max?: number | string;
  step?: number | string;
  autoComplete?: string;
  maxLength?: number;
  rows?: number;
  className?: string;
  multiple?: boolean;
};

export function Field({ name, label, type = "text", required, hint, as = "input", options, className, ...rest }: FieldProps) {
  const id = useId();
  const errs = useContext(ErrCtx)?.[name];
  const describedBy = [hint ? `${id}-h` : "", errs ? `${id}-e` : ""].filter(Boolean).join(" ") || undefined;
  const common = { id, name, required, "aria-invalid": errs ? true : undefined, "aria-describedby": describedBy, className: cx(inputCls, type === "color" && "h-10 p-1", type === "file" && "file:mr-3 file:rounded-none file:border-0 file:bg-brand/15 file:px-3 file:py-1 file:text-brand") };
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label} {required && <span className="text-danger" aria-hidden>*</span>}
      </label>
      {as === "textarea" ? (
        <textarea {...common} rows={rest.rows ?? 4} defaultValue={rest.defaultValue} placeholder={rest.placeholder} maxLength={rest.maxLength} />
      ) : as === "select" ? (
        <select {...common} defaultValue={rest.defaultValue as string | undefined} multiple={rest.multiple}>
          {!rest.multiple && <option value="">Seçin…</option>}
          {options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      ) : (
        <input {...common} type={type} {...rest} />
      )}
      {hint && <p id={`${id}-h`} className="mt-1 text-xs text-muted">{hint}</p>}
      {errs && <p id={`${id}-e`} className="mt-1 text-xs text-danger">{errs.join(", ")}</p>}
    </div>
  );
}

/** Kritik işlemler için onay penceresi (tarayıcının bloklayan confirm() yerine erişilebilir <dialog>) */
export function ConfirmButton({ children, message, variant = "danger", className }: { children: ReactNode; message: string; variant?: "danger" | "primary" | "secondary"; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => { ref.current?.showModal(); setOpen(true); }} className={cx("inline-flex h-8 items-center gap-1 rounded-none px-3 text-sm font-medium", variant === "danger" ? "bg-danger/10 text-danger hover:bg-danger/20" : variant === "primary" ? "bg-brand text-white" : "glass", className)}>
        {children}
      </button>
      <button ref={btnRef} type="submit" hidden />
      <dialog ref={ref} onClose={() => setOpen(false)} className="glass m-auto w-[min(92vw,420px)] rounded-none p-6 text-fg">
        {open && (
          <>
            <h2 className="text-lg font-semibold">Emin misiniz?</h2>
            <p className="mt-2 text-sm text-muted">{message}</p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="h-9 rounded-none px-3 text-sm hover:bg-fg/5" onClick={() => ref.current?.close()} autoFocus>Vazgeç</button>
              <button type="button" className="h-9 rounded-none bg-danger px-3 text-sm font-medium text-white" onClick={() => { ref.current?.close(); btnRef.current?.click(); }}>Onayla</button>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
