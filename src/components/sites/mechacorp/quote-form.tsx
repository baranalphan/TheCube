"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent } from "react";
import type { ProductConfig } from "./engine/config";

type Field = "name" | "email" | "phone" | "city" | "quantity" | "message";
type FieldErrors = Partial<Record<Field, string>>;

type Status =
  | { step: "editing" }
  | { step: "sending" }
  | { step: "sent"; delivered: boolean }
  | { step: "error"; message: string };

interface QuoteFormProps {
  open: boolean;
  product: ProductConfig | null;
  products: ProductConfig[];
  index: number;
  onProduct(index: number): void;
  finish: number;
  onFinish(index: number): void;
  onClose(): void;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validate(data: FormData): FieldErrors {
  const errors: FieldErrors = {};
  if (!String(data.get("name") ?? "").trim()) errors.name = "Please enter your name.";
  if (!EMAIL.test(String(data.get("email") ?? "").trim())) errors.email = "Please enter a valid email address.";
  const q = Number(data.get("quantity"));
  if (!Number.isInteger(q) || q < 1 || q > 99) errors.quantity = "Choose a quantity from 1 to 99.";
  return errors;
}

/** Request-a-quote sheet: the product and finish come prefilled from the showcase. */
export function QuoteForm({ open, product, products, index, onProduct, finish, onFinish, onClose }: QuoteFormProps) {
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const first = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<Status>({ step: "editing" });
  const [errors, setErrors] = useState<FieldErrors>({});

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => first.current?.focus({ preventScroll: true }), 220);
    return () => window.clearTimeout(t);
  }, [open]);

  if (!product) return null;
  const tab = open ? 0 : -1;
  const finishName = product.finishes[finish]?.name ?? "";

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (status.step === "sending" || !product) return;
    const data = new FormData(e.currentTarget);
    const found = validate(data);
    setErrors(found);
    if (Object.keys(found).length) {
      const firstBad = (Object.keys(found) as Field[])[0];
      e.currentTarget.querySelector<HTMLElement>(`[name="${firstBad}"]`)?.focus();
      return;
    }
    setStatus({ step: "sending" });
    const body = { ...Object.fromEntries(data), product: product.name, finish: finishName };
    try {
      const res = await fetch("/api/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        delivered?: boolean;
        error?: { message?: string; fields?: FieldErrors };
      } | null;
      if (!res.ok || !json?.ok) {
        if (json?.error?.fields) setErrors(json.error.fields);
        setStatus({ step: "error", message: json?.error?.message ?? "Something went wrong. Please try again." });
        return;
      }
      setStatus({ step: "sent", delivered: json.delivered !== false });
      form.current?.reset();
    } catch {
      setStatus({ step: "error", message: "No connection. Please check your network and try again." });
    }
  }

  const field = (name: Field) => ({
    id: `${id}-${name}`,
    name,
    tabIndex: tab,
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `${id}-${name}-err` : undefined,
    onInput: () => errors[name] && setErrors((prev) => ({ ...prev, [name]: undefined })),
  });
  const err = (name: Field) =>
    errors[name] ? (
      <span id={`${id}-${name}-err`} className="hs-q-err">
        {errors[name]}
      </span>
    ) : null;

  const sent = status.step === "sent";
  return (
    <aside
      className="hs-quote"
      data-open={open}
      aria-hidden={!open}
      inert={!open}
      role="dialog"
      aria-modal={false}
      aria-labelledby={`${id}-title`}
    >
      <header className="hs-spec-head">
        <p className="hs-spec-kicker">Request a quote</p>
        <h2 id={`${id}-title`} className="hs-spec-title">
          {product.name}
        </h2>
        <button type="button" className="hs-spec-close" onClick={onClose} aria-label="Close" tabIndex={tab}>
          <span aria-hidden>×</span> ESC
        </button>
      </header>

      {sent ? (
        <div className="hs-q-sent" role="status">
          <p className="hs-q-sent-title">Request received.</p>
          <p>
            {status.delivered
              ? "The studio will reply by email with pricing, lead time and delivery for your location."
              : "Development mode: the request was validated but not emailed. Set RESEND_API_KEY and QUOTE_TO_EMAIL to deliver it."}
          </p>
          <button type="button" className="hs-q-submit" tabIndex={tab} onClick={() => setStatus({ step: "editing" })}>
            New request
          </button>
        </div>
      ) : (
        <form ref={form} className="hs-q-form" onSubmit={submit} noValidate aria-busy={status.step === "sending"}>
          {products.length > 1 && (
            <div className="hs-q-row">
              <label htmlFor={`${id}-piece`}>Piece</label>
              <select
                id={`${id}-piece`}
                className="hs-q-select"
                value={index}
                tabIndex={tab}
                onChange={(e) => onProduct(Number(e.target.value))}
              >
                {products.map((p, i) => (
                  <option key={p.slug} value={i}>
                    {String(i + 1).padStart(2, "0")} · {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <fieldset className="hs-q-finish">
            <legend>
              Finish <span>· {finishName}</span>
            </legend>
            <div role="radiogroup" aria-label="Finish">
              {product.finishes.map((f, i) => (
                <button
                  key={f.name}
                  type="button"
                  role="radio"
                  aria-checked={i === finish}
                  aria-label={f.name}
                  title={f.name}
                  tabIndex={tab}
                  style={{ "--swatch": f.colors.top ?? "#888888" } as CSSProperties}
                  onClick={() => onFinish(i)}
                />
              ))}
            </div>
          </fieldset>
          <div className="hs-q-row">
            <label htmlFor={`${id}-name`}>Name</label>
            <input ref={first} {...field("name")} type="text" autoComplete="name" maxLength={120} required />
            {err("name")}
          </div>
          <div className="hs-q-row">
            <label htmlFor={`${id}-email`}>Email</label>
            <input {...field("email")} type="email" autoComplete="email" inputMode="email" maxLength={254} required />
            {err("email")}
          </div>
          <div className="hs-q-pair">
            <div className="hs-q-row">
              <label htmlFor={`${id}-phone`}>
                Phone <i>optional</i>
              </label>
              <input {...field("phone")} type="tel" autoComplete="tel" maxLength={40} />
            </div>
            <div className="hs-q-row hs-q-qty">
              <label htmlFor={`${id}-quantity`}>Qty</label>
              <input {...field("quantity")} type="number" min={1} max={99} step={1} defaultValue={1} inputMode="numeric" />
              {err("quantity")}
            </div>
          </div>
          <div className="hs-q-row">
            <label htmlFor={`${id}-city`}>
              City / country <i>for delivery</i>
            </label>
            <input {...field("city")} type="text" autoComplete="address-level2" maxLength={120} />
          </div>
          <div className="hs-q-row">
            <label htmlFor={`${id}-message`}>
              Notes <i>optional</i>
            </label>
            <textarea {...field("message")} rows={3} maxLength={2000} placeholder="Indoor or outdoor, timing, custom size..." />
          </div>
          {/* Honeypot for bots; hidden from people and assistive tech. */}
          <input className="hs-q-hp" name="website" type="text" tabIndex={-1} autoComplete="off" aria-hidden />
          {status.step === "error" && (
            <p className="hs-q-fail" role="alert">
              {status.message}
            </p>
          )}
          <button type="submit" className="hs-q-submit" tabIndex={tab} disabled={status.step === "sending"}>
            {status.step === "sending" ? "Sending..." : "Send request"}
            <span aria-hidden>→</span>
          </button>
        </form>
      )}
    </aside>
  );
}
