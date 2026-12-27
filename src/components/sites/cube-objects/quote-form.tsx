"use client";

import { useId, useState, type FormEvent } from "react";
import { dictionary, paths, type Lang } from "./i18n";
import { objectKind, OBJECTS } from "./objects";
import { LIMITS, MAX_QUANTITY, wrongFields, type QuoteAnswer, type QuoteFailure, type QuoteField } from "./quote";

type Status =
  { step: "editing" | "sending" } | { step: "sent"; delivered: boolean } | { step: "error"; error: QuoteFailure };

interface QuoteFormProps {
  lang: Lang;
  /** Id of the piece on show, or empty for a general question. */
  piece: string;
  onPiece?(id: string): void;
}

export function QuoteForm({ lang, piece, onPiece }: QuoteFormProps) {
  const t = dictionary(lang).quote;
  const id = useId();
  const [status, setStatus] = useState<Status>({ step: "editing" });
  const [wrong, setWrong] = useState<QuoteField[]>([]);
  /** A choice made in the form holds until another piece comes on show. */
  const [choice, setChoice] = useState({ beside: piece, id: piece });
  const chosen = choice.beside === piece ? choice.id : piece;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (status.step === "sending") return;
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const found = wrongFields({ name: data.name.trim(), email: data.email.trim(), quantity: Number(data.quantity) });
    setWrong(found);
    if (found.length) {
      form.querySelector<HTMLElement>(`[name="${found[0]}"]`)?.focus();
      return;
    }
    setStatus({ step: "sending" });
    const answer = await fetch("/api/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...data, lang }),
    })
      .then((response) => response.json() as Promise<QuoteAnswer>)
      .catch((): QuoteAnswer => ({ ok: false, error: "failed" }));
    if (answer.ok) {
      setStatus({ step: "sent", delivered: answer.delivered });
      return;
    }
    setWrong(answer.fields ?? []);
    setStatus({ step: "error", error: answer.error });
  }

  if (status.step === "sent") {
    return (
      <div className="co-sent" role="status">
        <p className="co-lead">{t.sent}</p>
        <p>{status.delivered ? t.reply : t.notDelivered}</p>
        <button type="button" className="co-par" onClick={() => setStatus({ step: "editing" })}>
          {t.again}
        </button>
      </div>
    );
  }

  const field = (name: string) => ({ id: `${id}-${name}`, name });
  const checked = (name: QuoteField) => ({
    ...field(name),
    required: true,
    "aria-invalid": wrong.includes(name) || undefined,
    "aria-describedby": wrong.includes(name) ? `${id}-${name}-wrong` : undefined,
    onInput: () => setWrong((fields) => fields.filter((f) => f !== name)),
  });
  const note = (name: QuoteField) =>
    wrong.includes(name) && (
      <span id={`${id}-${name}-wrong`} className="co-wrong">
        {t.wrong[name]}
      </span>
    );

  return (
    <form className="co-form" onSubmit={submit} noValidate aria-busy={status.step === "sending"}>
      <p>{t.intro}</p>
      <div className="co-field">
        <label htmlFor={`${id}-piece`}>{t.piece}</label>
        <select
          {...field("piece")}
          value={chosen}
          onChange={(e) => {
            setChoice({ beside: piece, id: e.target.value });
            if (e.target.value) onPiece?.(e.target.value);
          }}
        >
          <option value="">{t.general}</option>
          {OBJECTS.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}, {objectKind(o, lang).toLocaleLowerCase(lang)}
            </option>
          ))}
        </select>
      </div>
      <div className="co-field">
        <label htmlFor={`${id}-name`}>{t.name}</label>
        <input {...checked("name")} type="text" autoComplete="name" maxLength={LIMITS.name} />
        {note("name")}
      </div>
      <div className="co-field">
        <label htmlFor={`${id}-email`}>{t.email}</label>
        <input {...checked("email")} type="email" inputMode="email" autoComplete="email" maxLength={LIMITS.email} />
        {note("email")}
      </div>
      <div className="co-pair">
        <div className="co-field">
          <label htmlFor={`${id}-phone`}>{t.phone}</label>
          <input {...field("phone")} type="tel" autoComplete="tel" maxLength={LIMITS.phone} />
        </div>
        <div className="co-field">
          <label htmlFor={`${id}-quantity`}>{t.quantity}</label>
          <input
            {...checked("quantity")}
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_QUANTITY}
            defaultValue={1}
          />
          {note("quantity")}
        </div>
      </div>
      <div className="co-field">
        <label htmlFor={`${id}-city`}>{t.city}</label>
        <input {...field("city")} type="text" autoComplete="address-level2" maxLength={LIMITS.city} />
      </div>
      <div className="co-field">
        <label htmlFor={`${id}-message`}>{t.message}</label>
        <textarea {...field("message")} rows={3} maxLength={LIMITS.message} />
      </div>
      {/* For bots only: hidden from people and from assistive technology. */}
      <input className="co-trap" name="website" type="text" tabIndex={-1} autoComplete="off" aria-hidden />
      {status.step === "error" && (
        <p className="co-lead" role="alert">
          {t.failure[status.error]}
        </p>
      )}
      <button type="submit" className="co-par" disabled={status.step === "sending"}>
        {status.step === "sending" ? t.sending : t.send}
      </button>
      <p>
        {t.privacy} {/* A new tab, so nothing typed is lost. */}
        <a className="co-link" href={paths.privacy(lang)} target="_blank">
          {dictionary(lang).privacy.title}
        </a>
      </p>
    </form>
  );
}
