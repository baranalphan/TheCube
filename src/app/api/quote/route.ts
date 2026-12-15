const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 5;

/** Best-effort, per-instance throttle so one visitor cannot flood the inbox. */
const recent = new Map<string, number[]>();

interface QuoteFields {
  name: string;
  email: string;
  phone: string;
  city: string;
  product: string;
  finish: string;
  quantity: number;
  message: string;
}

type FieldErrors = Partial<Record<keyof QuoteFields, string>>;

function text(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function fail(status: number, code: string, message: string, fields?: FieldErrors) {
  return Response.json({ ok: false, error: { code, message, fields } }, { status });
}

function throttled(ip: string): boolean {
  const now = Date.now();
  const hits = (recent.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  hits.push(now);
  recent.set(ip, hits);
  return hits.length > MAX_PER_WINDOW;
}

/**
 * Quote requests from the showcase. Delivery is by email through Resend when RESEND_API_KEY and
 * QUOTE_TO_EMAIL are set (see .env.example). Without them, development acknowledges the request
 * without sending it, and production answers 503 so nothing is silently lost.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return fail(400, "invalid_body", "The request could not be read.");

  // Honeypot: people never fill this hidden field, bots usually do.
  if (text(body.website, 200)) return Response.json({ ok: true });

  const q: QuoteFields = {
    name: text(body.name, 120),
    email: text(body.email, 254),
    phone: text(body.phone, 40),
    city: text(body.city, 120),
    product: text(body.product, 120),
    finish: text(body.finish, 60),
    quantity: Math.round(Number(body.quantity)),
    message: text(body.message, 2000),
  };
  const errors: FieldErrors = {};
  if (!q.name) errors.name = "Please enter your name.";
  if (!EMAIL.test(q.email)) errors.email = "Please enter a valid email address.";
  if (!Number.isFinite(q.quantity) || q.quantity < 1 || q.quantity > 99) errors.quantity = "Choose a quantity from 1 to 99.";
  if (Object.keys(errors).length) return fail(400, "invalid_fields", "Please check the highlighted fields.", errors);

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (throttled(ip)) return fail(429, "rate_limited", "Too many requests. Please try again in a few minutes.");

  const key = process.env.RESEND_API_KEY;
  const to = process.env.QUOTE_TO_EMAIL;
  if (!key || !to) {
    if (process.env.NODE_ENV === "production") {
      return fail(503, "not_configured", "Quote requests are not available right now. Please email us instead.");
    }
    return Response.json({ ok: true, delivered: false });
  }

  const lines = [
    `Product: ${q.product}`,
    `Finish: ${q.finish || "-"}`,
    `Quantity: ${q.quantity}`,
    "",
    `Name: ${q.name}`,
    `Email: ${q.email}`,
    `Phone: ${q.phone || "-"}`,
    `City / country: ${q.city || "-"}`,
    "",
    q.message || "(no message)",
  ];
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.QUOTE_FROM_EMAIL || "Quote requests <onboarding@resend.dev>",
      to: [to],
      reply_to: q.email,
      subject: `Quote request: ${q.product} (${q.finish || "no finish"}) x${q.quantity}`,
      text: lines.join("\n"),
    }),
  }).catch(() => null);
  if (!res?.ok) return fail(502, "delivery_failed", "We could not send your request. Please try again or email us.");
  return Response.json({ ok: true, delivered: true });
}
