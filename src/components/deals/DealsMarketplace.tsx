import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Compass, Globe2, Plane, ShieldCheck, TicketPercent } from "lucide-react";
import SEO from "@/components/SEO";
import { BookingNav } from "@/components/layout/BookingNav";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { Button } from "@/components/ui/button";
import { CheapestFlightDealCards } from "@/components/flights/CheapestFlightDealCards";
import { FlightPromotionCards } from "./FlightPromotionCards";
import { useFlightPromoCampaign } from "./useFlightPromoCampaign";
import { getDiscoveredFlightDeals, type DiscoveredDeal } from "@/services/flightDealCards";
import { flightDealLink } from "@/lib/flightDealLink";
import { formatMoney } from "@/services/flightSearchApi";
import { SeoLinkGrid } from "@/components/seo/SeoPageLayout";
import { dealsByCategory } from "@/data/seo/deals";

const destinationImages: Record<string, string> = {
  LHR: "/assets/destinations/dest-london.jpg", LGW: "/assets/destinations/dest-london.jpg",
  SIN: "/assets/destinations/dest-singapore.jpg", DXB: "/assets/destinations/dest-dubai.jpg",
  JFK: "/assets/destinations/dest-newyork.jpg", LGA: "/assets/destinations/dest-newyork.jpg",
  BOM: "/assets/destinations/dest-mumbai.jpg", DEL: "/assets/destinations/dest-delhi.jpg",
};
function HighlightCard({ deal }: { deal: DiscoveredDeal }) {
  const image = destinationImages[deal.destination] || "/assets/destinations/hero-travel.jpg";
  const destination = deal.offer.destination?.cityName || deal.destination;
  return <Link to={flightDealLink(deal.origin, deal.destination, deal.departureDate, deal.offer.id)}
    className="group overflow-hidden rounded-2xl border border-[#dce4ed] bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
    <div className="h-40 overflow-hidden"><img src={image} alt={destinationImages[deal.destination] ? `Travel in ${destination}` : "Aircraft above the clouds"} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" /></div>
    <div className="p-5"><p className="text-xs font-semibold uppercase tracking-wider text-[#956b12]">{deal.domestic ? "Domestic" : "International"} flight</p>
      <h3 className="mt-1 font-heading text-xl font-bold text-[#17365a]">{destination}</h3>
      <p className="mt-1 text-sm text-[#51647b]">{deal.origin} → {deal.destination} · {deal.airline}</p>
      <div className="mt-4 flex items-center justify-between gap-2"><span className="font-bold text-[#17365a]">{formatMoney(deal.offer.providerAmount, deal.currency)}</span>
      <span className="inline-flex items-center gap-1 text-sm font-semibold text-[#956b12]">Explore <ArrowRight className="h-4 w-4" /></span></div>
    </div>
  </Link>;
}
function DestinationHighlights() {
  const [items, setItems] = useState<DiscoveredDeal[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    getDiscoveredFlightDeals(new URLSearchParams({ view: "routes", sort: "popular", limit: "12" }), controller.signal)
      .then(d => { if (!controller.signal.aborted) setItems(d.items.filter(x => Date.parse(x.expiresAt) > Date.now())); })
      .catch(() => {}).finally(() => { if (!controller.signal.aborted) setLoaded(true); });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (!items.length) return;
    const timer = window.setTimeout(() => setItems(v => v.filter(d => Date.parse(d.expiresAt) > Date.now())),
      Math.max(0, Math.min(...items.map(d => Date.parse(d.expiresAt))) - Date.now() + 50));
    return () => window.clearTimeout(timer);
  }, [items]);
  if (!loaded) return null;
  const international = items.filter(d => !d.domestic).slice(0, 3);
  const domestic = items.filter(d => d.domestic).slice(0, 3);
  const used = new Set([...international, ...domestic].map(d => d._id));
  const destinations = items.filter(d => !used.has(d._id)).slice(0, 3);
  return <>
    {[
      { title: "Featured international flight deals", label: "International flights", items: international, journey: "international" },
      { title: "Domestic flight deals", label: "Domestic flights", items: domestic, journey: "domestic" },
      { title: "Explore destinations with recent fares", label: "Featured destinations", items: destinations, journey: "" },
    ].filter(s => s.items.length > 0).map(s => <section key={s.title} className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-xs font-bold uppercase tracking-[.2em] text-[#956b12]">{s.label}</p>
          <h2 className="mt-2 font-heading text-3xl font-bold text-[#17365a]">{s.title}</h2></div>
        {s.journey && <Link className="inline-flex items-center gap-2 text-sm font-semibold text-[#956b12] hover:underline"
          to={`/deals?journey=${s.journey}#cheapest-flights`}>Explore all <ArrowRight className="h-4 w-4" /></Link>}
      </div>
      <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{s.items.map(d => <HighlightCard key={d._id} deal={d} />)}</div>
    </section>)}
  </>;
}
export function DealsMarketplace() {
  const campaign = useFlightPromoCampaign();
  return <div className="min-h-screen bg-[#f4f6f9] text-[#17365a]">
    <SEO title="Travel Deals | IPNIA" description="Explore recently checked flight fares, country-wise deals and eligible IPNIA international travel offers." path="/deals" />
    <BookingNav />
    <main className="pt-2">
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <nav aria-label="Breadcrumb" className="py-4 text-sm text-[#64758a]"><Link to="/" className="hover:underline">Home</Link> / Deals</nav>
        <div className="grid overflow-hidden rounded-[2rem] bg-[#102942] lg:grid-cols-[.85fr_1.15fr]">
          <div className="flex flex-col justify-center px-7 py-10 text-white sm:px-10 lg:px-12 lg:py-14">
            <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[.22em] text-[#e2b552]"><Compass className="h-4 w-4" /> IPNIA travel marketplace</p>
            <h1 className="mt-5 font-heading text-4xl font-bold leading-tight sm:text-5xl">Find your next flight deal</h1>
            <p className="mt-4 max-w-lg text-base leading-7 text-white/75">Explore recently checked fares, discover destinations and find travel offers for your journey.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild className="rounded-full bg-[#e2b552] px-6 text-[#102942] hover:bg-[#efc96b]"><Link to="/flights/search">Search flights <ArrowRight className="ml-2 h-4 w-4" /></Link></Button>
              {campaign && <a href="#special-offers" className="inline-flex items-center rounded-full border border-white/30 px-5 py-2 text-sm font-semibold hover:bg-white/10">Explore offers</a>}
            </div>
          </div>
          <img src="/assets/destinations/hero-travel.jpg" alt="Aircraft wing above clouds at sunset" fetchPriority="high" className="h-56 w-full object-cover sm:h-72 lg:h-full lg:min-h-[340px]" />
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {[{ kind: "international", title: "International flights", sub: "Explore routes across borders", Icon: Globe2 },
            { kind: "domestic", title: "Domestic flights", sub: "Explore flights within a country", Icon: Plane }].map(({ kind, title, sub, Icon }) =>
            <Link key={kind} to={`/deals?journey=${kind}#cheapest-flights`} className="flex items-center gap-4 rounded-2xl border border-[#dce4ed] bg-white p-4 transition hover:border-[#c89a37]">
              <span className="rounded-xl bg-[#eef3f8] p-3 text-[#17365a]"><Icon className="h-5 w-5" /></span>
              <span className="flex-1"><span className="block font-semibold">{title}</span><span className="text-sm text-[#64758a]">{sub}</span></span><ArrowRight className="h-4 w-4 text-[#956b12]" />
            </Link>)}
        </div>
      </section>
      {campaign && <section id="special-offers" className="mx-auto max-w-7xl scroll-mt-24 px-4 py-12 sm:px-6 lg:px-8">
        <p className="text-xs font-bold uppercase tracking-[.2em] text-[#956b12]">Special travel promotions</p>
        <h2 className="mt-2 font-heading text-3xl font-bold">Travel benefits for your journey</h2>
        <p className="mb-6 mt-2 text-[#51647b]">Verify your student or senior citizen eligibility and apply your IPNIA credit during eligible domestic or international flight checkout.</p>
        <FlightPromotionCards />
      </section>}
      <DestinationHighlights />
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="rounded-[2rem] border border-[#dce4ed] bg-white px-4 sm:px-7">
          <CheapestFlightDealCards />
        </div>
      </section>
      <section className="mx-auto grid max-w-7xl gap-6 px-4 py-10 sm:px-6 lg:grid-cols-2 lg:px-8">
        <div className="rounded-3xl bg-[#e8eef5] p-6 sm:p-8">
          <TicketPercent className="h-6 w-6 text-[#956b12]" />
          <h2 className="mt-3 font-heading text-2xl font-bold">How to claim your offer</h2>
          <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-6 text-[#415875]">
            <li>Sign in and submit an eligible student or senior request when a campaign is open.</li>
            <li>Complete IPNIA’s eligibility review through the approved process.</li>
            <li>Choose an eligible international USD fare and review your credit before payment.</li>
          </ol>
        </div>
        <div className="rounded-3xl bg-[#102942] p-6 text-white sm:p-8">
          <ShieldCheck className="h-6 w-6 text-[#e2b552]" />
          <h2 className="mt-3 font-heading text-2xl font-bold">Terms and eligibility</h2>
          <p className="mt-4 text-sm leading-6 text-white/75">Credits require approval, available campaign funding and an eligible international fare. Domestic flights and hotel deposits do not qualify. The airline fare remains unchanged. Campaign terms are shown before submitting a request.</p>
        </div>
      </section>
      <section className="mx-auto grid max-w-7xl gap-5 px-4 pb-14 sm:px-6 lg:grid-cols-3 lg:px-8">
        {(["flights", "hotels", "travel"] as const).map(category => <SeoLinkGrid key={category} title={`${category[0].toUpperCase() + category.slice(1)} guides`}
          links={dealsByCategory(category).map(d => ({ label: d.title, to: `/deals/${d.slug}` }))} />)}
      </section>
    </main>
    <SiteFooter />
  </div>;
}
