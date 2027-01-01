import { getApiBase } from "@/lib/apiBase";
import type { NormalizedFlightOffer } from "@/types/duffelFlight";

export type DiscoveredDeal = {
  _id: string;
  origin: string;
  destination: string;
  originCountry: string;
  destinationCountry: string;
  domestic: boolean;
  departureDate: string;
  airline: string;
  currency: string;
  amount: number;
  checkedAt: string;
  expiresAt: string;
  offer: NormalizedFlightOffer;
};
export type DiscoveryFeed = {
  success: boolean;
  items: DiscoveredDeal[];
  total: number;
  page: number;
  limit: number;
  airlines: { key: string; name: string }[];
  currencies: string[];
  generatedAt: string | null;
  feedStatus?: "ready" | "paused" | "disabled" | "collecting";
  nextCheckAt?: string | null;
  market?: string | null;
  markets?: { code: string; name: string; shortName: string; validUntil: string;
    offers: number; routes: number; destinations: number; airlines: number }[];
};

export async function getDiscoveredFlightDeals(params: URLSearchParams, signal: AbortSignal): Promise<DiscoveryFeed> {
  const response = await fetch(`${getApiBase()}/api/flights/deals?${params}`, { signal });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.success || !Array.isArray(data.items)) {
    throw new Error("Flight deals are temporarily unavailable.");
  }
  return data as DiscoveryFeed;
}
