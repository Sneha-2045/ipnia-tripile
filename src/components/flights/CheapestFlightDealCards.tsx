import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Plane, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/services/flightSearchApi";
import { getDiscoveredFlightDeals, type DiscoveredDeal, type DiscoveryFeed } from "@/services/flightDealCards";
import { flightDealLink } from "@/lib/flightDealLink";

function dateLabel(value: string) {
  return new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function DealCard({ deal }: { deal: DiscoveredDeal }) {
  const { offer } = deal;
  const origin = offer.origin?.cityName || offer.origin?.name || deal.origin;
  const destination = offer.destination?.cityName || offer.destination?.name || deal.destination;
  const segments = offer.slices[0]?.segments || [];
  const first = segments[0];
  const departureTime = first?.departingAt?.match(/T(\d{2}:\d{2})/)?.[1];
  const flightNumber = first?.operatingCarrierFlightNumber || first?.flightNumber;
  const connections = segments.slice(0, -1).map(segment => segment.destination?.iataCode).filter(Boolean);
  return (
    <Link to={flightDealLink(deal.origin, deal.destination, deal.departureDate, offer.id)}
      className="group flex h-full flex-col justify-between rounded-2xl border border-[#d9e3ef] bg-gradient-to-br from-white to-[#f5f8fc] p-5 shadow-[0_12px_32px_rgba(16,42,72,0.10)] transition hover:-translate-y-1 hover:border-[#d6ad45]">
      <div>
        <div className="flex items-start justify-between gap-2">
          <span className="font-semibold text-[#17365a]">{deal.airline}</span>
          <span className="rounded-full bg-[#edf3f9] px-2 py-1 text-xs text-[#51647b]">{deal.domestic ? "Domestic" : "International"}</span>
        </div>
        <div className="my-5 flex items-center justify-between gap-2">
          <div className="min-w-0"><p className="font-bold text-[#17365a]">{origin}</p><p className="text-xs text-[#64758a]" title={offer.origin?.name || undefined}>{deal.origin}{offer.origin?.name ? ` · ${offer.origin.name}` : ""}</p></div>
          <Plane className="h-4 w-4 shrink-0 text-[#b28619]" />
          <div className="min-w-0 text-right"><p className="font-bold text-[#17365a]">{destination}</p><p className="text-xs text-[#64758a]" title={offer.destination?.name || undefined}>{deal.destination}{offer.destination?.name ? ` · ${offer.destination.name}` : ""}</p></div>
        </div>
        <p className="rounded-xl bg-[#edf3f9] px-3 py-2 text-xs text-[#51647b]">
          {dateLabel(deal.departureDate)}{departureTime ? ` · ${departureTime} local` : ""} · {offer.stopsLabel || "Stops unavailable"}
          {offer.durationLabel ? ` · ${offer.durationLabel}` : ""}
        </p>
        {(flightNumber || connections.length > 0) && <p className="mt-2 text-xs text-[#64758a]">
          {flightNumber ? `Flight ${flightNumber}` : ""}{flightNumber && connections.length ? " · " : ""}
          {connections.length ? `Via ${connections.join(", ")}` : ""}
        </p>}
      </div>
      <div className="mt-4 border-t border-[#d9e3ef] pt-4">
        <div className="flex items-end justify-between gap-2">
          <div><p className="text-xs text-[#64758a]">Duffel fare · {deal.currency}</p><p className="text-2xl font-extrabold text-[#9a6d0b]">{formatMoney(offer.providerAmount, deal.currency)}</p></div>
          <span className="inline-flex items-center gap-1 text-sm font-semibold text-[#17365a]">Search flight <ArrowRight className="h-4 w-4" /></span>
        </div>
        <p className="mt-2 text-[11px] text-[#64758a]">Checked {new Date(deal.checkedAt).toLocaleString()}</p>
      </div>
    </Link>
  );
}

export function CheapestFlightDealCards({ compact = false }: { compact?: boolean }) {
  const [feed, setFeed] = useState<DiscoveryFeed | null>(null);
  const [options, setOptions] = useState<Pick<DiscoveryFeed, "airlines" | "currencies">>({ airlines: [], currencies: [] });
  const [type, setType] = useState("all");
  const [sort, setSort] = useState("price");
  const [airline, setAirline] = useState("");
  const [currency, setCurrency] = useState("");
  const [date, setDate] = useState("");
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (window.location.hash !== "#cheapest-flights") return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById("cheapest-flights")?.scrollIntoView({ block: "start" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page), limit: "12", sort });
    if (compact) params.set("diverse", "true");
    if (type !== "all") params.set("type", type);
    if (airline) params.set("airline", airline);
    if (currency) params.set("currency", currency);
    if (date) params.set("date", date);
    setLoading(true);
    setError(false);
    getDiscoveredFlightDeals(params, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setFeed(result);
      setOptions({ airlines: result.airlines, currencies: result.currencies });
    }).catch(() => {
      if (!controller.signal.aborted) setError(true);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [compact, type, sort, airline, currency, date, page, attempt]);

  useEffect(() => {
    // Re-read the cached feed while discovery is warming up. This does not
    // initiate a Duffel search.
    if (loading || error || !feed || feed.items.length || feed.feedStatus === "disabled") return;
    if (type !== "all" || airline || currency || date) return;
    const timer = window.setTimeout(() => setAttempt(n => n + 1), 60000);
    return () => window.clearTimeout(timer);
  }, [loading, error, feed, type, airline, currency, date]);

  const filtered = type !== "all" || Boolean(airline || currency || date);
  function change(setter: (value: string) => void, value: string) {
    setter(value);
    setPage(1);
  }
  const selectClass = "rounded-xl border border-[#d9e3ef] bg-white px-3 py-2 text-sm text-[#17365a]";
  return (
    <section id="cheapest-flights" className="ipnia-section scroll-mt-20 py-14 md:py-18">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#9a6d0b]">Verified airfare</p>
          <h2 className="mt-2 font-heading text-3xl font-bold text-[#17365a] md:text-4xl">{compact ? "Cheapest Flights & Best Airfare Deals" : "Explore flight deals"}</h2>
          <p className="mt-2 text-[#51647b]">Explore recently checked fares across discovered destinations. Prices may change.</p>
        </div>
        {compact && <Button asChild variant="outline"><Link to="/deals#cheapest-flights">View All Deals <ArrowRight className="ml-2 h-4 w-4" /></Link></Button>}
      </div>
      {!compact && <div className="mb-6 flex flex-wrap gap-3">
        <label className="flex flex-col gap-1 text-xs text-[#51647b]">Journey
          <select className={selectClass} value={type} onChange={e => change(setType, e.target.value)}>
            <option value="all">All flights</option><option value="domestic">Domestic</option><option value="international">International</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-[#51647b]">Sort
          <select className={selectClass} value={sort} onChange={e => change(setSort, e.target.value)}>
            <option value="price">Lowest price</option><option value="price_desc">Highest price</option><option value="popular">Most represented destinations</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-[#51647b]">Airline
          <select className={selectClass} value={airline} onChange={e => change(setAirline, e.target.value)}>
            <option value="">All airlines</option>{options.airlines.map(a => <option key={a.key} value={a.key}>{a.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-[#51647b]">Currency
          <select className={selectClass} value={currency} onChange={e => change(setCurrency, e.target.value)}>
            <option value="">All currencies</option>{options.currencies.map(c => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-[#51647b]">Departure date
          <input className={selectClass} type="date" value={date} onChange={e => change(setDate, e.target.value)} />
        </label>
      </div>}
      {loading && <p role="status" className="rounded-2xl bg-white p-5 text-[#51647b]">Loading flight deals…</p>}
      {!loading && error && <div role="status" className="rounded-2xl bg-white p-5 text-[#51647b]">
        <p>Flight deals are temporarily unavailable.</p>
        <Button variant="outline" className="mt-3" onClick={() => setAttempt(n => n + 1)}><RefreshCw className="mr-2 h-4 w-4" />Try again</Button>
        <Button asChild className="ml-2"><Link to="/flights/search">Search flights</Link></Button>
      </div>}
      {!loading && !error && feed && <>
        {feed.items.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {feed.items.map(deal => <DealCard key={deal._id} deal={deal} />)}
        </div> : <div role="status" className="rounded-2xl bg-white p-5 text-[#51647b]">
          <p>{filtered ? "No recent offers match these filters. Try a different selection."
            : feed.feedStatus === "paused" ? "Flight deal discovery is temporarily paused. You can search for flights now."
            : feed.feedStatus === "disabled" ? "Flight deals are currently unavailable. You can search for flights now."
            : "We're checking destinations for available fares. Recent deals will appear here as they are found."}</p>
          {filtered && <Button variant="outline" className="mt-3" onClick={() => {
            setType("all"); setAirline(""); setCurrency(""); setDate(""); setPage(1);
          }}>Clear filters</Button>}
          <Button asChild variant="outline" className="mt-3"><Link to="/flights/search">Search flights</Link></Button>
        </div>}
        {feed.total > feed.limit && <div className="mt-6 flex items-center justify-center gap-4">
          <Button variant="outline" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
          <span className="text-sm text-[#51647b]">Page {page} of {Math.ceil(feed.total / feed.limit)}</span>
          <Button variant="outline" disabled={page * feed.limit >= feed.total} onClick={() => setPage(p => p + 1)}>Next</Button>
        </div>}
        <p className="mt-5 text-xs text-[#64758a]">Prices are grouped by currency and may change. Search again to confirm availability. Destination representation reflects discovered offers.</p>
      </>}
    </section>
  );
}
