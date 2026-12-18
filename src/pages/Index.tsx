import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  Brain,
  Briefcase,
  Building2,
  CircleDollarSign,
  Compass,
  ExternalLink,
  GraduationCap,
  HeartPulse,
  Landmark,
  Megaphone,
  Palette,
  Plane,
  Settings,
  ShieldCheck,
  Star,
  Wallet,
  Hotel,
  BadgePercent,
} from "lucide-react";
import { BookingNav } from "@/components/layout/BookingNav";
import { HomeInformationFooter } from "@/components/layout/HomeInformationFooter";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { BookingSearchCard } from "@/components/booking/BookingSearchCard";
import SEO from "@/components/SEO";
import StickyCTA from "@/components/StickyCTA";
import { WhyBookWithUs } from "@/components/WhyBookWithUs";
import { Button } from "@/components/ui/button";
import { hotels } from "@/data/hotels";
import { TourPackagesSection } from "@/components/TourPackagesSection";
import { plusDaysISO } from "@/lib/lastFlightSearch";
import { CheapestFlightDealCards } from "@/components/flights/CheapestFlightDealCards";
import { searchGlobalCareers, type GlobalCareerJob } from "@/services/globalCareersApi";

const destinations = [
  { name: "New Delhi", image: "/assets/destinations/dest-delhi.jpg", code: "DEL", description: "India's capital and a gateway to the north." },
  { name: "Mumbai", image: "/assets/destinations/dest-mumbai.jpg", code: "BOM", description: "A vibrant coastal city and business hub." },
  { name: "Dubai", image: "/assets/destinations/dest-dubai.jpg", code: "DXB", description: "A lively stop for city breaks and international journeys." },
  { name: "London", image: "/assets/destinations/dest-london.jpg", code: "LHR", description: "A classic city break with global connections." },
  { name: "Singapore", image: "/assets/destinations/dest-singapore.jpg", code: "SIN", description: "A garden city with culture around every corner." },
  { name: "New York", image: "/assets/destinations/dest-newyork.jpg", code: "JFK", description: "A world city for culture, food and discovery." },
];

const cityImage: Record<string, string> = {
  DEL: "/assets/destinations/dest-delhi.jpg",
  BOM: "/assets/destinations/dest-mumbai.jpg",
  BLR: "/assets/destinations/dest-mumbai.jpg",
  DXB: "/assets/destinations/dest-dubai.jpg",
  LHR: "/assets/destinations/dest-london.jpg",
  SIN: "/assets/destinations/dest-singapore.jpg",
  JFK: "/assets/destinations/dest-newyork.jpg",
};

const routes = [
  { from: "DEL", to: "BOM", label: "Delhi → Mumbai" },
  { from: "BOM", to: "DEL", label: "Mumbai → Delhi" },
  { from: "DEL", to: "BLR", label: "Delhi → Bangalore" },
  { from: "BOM", to: "BLR", label: "Mumbai → Bangalore" },
  { from: "DEL", to: "DXB", label: "Delhi → Dubai" },
  { from: "BOM", to: "DXB", label: "Mumbai → Dubai" },
];

const verticals = [
  {
    title: "Business Travel",
    href: "/business-travel",
    icon: Briefcase,
    text: "Thoughtful support for corporate travel and business delegations.",
    image: "/assets/destinations/dest-singapore.jpg",
  },
  {
    title: "Education Travel",
    href: "/education-travel",
    icon: GraduationCap,
    text: "Learn beyond the classroom.",
    image: "/assets/destinations/dest-london.jpg",
  },
  {
    title: "Experience Travel",
    href: "/experience-travel",
    icon: Compass,
    text: "Discover the world differently.",
    image: "/assets/destinations/dest-dubai.jpg",
  },
  {
    title: "Pilgrim Travel",
    href: "/pilgrim-travel",
    icon: Landmark,
    text: "Journeys of faith and devotion.",
    image: "/assets/destinations/dest-delhi.jpg",
  },
];

