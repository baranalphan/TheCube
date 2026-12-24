/** Shared by the form and the route that receives it (src/app/api/quote/route.ts). */

export type QuoteField = "name" | "email" | "quantity";

export type QuoteFailure = "invalid" | "busy" | "unavailable" | "failed";

export type QuoteAnswer = { ok: true; delivered: boolean } | { ok: false; error: QuoteFailure; fields?: QuoteField[] };

export const MAX_QUANTITY = 99;

/** Longest accepted text per field. */
export const LIMITS = { name: 120, email: 254, phone: 40, city: 120, message: 2000 };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function wrongFields(q: { name: string; email: string; quantity: number }): QuoteField[] {
  const wrong: QuoteField[] = [];
  if (!q.name) wrong.push("name");
  if (!EMAIL.test(q.email)) wrong.push("email");
  if (!Number.isInteger(q.quantity) || q.quantity < 1 || q.quantity > MAX_QUANTITY) wrong.push("quantity");
  return wrong;
}
