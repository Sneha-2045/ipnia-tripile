import type { FlightSearchRequest, FlightSearchResponse, NormalizedFlightOffer } from "@/types/duffelFlight";
import { getFlightSearchUrl } from "@/lib/apiBase";

export async function searchFlightsViaApi(
  payload: FlightSearchRequest,
  signal?: AbortSignal
): Promise<FlightSearchResponse> {
  const url = getFlightSearchUrl();

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    const detail = err instanceof Error ? err.message : "Network error";
    console.error("[flight-search] network failure:", detail);
    throw new Error(`Unable to reach flight search API (${detail}).`);
  }

  const data = (await res.json().catch(() => ({}))) as FlightSearchResponse & {
    errors?: string[];
    code?: string;
  };

  if (!res.ok || data.success === false) {
    const backendMessage =
      (typeof data.message === "string" && data.message.trim()) ||
      (Array.isArray(data.errors) && data.errors[0]) ||
      null;

    console.error("[IPNIA] Flight search API error:", {
      status: res.status,
      message: backendMessage,
      code: data.code,
      body: data,
    });

    throw new Error(
      backendMessage ||
        (res.status === 429
          ? "Too many flight searches. Please wait a moment and try again."
          : `Flight search failed (${res.status}).`)
    );
  }

  return {
    success: true,
    message: data.message,
    offerRequestId: data.offerRequestId,
    count: data.count ?? data.flights?.length ?? 0,
    flights: Array.isArray(data.flights) ? data.flights : [],
    meta: data.meta,
  };
}

export function formatFlightInr(offer: NormalizedFlightOffer, part: "total" | "base" | "tax" = "total") {
  const amount = offer.inrDisplay?.[part];
  if (amount != null) return formatMoney(amount, "INR");
  const sourceAmount = part === "total" ? offer.totalAmount : part === "base" ? offer.baseAmount : offer.taxAmount;
  const sourceCurrency = part === "total" ? offer.totalCurrency : part === "base" ? offer.baseCurrency || offer.totalCurrency : offer.taxCurrency || offer.totalCurrency;
  if (sourceCurrency === "INR") return formatMoney(sourceAmount, "INR");
  return "INR estimate unavailable";
}

export function flightInrValue(offer: NormalizedFlightOffer) {
  const value = offer.inrDisplay?.total ?? (offer.totalCurrency === "INR" ? offer.totalAmount : null);
  return value == null || !Number.isFinite(Number(value)) ? Infinity : Number(value);
}

export function formatMoney(amount: string | null, currency: string | null) {
  if (amount == null || amount === "") return "—";
  const num = Number(amount);
  if (!Number.isFinite(num)) return amount;
  const code = String(currency || "").toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) return `${amount} ${code || ""}`.trim();
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: code,
      maximumFractionDigits: 4,
    }).format(num);
  } catch {
    return `${code} ${num.toFixed(2)}`;
  }
}

export function formatCabinLabel(cabin: string | null | undefined) {
  if (!cabin) return null;
  const map: Record<string, string> = {
    economy: "Economy",
    premium_economy: "Premium Economy",
    business: "Business",
    first: "First",
  };
  return map[cabin] || cabin.replace(/_/g, " ");
}

export function formatDateTimeLocal(iso: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