const homeCareerCountries = [
  { code: "IN", name: "India", flag: "🇮🇳" },
  { code: "US", name: "United States", flag: "🇺🇸" },
  { code: "GB", name: "United Kingdom", flag: "🇬🇧" },
  { code: "CA", name: "Canada", flag: "🇨🇦" },
  { code: "AU", name: "Australia", flag: "🇦🇺" },
  { code: "AE", name: "United Arab Emirates", flag: "🇦🇪" },
  { code: "DE", name: "Germany", flag: "🇩🇪" },
  { code: "SG", name: "Singapore", flag: "🇸🇬" },
  { code: "NL", name: "Netherlands", flag: "🇳🇱" },
  { code: "IE", name: "Ireland", flag: "🇮🇪" },
];

const homeCareerCategories = [
  { label: "Software & IT", icon: Briefcase },
  { label: "Artificial Intelligence & Machine Learning", icon: Brain },
  { label: "Data Science & Analytics", icon: BarChart3 },
  { label: "Engineering", icon: Settings },
  { label: "Marketing", icon: Megaphone },
  { label: "Finance & Accounting", icon: CircleDollarSign },
  { label: "Business & Management", icon: Building2 },
  { label: "Design & Creative", icon: Palette },
  { label: "Healthcare", icon: HeartPulse },
  { label: "Internships & Graduate Jobs", icon: GraduationCap },
];

