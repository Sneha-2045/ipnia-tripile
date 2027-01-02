import { getApiBase } from "@/lib/apiBase";
import { getAuthToken } from "@/lib/authApi";

export type PromoType = "student" | "senior";
export type PromoCampaign = { id: string; amountUsdCents: number; currency: "USD"; seniorAge: number;
  termsVersion: string; terms: string; endsAt: string };
export type PromoClaim = { id: string; type: PromoType; status: "pending" | "approved" | "rejected"; used?: boolean; termsAccepted?: boolean };
export type PromoQuote = { campaignId: string; claimId: string; type: PromoType; termsVersion: string;
  currency: string; digits: number; originalMinor: number; creditMinor: number; payableMinor: number;
  creditUsdCents: number; quoteToken: string };
export function promoMoney(minor: number, quote: Pick<PromoQuote, "currency" | "digits">) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: quote.currency }).format(minor / 10 ** quote.digits);
}
const key = "ipnia_selected_flight_promotion";
export function selectedPromo() { try { return sessionStorage.getItem(key); } catch { return null; } }
export function selectPromo(id: string | null) {
  try { if (id) sessionStorage.setItem(key, id); else sessionStorage.removeItem(key); } catch { /* storage unavailable */ }
}
export function usd(cents: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}
export async function promoRequest<T>(path: string, body?: object): Promise<T> {
  const token = getAuthToken();
  const response = await fetch(`${getApiBase()}/api/flight-promotions/${path}`, {
    method: body ? "POST" : "GET",
    headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.success) throw new Error(data?.message || "Promotions are temporarily unavailable.");
  return data as T;
}
