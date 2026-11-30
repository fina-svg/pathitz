"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useT } from "@/lib/i18n";

export function Btn({
  children,
  onClick,
  variant = "default",
  size,
  disabled,
  title,
  type = "button",
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "default" | "primary" | "ghost" | "danger";
  size?: "sm";
  disabled?: boolean;
  title?: string;
  type?: "button" | "submit";
}) {
  return (
    <button type={type} className={`b b-${variant}${size ? " b-sm" : ""}`} onClick={onClick} disabled={disabled} title={title}>
      {children}
    </button>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="fld">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function TextIn({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return <input className="in" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />;
}

/** Numeric input where an empty field means "unknown" (null), never 0. */
export function NumIn({ value, onChange, step = "any", min, placeholder = "—" }: { value: number | null; onChange: (v: number | null) => void; step?: string; min?: number; placeholder?: string }) {
  const [txt, setTxt] = useState(value == null ? "" : String(value));
  useEffect(() => {
    const parsed = txt.trim() === "" ? null : Number(txt.replace(",", "."));
    if (parsed !== value) setTxt(value == null ? "" : String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <input
      className="in num"
      inputMode="decimal"
      value={txt}
      step={step}
      min={min}
      placeholder={placeholder}
      onChange={(e) => {
        setTxt(e.target.value);
        const s = e.target.value.trim().replace(",", ".");
        if (s === "") onChange(null);
        else if (Number.isFinite(Number(s))) onChange(Number(s));
      }}
    />
  );
}

export function Sel<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <select className="in" value={value} onChange={(e) => onChange(e.target.value as T)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Status({ s }: { s: string }) {
  const t = useT();
  const icon = s === "compliant" || s === "pass" ? "✓" : s === "non_compliant" || s === "fail" ? "✕" : s === "na" || s === "empty" ? "–" : "!";
  return (
    <span className={`st st-${s}`}>
      {icon} {t("status." + s)}
    </span>
  );
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={"modal" + (wide ? " wide" : "")} role="dialog" aria-modal="true" aria-label={title}>
        <header>
          <h3>{title}</h3>
          <button className="x" onClick={onClose} aria-label="close">
            ×
          </button>
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2">
        <path d="M3 17h18M3 17V9M21 17V9M7 13h2M11 13h2M15 13h2" />
      </svg>
      <h4>{title}</h4>
      {children}
    </div>
  );
}

export function Card({ title, actions, children, className }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={"card2 " + (className ?? "")}>
      {(title || actions) && (
        <header>
          {title && <h3>{title}</h3>}
          <div className="acts">{actions}</div>
        </header>
      )}
      {children}
    </section>
  );
}

export function useToast() {
  const [msg, setMsg] = useState<{ text: string; kind: "ok" | "err" } | null>(null);
  useEffect(() => {
    if (!msg) return;
    const id = setTimeout(() => setMsg(null), 3500);
    return () => clearTimeout(id);
  }, [msg]);
  const node = msg ? <div className={"toast " + msg.kind}>{msg.text}</div> : null;
  return { toast: (text: string, kind: "ok" | "err" = "ok") => setMsg({ text, kind }), node };
}
