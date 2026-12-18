"use client";

import clsx from "clsx";
import { Check, X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

export function Card({ className, children, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={clsx("glass rounded-[1.75rem]", className)} {...p}>
      {children}
    </div>
  );
}

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger"; size?: "sm" | "md" };
export function Button({ variant = "secondary", size = "md", className, ...p }: BtnProps) {
  return (
    <button
      {...p}
      className={clsx(
        "inline-flex items-center justify-center gap-2 rounded-full font-medium disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" ? "px-3.5 py-1.5 text-xs" : "px-5 py-2.5 text-sm",
        variant === "primary" && "btn-liquid text-white",
        variant === "secondary" && "border border-line bg-surface/80 text-ink backdrop-blur hover:bg-accentsoft hover:text-accent",
        variant === "ghost" && "text-muted hover:bg-accentsoft hover:text-accent",
        variant === "danger" && "border border-line bg-surface/80 text-danger hover:bg-dangersoft",
        className,
      )}
    />
  );
}

export function Badge({ tone = "neutral", children, className }: { tone?: "neutral" | "green" | "cyan" | "purple" | "amber" | "red" | "indigo"; children: ReactNode; className?: string }) {
  const t = {
    neutral: "bg-surface2 text-muted",
    green: "bg-holidaysoft text-holiday",
    cyan: "bg-clientsoft text-client",
    purple: "bg-companysoft text-company",
    amber: "bg-pendingsoft text-pending",
    red: "bg-dangersoft text-danger",
    indigo: "bg-accentsoft text-accent",
  }[tone];
  return <span className={clsx("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium", t, className)}>{children}</span>;
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={clsx("block space-y-1.5", className)}>
      <span className="block text-sm font-medium text-ink">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted">{hint}</span>}
    </label>
  );
}
const inputCls = "w-full rounded-full border border-line bg-surface/80 px-4 py-2.5 text-sm text-ink placeholder:text-muted backdrop-blur focus:border-accent focus:shadow-[0_0_0_4px_var(--accent-soft)]";
export const Input = (p: React.InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={clsx(inputCls, p.className)} />;
export const Select = (p: React.SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={clsx(inputCls, p.className)} />;
export const Textarea = (p: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={clsx(inputCls, "!rounded-3xl", p.className)} />;

export function NumberInput({ value, onChange, min = 0, max, step = 0.5, ...p }: { value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  return (
    <Input
      {...p}
      type="number"
      inputMode="decimal"
      min={min}
      max={max}
      step={step}
      value={Number.isFinite(value) ? value : 0}
      onChange={(e) => {
        const n = parseFloat(e.target.value);
        onChange(Number.isFinite(n) ? Math.max(min, max !== undefined ? Math.min(max, n) : n) : min);
      }}
    />
  );
}

export function Switch({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-1.5">
      <span>
        <span className="block text-sm font-medium text-ink">{label}</span>
        {description && <span className="block text-xs text-muted">{description}</span>}
      </span>
      <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
        className={clsx("relative mt-0.5 h-7 w-12 shrink-0 rounded-full", checked ? "btn-liquid" : "bg-line")}>
        <span className={clsx("absolute top-1 h-5 w-5 rounded-full bg-white shadow", checked ? "left-[26px]" : "left-1")} />
      </button>
    </label>
  );
}

export function Segmented<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; className?: string }) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div role="tablist" className={clsx("relative inline-grid auto-cols-fr grid-flow-col rounded-full bg-surface2/80 p-1 backdrop-blur", className)}>
      <span aria-hidden className="seg-thumb btn-liquid absolute inset-y-1 left-1 rounded-full"
        style={{ width: `calc((100% - 0.5rem) / ${options.length})`, transform: `translateX(${idx * 100}%)` }} />
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)}
          className={clsx("relative z-10 min-w-20 rounded-full px-4 py-1.5 text-sm font-medium", value === o.value ? "text-white" : "text-muted hover:text-ink")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()} aria-label={title}
      className={clsx("m-auto w-[calc(100%-2rem)] rounded-[2rem] border border-line bg-surface p-0 text-ink shadow-[var(--shadow-lg)]", wide ? "max-w-2xl" : "max-w-md")}>
      {open && (
        <div className="pop max-h-[85vh] overflow-y-auto p-5">
          <div className="mb-4 flex items-start justify-between gap-4">
            <h2 className="text-lg font-semibold">{title}</h2>
            <button onClick={onClose} aria-label="Close" className="rounded-full p-2 text-muted hover:bg-accentsoft hover:text-accent"><X size={18} /></button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

/* Toasts */
type Toast = { id: number; text: string; tone: "ok" | "error" };
const ToastCtx = createContext<(text: string, tone?: "ok" | "error") => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((text: string, tone: "ok" | "error" = "ok") => {
    const id = Date.now() + Math.random();
    setItems((s) => [...s, { id, text, tone }]);
    setTimeout(() => setItems((s) => s.filter((x) => x.id !== id)), 3800);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite" className="no-print fixed bottom-20 right-4 z-50 flex flex-col gap-2 md:bottom-4">
        {items.map((t) => (
          <div key={t.id} className="pop glass flex items-center gap-2 rounded-full px-5 py-3 text-sm shadow-[var(--shadow-lg)]">
            {t.tone === "ok" ? <Check size={16} className="text-holiday" /> : <X size={16} className="text-danger" />}
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx("skeleton", className)} />;
}

export function EmptyState({ icon, title, body, action }: { icon: ReactNode; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="glass flex flex-col items-center gap-2 rounded-[1.75rem] border-dashed px-6 py-12 text-center">
      <div className="rounded-full bg-accentsoft p-3 text-accent">{icon}</div>
      <h3 className="font-semibold">{title}</h3>
      <p className="max-w-sm text-sm text-muted">{body}</p>
      {action}
    </div>
  );
}

export function Tip({ text, children }: { text: string; children: ReactNode }) {
  return <span title={text} className="cursor-help underline decoration-dotted decoration-muted underline-offset-4">{children}</span>;
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-col items-center gap-3 text-center">
      <h1 className="text-gradient text-3xl font-semibold tracking-tight md:text-4xl">{title}</h1>
      {subtitle && <p className="max-w-xl text-sm text-muted">{subtitle}</p>}
      {actions && <div className="flex flex-wrap items-center justify-center gap-2">{actions}</div>}
    </div>
  );
}

export const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
