import { objectSize, OBJECTS } from "@/components/sites/cube-objects/objects";
import { LIMITS, wrongFields, type QuoteAnswer, type QuoteFailure, type QuoteField } from "@/components/sites/cube-objects/quote";
import { SITE } from "@/components/sites/cube-objects/site";

const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 5;

/** Best-effort, per-instance throttle so one visitor cannot flood the inbox. */
const recent = new Map<string, number[]>();

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** For values that end up in a mail header or on a line of their own. */
const line = (v: unknown, max: number) => text(v, max).replace(/\s+/g, " ");

const answer = (body: QuoteAnswer, status = 200) => Response.json(body, { status });

const fail = (status: number, error: QuoteFailure, fields?: QuoteField[]) => answer({ ok: false, error, fields }, status);

function throttled(ip: string): boolean {
  const now = Date.now();
  for (const [key, times] of recent) if (now - times[times.length - 1] >= WINDOW_MS) recent.delete(key);
  const hits = (recent.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  hits.push(now);
  recent.set(ip, hits);
  return hits.length > MAX_PER_WINDOW;
}

/**
 * Quote requests. They are emailed through Resend when RESEND_API_KEY and QUOTE_TO_EMAIL are set
 * (see .env.example). Without them, development accepts a request without sending it and
 * production answers 503, so nothing is lost in silence.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return fail(400, "failed");

  // People never fill in this hidden field, bots usually do.
  if (text(body.website, 200)) return answer({ ok: true, delivered: true });

  const q = {
    name: line(body.name, LIMITS.name),
    email: line(body.email, LIMITS.email),
    phone: line(body.phone, LIMITS.phone),
    city: line(body.city, LIMITS.city),
    quantity: Number(body.quantity),
    message: text(body.message, LIMITS.message),
  };
  const wrong = wrongFields(q);
  if (wrong.length) return fail(400, "invalid", wrong);

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (throttled(ip)) return fail(429, "busy");

  const key = process.env.RESEND_API_KEY;
  const to = process.env.QUOTE_TO_EMAIL;
  if (!key || !to) {
    return process.env.NODE_ENV === "production" ? fail(503, "unavailable") : answer({ ok: true, delivered: false });
  }

  const object = OBJECTS.find((o) => o.id === body.piece);
  const piece = object ? `${object.name}, ${object.kind.toLowerCase()}` : "General question";
  const lines = [
    `Object: ${piece}${object ? ` (${objectSize(object)})` : ""}`,
    `Quantity: ${q.quantity}`,
    "",
    `Name: ${q.name}`,
    `Email: ${q.email}`,
    `Phone: ${q.phone || "-"}`,
    `City / country: ${q.city || "-"}`,
    `Site language: ${body.lang === "tr" ? "Turkish" : "English"}`,
    "",
    q.message || "(no message)",
  ];
  const sent = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.QUOTE_FROM_EMAIL || `${SITE.name} <onboarding@resend.dev>`,
      to: [to],
      reply_to: q.email,
      subject: `Quote request: ${piece} x ${q.quantity}`,
      text: lines.join("\n"),
    }),
  }).catch(() => null);
  return sent?.ok ? answer({ ok: true, delivered: true }) : fail(502, "failed");
}