function HomeGlobalCareersSection() {
  const navigate = useNavigate();
  const [keywords, setKeywords] = useState("");
  const [country, setCountry] = useState("IN");
  const [location, setLocation] = useState("");
  const [jobs, setJobs] = useState<GlobalCareerJob[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [jobsError, setJobsError] = useState(false);

  useEffect(() => {
    let active = true;
    const cacheKey = "ipnia-home-global-careers-jobs-v1";
    try {
      const stored = sessionStorage.getItem(cacheKey);
      if (stored) {
        const parsed = JSON.parse(stored) as { expiresAt?: number; jobs?: GlobalCareerJob[] };
        if (parsed.expiresAt && parsed.expiresAt > Date.now() && Array.isArray(parsed.jobs)) {
          setJobs(parsed.jobs.slice(0, 6));
          setLoadingJobs(false);
          return () => { active = false; };
        }
      }
    } catch { /* Ignore unavailable or malformed browser cache and ask the backend cache. */ }

    searchGlobalCareers({ keywords: "Software Developer", country: "IN", language: "en", num_pages: 1 })
      .then((result) => {
        if (!active) return;
        const latest = result.jobs.slice(0, 6);
        setJobs(latest);
        try { sessionStorage.setItem(cacheKey, JSON.stringify({ expiresAt: Date.now() + 5 * 60 * 1000, jobs: latest })); } catch { /* Storage is optional. */ }
      })
      .catch(() => { if (active) setJobsError(true); })
      .finally(() => { if (active) setLoadingJobs(false); });

    return () => { active = false; };
  }, []);

  const goToSearch = (event: { preventDefault: () => void }, selectedKeywords = keywords, selectedCountry = country, selectedLocation = location) => {
    event.preventDefault();
    const params = new URLSearchParams({ query: selectedKeywords.trim(), country: selectedCountry.toLowerCase() });
    if (selectedLocation.trim()) params.set("location", selectedLocation.trim());
    navigate(`/global-careers?${params.toString()}`);
  };

  return (
    <section className="ipnia-section py-14 md:py-20" aria-labelledby="home-global-careers-heading">
      <div className="mb-8 max-w-3xl">
        <p className="ipnia-eyebrow">IPNIA Global Careers</p>
        <h2 id="home-global-careers-heading" className="mt-2 font-heading text-3xl font-bold text-[#17324d] sm:text-4xl">Global Careers: Find Jobs Worldwide</h2>
        <p className="mt-3 text-sm leading-relaxed text-[#52677d] sm:text-base">Discover real international job opportunities and take your next career step with IPNIA.</p>
      </div>

      <form onSubmit={(event) => goToSearch(event)} className="grid gap-3 rounded-3xl border border-sky-100 bg-white p-4 shadow-[0_18px_46px_rgba(20,48,75,.1)] sm:grid-cols-2 sm:p-6 lg:grid-cols-[1.35fr_1fr_1fr_auto] lg:items-end">
        <label className="text-sm font-semibold text-[#38536c]">Job title, keyword or skill
          <input value={keywords} onChange={(event) => setKeywords(event.target.value)} maxLength={160} required placeholder="e.g. software developer" className="career-input mt-2" />
        </label>
        <label className="text-sm font-semibold text-[#38536c]">Country
          <select value={country} onChange={(event) => setCountry(event.target.value)} className="career-input mt-2">
            {homeCareerCountries.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold text-[#38536c]">City or location
          <input value={location} onChange={(event) => setLocation(event.target.value)} maxLength={120} placeholder="Any location" className="career-input mt-2" />
        </label>
        <button type="submit" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#e2b552] px-5 py-3 text-sm font-bold text-[#10253b] transition hover:bg-[#f0ca72] sm:col-span-2 lg:col-span-1">
          Find Jobs <ArrowRight className="h-4 w-4" />
        </button>
      </form>

      <div className="mt-10">
        <h3 className="font-heading text-2xl font-bold text-[#17324d]">Explore Jobs by Category</h3>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {homeCareerCategories.map(({ label, icon: Icon }) => (
            <button key={label} type="button" onClick={(event) => goToSearch(event, label)} className="group flex min-h-24 items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-md">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700 transition group-hover:bg-[#e2b552]/20 group-hover:text-[#805d12]"><Icon className="h-5 w-5" /></span>
              <span className="text-sm font-semibold leading-snug text-[#38536c]">{label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-12" aria-labelledby="home-latest-jobs-heading">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div><p className="ipnia-eyebrow">Fresh opportunities</p><h3 id="home-latest-jobs-heading" className="mt-1 font-heading text-2xl font-bold text-[#17324d] sm:text-3xl">Latest Global Job Opportunities</h3><p className="mt-1 text-sm text-[#64758a]">Recent software developer jobs in India · updated from JSearch</p></div>
          <Link to="/global-careers?query=Software+Developer&country=in" className="inline-flex items-center gap-2 text-sm font-semibold text-sky-700 transition hover:text-[#9a6d0b]">View all jobs <ArrowRight className="h-4 w-4" /></Link>
        </div>
        {loadingJobs && <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((index) => <div key={index} className="h-56 animate-pulse rounded-2xl border border-slate-100 bg-white" />)}</div>}
        {!loadingJobs && jobs.length > 0 && <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{jobs.map((job) => (
          <article key={`${job.country}-${job.id}`} className="flex min-w-0 flex-col rounded-2xl border border-[#d8e3ec] bg-white p-5 shadow-[0_10px_28px_rgba(20,48,75,.06)] transition hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-lg">
            <div className="flex items-start gap-3">
              {job.companyLogo ? <img src={job.companyLogo} alt="" loading="lazy" className="h-11 w-11 shrink-0 rounded-xl border border-slate-100 bg-white object-contain p-1" /> : <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700"><Briefcase className="h-5 w-5" /></span>}
              <div className="min-w-0"><h4 className="line-clamp-2 font-heading text-lg font-bold leading-snug text-[#17324d]">{job.title}</h4><p className="mt-1 truncate text-sm text-[#52677d]">{job.company || job.publisher || "Company not specified"}</p></div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2 text-xs text-[#60758a]">
              {job.location && <span>{job.location}</span>}
              {job.employmentType && <span className="rounded-full bg-sky-50 px-2.5 py-1 font-medium text-sky-800">{job.employmentType}</span>}
              {job.remote && <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-800">Remote</span>}
            </div>
            {job.salary && <p className="mt-3 text-sm font-semibold text-[#805d12]">{job.salary}</p>}
            <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-[#52677d]">{job.snippet || "Explore the details and requirements on the original job page."}</p>
            <div className="mt-auto flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <span className="text-xs text-slate-500">{job.postedAt && !Number.isNaN(Date.parse(job.postedAt)) ? `Posted ${new Date(job.postedAt).toLocaleDateString()} · ${job.countryName}` : `${job.countryName || "India"} · JSearch`}</span>
              <div className="flex shrink-0 items-center gap-3">
                <Link to={`/global-careers/job/${job.country}/${job.id}`} state={{ job }} className="inline-flex items-center gap-1 text-sm font-semibold text-sky-700 hover:text-[#9a6d0b]">Details <ArrowRight className="h-4 w-4" /></Link>
                {job.link && <a href={job.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-semibold text-[#805d12] hover:text-sky-700">Apply <ExternalLink className="h-3.5 w-3.5" /></a>}
              </div>
            </div>
          </article>
        ))}</div>}
        {!loadingJobs && jobs.length === 0 && <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">{jobsError ? "Job previews are temporarily unavailable. Search Global Careers for current opportunities." : "No jobs are available for this preview right now."}</div>}
      </div>

      <div className="mt-12" aria-labelledby="home-career-countries-heading">
        <div className="mb-5"><p className="ipnia-eyebrow">Go global</p><h3 id="home-career-countries-heading" className="mt-1 font-heading text-2xl font-bold text-[#17324d] sm:text-3xl">Explore Career Opportunities Worldwide</h3></div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {homeCareerCountries.filter((item) => item.code !== "NL" && item.code !== "IE").map((item) => (
            <Link key={item.code} to={`/global-careers?query=Software+Developer&country=${item.code.toLowerCase()}`} className="group flex flex-col items-center gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-sm transition hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-md">
              <span aria-hidden="true" className="text-3xl">{item.flag}</span><span className="text-sm font-semibold text-[#38536c] group-hover:text-sky-700">{item.name}</span><span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700">Find Jobs <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-1" /></span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

const Index = () => {
  const departure = plusDaysISO(1);

  return (
    <div className="ipnia-page">
      <SEO
        title="Book Travel & Find Jobs Worldwide | IPNIA"
        description="Book flights and hotels, plan your journey, and explore real international job opportunities through IPNIA Global Careers."
        path="/"
        keywords="IPNIA flights, book hotels India, flight search, hotel booking, international jobs, jobs worldwide, Global Careers IPNIA"
        image="/assets/destinations/hero-travel.jpg"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "WebSite",
            name: "IPNIA",
            url: typeof window !== "undefined" ? window.location.origin : "https://ipnia.com",
            potentialAction: {
              "@type": "SearchAction",
              target: `${typeof window !== "undefined" ? window.location.origin : "https://ipnia.com"}/flights/search?from={from}&to={to}`,
              "query-input": "required name=from",
            },
          },
          {
            "@context": "https://schema.org",
            "@type": "Organization",
            name: "IPNIA",
            legalName: "Ipnia Services Pvt Ltd",
            url: typeof window !== "undefined" ? window.location.origin : "https://ipnia.com",
          },
        ]}
      />

      <BookingNav />

      <section id="booking" className="relative overflow-hidden pb-16 md:pb-24">
        <div className="absolute inset-0">
          <img
            src="/assets/destinations/hero-travel.jpg"
            alt="Your journey starts with IPNIA"
            className="ken-burns h-full w-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#07172a]/85 via-[#0d2742]/55 to-[#102c46]/20" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(226,181,82,0.18),transparent_55%)]" />
          <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#f4f7fb] to-transparent" />
        </div>

        <div className="relative mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
          <div className="grid gap-8 pb-8 lg:grid-cols-[.78fr_1.22fr] lg:items-center lg:gap-10 lg:pb-14">
          <div className="fade-in-up py-4 lg:py-12">
            <p className="text-xs font-bold uppercase tracking-[0.28em] text-[#f0ca72]">Flights · Hotels · Forex</p>
            <h1 className="mt-5 max-w-xl font-heading text-5xl font-bold leading-[1.04] text-white md:text-6xl lg:text-7xl">
              Your Journey Begins Here
            </h1>
            <p className="mt-5 max-w-xl text-xl font-medium text-white/90 md:text-2xl">
              Your Journey. Our Priority.
            </p>
            <p className="mt-4 max-w-lg text-sm leading-relaxed text-white/75 md:text-base">
              Book flights and hotels, and get support for every kind of journey through IPNIA's travel ecosystem.
            </p>
            <div className="mt-8 flex flex-wrap gap-3 text-xs text-white/90">
              {[
                "Domestic & international",
                "Secure checkout",
                "Expert travel support",
              ].map((chip) => (
                <span
                  key={chip}
                  className="rounded-full border border-white/25 bg-white/10 px-3 py-1.5 shadow-sm backdrop-blur transition hover:border-[#f0ca72]/60 hover:text-[#f0ca72]"
                >
                  {chip}
                </span>
              ))}
            </div>
          </div>
          <div className="fade-in-up stagger-2">
            <BookingSearchCard />
          </div>
          </div>
        </div>
      </section>

      <HomeGlobalCareersSection />

      <section className="ipnia-section py-12 md:py-16">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div><p className="ipnia-eyebrow">Offers</p><h2 className="mt-2 font-heading text-4xl font-bold text-[#17324d]">Find a journey worth taking</h2><p className="mt-2 text-[#5b6f83]">Explore current flight fares, hotel search and forex support.</p></div>
          <Link to="/deals" className="inline-flex items-center gap-2 text-sm font-semibold text-sky-700 hover:text-sky-900">View all deals <ArrowRight className="h-4 w-4" /></Link>
        </div>
        <div className="mb-7 flex flex-wrap gap-2" aria-label="Offer categories">
          {[{ label: "All Offers", href: "/deals", icon: BadgePercent }, { label: "Flights", href: "/deals#cheapest-flights", icon: Plane }, { label: "Hotels", href: "/hotels/search", icon: Hotel }, { label: "Forex", href: "/forex", icon: Wallet }].map(({ label, href, icon: Icon }, index) => <Link key={label} to={href} className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition hover:-translate-y-0.5 ${index === 0 ? "border-sky-600 bg-sky-600 text-white" : "border-slate-200 bg-white text-[#38536c] hover:border-sky-300"}`}><Icon className="h-4 w-4" />{label}</Link>)}
        </div>
      </section>
      <CheapestFlightDealCards compact />

      <TourPackagesSection />

      <section className="travel-bg-section relative border-y border-[#e2b552]/15 py-10">
        <div className="travel-bg-media">
          <img src="/assets/destinations/dest-dubai.jpg" alt="" aria-hidden className="ken-burns" />
        </div>
        <div className="travel-bg-overlay" />
        <div className="ipnia-section relative z-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
          {[
            "Multiple travel services",
            "Trusted travel support",
            "Competitive prices",
            "Secure booking",
          ].map((item) => (
            <div
              key={item}
              className="travel-hover flex items-center gap-3 rounded-2xl border border-white/10 bg-[#0c1a2e]/70 px-4 py-3.5 text-sm text-white/85 backdrop-blur-md"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e2b552]/15">
                <ShieldCheck className="h-4 w-4 text-[#e2b552]" />
              </span>
              {item}
            </div>
          ))}
        </div>
      </section>

      <section className="ipnia-section reveal-on-scroll py-20">
        <div className="mb-10 max-w-2xl">
          <p className="ipnia-eyebrow">Explore</p>
          <h2 className="mt-3 font-heading text-4xl font-bold text-white md:text-5xl">
            Popular Destinations
          </h2>
          <p className="mt-3 ipnia-subcopy">Explore destinations available through IPNIA flight search.</p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {destinations.map((city) => (
            <Link
              key={city.code}
              to={`/flights/search?from=DEL&to=${city.code}&departure=${departure}&travellers=1&cabin=economy&tripType=oneway`}
              className="travel-dest-card group aspect-[16/10]"
            >
              <img
                src={city.image}
                alt={city.name}
                loading="lazy"
                className="img-zoom h-full w-full object-cover"
              />
              <div className="travel-shine" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#071426]/82 via-[#071426]/18 to-transparent transition duration-500 group-hover:from-[#071426]/88" />
              <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-5">
                <div>
                  <p className="font-heading text-2xl font-bold text-white md:text-3xl">{city.name}</p>
                  <p className="mt-1 max-w-xs text-xs text-white/80">{city.description}</p>
                  <span className="mt-3 inline-flex items-center text-xs font-semibold text-[#e2b552]">Explore Now <ArrowRight className="ml-1 h-3.5 w-3.5 transition group-hover:translate-x-1" /></span>
                </div>
                <span className="translate-y-2 rounded-full bg-[#e2b552] px-2.5 py-1 text-[11px] font-bold text-[#0a1628] opacity-0 transition duration-300 group-hover:translate-y-0 group-hover:opacity-100">
                  {city.code}
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="travel-bg-section reveal-on-scroll relative py-20">
        <div className="travel-bg-media">
          <img src="/assets/destinations/dest-singapore.jpg" alt="" aria-hidden className="ken-burns" />
        </div>
        <div className="travel-bg-overlay" />
        <div className="ipnia-section relative z-10">
          <div className="mb-10 max-w-2xl">
            <p className="ipnia-eyebrow">Flights</p>
            <h2 className="mt-3 font-heading text-4xl font-bold text-white md:text-5xl">
              Popular Flight Routes
            </h2>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {routes.map((route) => (
              <Link
                key={route.label}
                to={`/flights/search?from=${route.from}&to=${route.to}&departure=${departure}&travellers=1&cabin=economy&tripType=oneway`}
                className="travel-route-card group"
              >
                <img
                  src={cityImage[route.to] || cityImage[route.from]}
                  alt=""
                  className="img-zoom absolute inset-0 h-full w-full object-cover opacity-45 transition duration-700 group-hover:opacity-60"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#071426]/88 via-[#10233a]/68 to-[#10233a]/22" />
                <div className="relative z-10 flex h-full flex-col justify-between p-6">
                  <div className="flex items-center gap-2 text-[#e2b552]">
                    <span className="route-plane flex h-9 w-9 items-center justify-center rounded-full bg-[#e2b552]/15">
                      <Plane className="h-4 w-4" />
                    </span>
                    <span className="text-[11px] font-semibold uppercase tracking-[0.2em]">Route</span>
                  </div>
                  <div>
                    <p className="font-heading text-2xl font-bold text-white">{route.label}</p>
                    <p className="mt-3 text-sm font-semibold text-[#e2b552]">Search live fares →</p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="ipnia-section reveal-on-scroll py-20">
        <div className="mb-10 flex items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="ipnia-eyebrow">Stays</p>
            <h2 className="mt-3 font-heading text-4xl font-bold text-white md:text-5xl">Popular Hotels</h2>
            <p className="mt-3 ipnia-subcopy">Handpicked stays with IPNIA travel support.</p>
          </div>
          <Button asChild variant="outline" className="ipnia-btn-navy hidden rounded-full sm:inline-flex">
            <Link to="/hotels/search">View all</Link>
          </Button>
        </div>
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {hotels.slice(0, 3).map((hotel) => (
            <article
              key={hotel.id}
              className="travel-hover group overflow-hidden rounded-2xl border border-white/15 bg-[#142a44]/95 shadow-travel"
            >
              <div className="aspect-[16/10] overflow-hidden">
                <img
                  src={hotel.image}
                  alt={hotel.name}
                  loading="lazy"
                  className="img-zoom h-full w-full object-cover"
                />
              </div>
              <div className="p-6">
                <div className="mb-2 flex items-start justify-between gap-2">
                  <h3 className="font-heading text-2xl font-bold text-white">{hotel.name}</h3>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#e2b552] px-2.5 py-1 text-xs font-bold text-[#0a1628]">
                    <Star className="h-3 w-3" /> {hotel.rating}
                  </span>
                </div>
                <p className="text-sm text-white/80">{hotel.location}</p>
                <p className="mt-4 text-sm text-white/75">Starting from</p>
                <p className="text-2xl font-bold text-[#e2b552]">
                  ₹ {hotel.priceFrom.toLocaleString("en-IN")}
                </p>
                <Button asChild className="ipnia-btn-gold mt-5 w-full rounded-xl">
                  <Link
                    to={`/hotels/search?destination=${hotel.city}&checkIn=${departure}&checkOut=${departure}&guests=2&rooms=1`}
                  >
                    View Hotel
                  </Link>
                </Button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <WhyBookWithUs />

      <section className="ipnia-section reveal-on-scroll py-20">
        <div className="mb-10 max-w-2xl">
          <p className="ipnia-eyebrow">Ecosystem</p>
          <h2 className="mt-3 font-heading text-4xl font-bold text-white md:text-5xl">Explore IPNIA</h2>
          <p className="mt-3 ipnia-subcopy">Beyond booking — purpose-led travel verticals.</p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {verticals.map((v) => (
            <Link
              key={v.href}
              to={v.href}
              className="travel-dest-card group relative min-h-[240px]"
            >
              <img src={v.image} alt="" className="img-zoom absolute inset-0 h-full w-full object-cover" />
              <div className="travel-shine" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#071426]/90 via-[#10233a]/60 to-[#10233a]/12 transition group-hover:via-[#10233a]/48" />
              <div className="relative z-10 flex h-full min-h-[240px] flex-col justify-end p-6">
                <v.icon className="mb-3 h-6 w-6 text-[#e2b552] transition group-hover:scale-110" />
                <h3 className="font-heading text-2xl font-bold text-white">{v.title}</h3>
                <p className="mt-2 text-sm text-white/85">{v.text}</p>
                <span className="mt-4 inline-flex items-center text-sm font-medium text-[#e2b552]">
                  Explore{" "}
                  <ArrowRight className="ml-1 h-3.5 w-3.5 transition group-hover:translate-x-1" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="ipnia-section reveal-on-scroll pb-24">
        <div className="ecosystem-cta travel-hover group relative overflow-hidden rounded-[1.75rem] border border-[#e2b552]/30 px-8 py-14 md:px-14 md:py-16">
          <div className="absolute inset-0">
            <img
              src="/assets/destinations/hotel-beach.jpg"
              alt=""
              className="img-zoom h-full w-full object-cover opacity-55"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0b1d32]/90 via-[#10243b]/78 to-[#10243b]/45" />
          </div>
          <div className="relative max-w-2xl">
            <p className="ipnia-eyebrow">More Than Just Booking</p>
            <h2 className="mt-4 font-heading text-4xl font-bold text-white md:text-5xl">
              Discover the complete IPNIA travel ecosystem
            </h2>
            <p className="mt-4 text-white/85 md:text-lg">
              IPNIA connects business, education, experiences, pilgrimage and forex services in one
              complete travel ecosystem.
            </p>
            <Button asChild size="lg" className="ipnia-btn-gold mt-8 rounded-full px-8">
              <Link to="/travel-ecosystem">
                Explore the IPNIA Travel Ecosystem <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <HomeInformationFooter />
      <SiteFooter />
      <StickyCTA label="Plan Your Journey" to="/plan-journey" />
    </div>
  );
};

export default Index;
