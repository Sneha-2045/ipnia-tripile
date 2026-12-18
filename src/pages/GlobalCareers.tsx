import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft, ArrowRight, BriefcaseBusiness, Bookmark, BookmarkCheck, Building2,
  Check, ChevronLeft, ChevronRight, ExternalLink, Globe2, MapPin, Search,
  SlidersHorizontal, Trash2, UserRound, Users,
} from "lucide-react";
import SEO from "@/components/SEO";
import { PageShell } from "@/components/layout/PageShell";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import {
  createGlobalCareerAlert,
  deleteGlobalCareerAlert,
  getGlobalCareerAlerts,
  getGlobalCareerCountries,
  getGlobalCareerJob,
  getGlobalCareerPreferences,
  getSavedGlobalCareerJobs,
  removeSavedGlobalCareerJob,
  saveGlobalCareerJob,
  saveGlobalCareerPreferences,
  searchGlobalCareers,
  type GlobalCareerAlert,
  type GlobalCareerCountry,
  type GlobalCareerJob,
  type GlobalCareerPreferences,
  type GlobalCareerSearchResponse,
} from "@/services/globalCareersApi";

const fallbackCountries: GlobalCareerCountry[] = [
  { code: "IN", name: "India", configured: false },
  { code: "US", name: "United States", configured: false },
  { code: "GB", name: "United Kingdom", configured: false },
  { code: "CA", name: "Canada", configured: false },
  { code: "AU", name: "Australia", configured: false },
  { code: "AE", name: "United Arab Emirates", configured: false },
  { code: "DE", name: "Germany", configured: false },
  { code: "SG", name: "Singapore", configured: false },
  { code: "NL", name: "Netherlands", configured: false },
  { code: "IE", name: "Ireland", configured: false },
  { code: "NZ", name: "New Zealand", configured: false },
];

const careerCategories = [
  "Software Development", "Data Science and AI", "Engineering", "Finance and Accounting",
  "Healthcare", "Hospitality", "Marketing", "Business Management",
];
const jobTitleOptions = [
  "Software Engineer", "Software Developer", "Web Developer", "Data Analyst", "Data Scientist",
  "AI Engineer", "Product Manager", "Project Manager", "Business Analyst", "UX Designer",
  "Marketing Specialist", "Accountant", "Sales Executive", "Customer Support Specialist",
];
const employmentOptions = ["FULLTIME", "CONTRACTOR", "PARTTIME", "INTERN"];
const requirementOptions = ["under_3_years_experience", "more_than_3_years_experience", "no_experience", "no_degree"];
const emptyPreferences: GlobalCareerPreferences = { preferredCountries: [], preferredCategories: [], recentSearches: [] };

type Tab = "search" | "saved" | "alerts" | "preferences";

function GlobalCareerJobCard({
  job,
  saved,
  onSave,
}: {
  job: GlobalCareerJob;
  saved: boolean;
  onSave: (job: GlobalCareerJob) => void;
}) {
  return (
    <article className="rounded-2xl border border-[#d8e3ec] bg-white p-5 shadow-[0_10px_28px_rgba(20,48,75,.06)] transition hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-[0_16px_36px_rgba(20,48,75,.11)]">
      <div className="flex items-start justify-between gap-3">
        {job.companyLogo && <img src={job.companyLogo} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded-xl border border-slate-100 bg-white object-contain p-1" />}
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[.15em] text-sky-700">{job.countryName}</p>
          <h3 className="mt-1 font-heading text-xl font-bold leading-snug text-[#17324d]">{job.title}</h3>
        </div>
        <button type="button" aria-label={saved ? `Save ${job.title} status` : `Save ${job.title}`} onClick={() => onSave(job)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 text-[#526b80] transition hover:border-sky-300 hover:text-sky-700">
          {saved ? <BookmarkCheck className="h-4 w-4 text-sky-700" /> : <Bookmark className="h-4 w-4" />}
        </button>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-[#60758a]">
        {job.company && <span className="inline-flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5 text-[#9a6d0b]" />{job.company}</span>}
        {job.location && <span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-[#9a6d0b]" />{job.location}</span>}
        {job.employmentType && <span className="rounded-full bg-sky-50 px-2.5 py-1 font-medium text-sky-800">{job.employmentType}</span>}
        {job.remote && <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-800">Remote</span>}
        {job.experienceYears != null && <span>{job.experienceYears}+ years experience</span>}
        {job.publisher && <span>{job.publisher}</span>}
      </div>
      {job.salary && <p className="mt-3 text-sm font-semibold text-[#805d12]">{job.salary}</p>}
      {job.snippet && <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-[#52677d]">{job.snippet}</p>}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <p className="text-[11px] text-slate-500">
          {job.postedAt && !Number.isNaN(Date.parse(job.postedAt)) ? `Posted ${new Date(job.postedAt).toLocaleDateString()}` : job.updated && !Number.isNaN(Date.parse(job.updated)) ? `Updated ${new Date(job.updated).toLocaleDateString()}` : "Date not provided"}
          {job.source ? ` · ${job.source}` : ""}
        </p>
        <Link to={`/global-careers/job/${job.country}/${job.id}`} state={{ job }} className="inline-flex items-center gap-1.5 text-sm font-semibold text-sky-700 transition hover:text-[#9a6d0b]">
          View job <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </article>
  );
}

function GlobalCareerDetail({ job: initialJob }: { job?: GlobalCareerJob }) {
  const { country = "", id = "" } = useParams();
  const location = useLocation();
  const { user } = useAuth();
  const [job, setJob] = useState<GlobalCareerJob | undefined>(initialJob || (location.state as { job?: GlobalCareerJob } | null)?.job);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [savedError, setSavedError] = useState("");

  useEffect(() => {
    if (job) return;
    getGlobalCareerJob(country, id).then((result) => setJob(result.job)).catch((cause) => setError(cause instanceof Error ? cause.message : "This job could not be loaded."));
  }, [country, id, job]);

  const save = async () => {
    if (!job) return;
    try { await saveGlobalCareerJob(job); setSaved(true); setSavedError(""); }
    catch (cause) { setSavedError(cause instanceof Error ? cause.message : "Sign in to save this job."); }
  };

  return (
    <>
      <SEO title="International Job Details | Global Careers" description="Review international job details and continue to the original publisher to apply." path={`/global-careers/job/${country}/${id}`} noIndex />
      <section className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
        <Link to="/global-careers" className="inline-flex items-center gap-2 text-sm font-semibold text-sky-700 hover:text-[#9a6d0b]"><ArrowLeft className="h-4 w-4" />Back to Global Careers</Link>
        {job ? (
          <article className="mt-6 rounded-3xl border border-[#d9e4ed] bg-white p-6 shadow-[0_18px_50px_rgba(20,48,75,.1)] sm:p-9">
            <p className="text-xs font-semibold uppercase tracking-[.2em] text-sky-700">{job.countryName} opportunity</p>
            {job.companyLogo && <img src={job.companyLogo} alt="" className="mt-4 h-14 w-14 rounded-xl border border-slate-100 bg-white object-contain p-1" />}
            <h1 className="mt-3 font-heading text-3xl font-bold text-[#17324d] sm:text-4xl">{job.title}</h1>
            <div className="mt-4 flex flex-wrap gap-3 text-sm text-[#5a7085]">
              {job.company && <span className="inline-flex items-center gap-2"><Building2 className="h-4 w-4 text-[#9a6d0b]" />{job.company}</span>}
              {job.location && <span className="inline-flex items-center gap-2"><MapPin className="h-4 w-4 text-[#9a6d0b]" />{job.location}</span>}
              {job.employmentType && <span className="rounded-full bg-sky-50 px-3 py-1 text-sky-800">{job.employmentType}</span>}
              {job.remote && <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-800">Remote</span>}
              {job.publisher && <span>{job.publisher}</span>}
            </div>
            <div className="mt-7 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-[#f3f7fa] p-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Salary</p><p className="mt-1 text-sm font-semibold text-[#17324d]">{job.salary || "Not provided for this job"}</p></div>
              <div className="rounded-xl bg-[#f3f7fa] p-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Experience and education</p><p className="mt-1 text-sm text-[#52677d]">{[job.experienceYears != null ? `${job.experienceYears}+ years experience` : "", job.education].filter(Boolean).join(" · ") || "Not specified for this job"}{job.postedAt && !Number.isNaN(Date.parse(job.postedAt)) ? ` · posted ${new Date(job.postedAt).toLocaleDateString()}` : ""}</p></div>
            </div>
            <section className="mt-8">
              <h2 className="font-heading text-2xl font-bold text-[#17324d]">Job description</h2>
              <p className="mt-3 whitespace-pre-line text-sm leading-7 text-[#52677d]">{job.description || job.snippet || "No description excerpt was provided for this job."}</p>
              <p className="mt-3 text-xs text-slate-500">Job details are supplied by the search provider. Confirm requirements and application instructions with the original publisher.</p>
            </section>
            <div className="mt-8 flex flex-wrap gap-3 border-t border-slate-100 pt-6">
              <a href={job.link} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#e2b552] px-6 text-sm font-bold text-[#10253b] transition hover:bg-[#f0ca72]">
                Apply Now <ExternalLink className="h-4 w-4" />
              </a>
              {user && <Button type="button" variant="outline" onClick={() => void save()} className="h-11 rounded-full border-sky-200 text-sky-800 hover:bg-sky-50">{saved ? <Check className="mr-2 h-4 w-4" /> : <Bookmark className="mr-2 h-4 w-4" />}{saved ? "Saved" : "Save Job"}</Button>}
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-500">You’ll continue to the external job post at {job.source || "the original publisher"}. Applications are submitted on that site; IPNIA does not receive or submit your application.</p>
            {savedError && <p role="status" className="mt-2 text-sm text-rose-700">{savedError}</p>}
          </article>
        ) : error ? (
          <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950"><p>{error}</p><p className="mt-2">Search again to refresh this job result.</p></div>
        ) : <div className="mt-6 h-64 animate-pulse rounded-3xl bg-white" aria-label="Loading job details" />}
      </section>
    </>
  );
}

export default function GlobalCareers() {
  const { country: detailCountry, id: detailId } = useParams();
  if (detailCountry && detailId) return <PageShell className="global-careers-page"><GlobalCareerDetail /></PageShell>;
  return <GlobalCareersSearchPage />;
}

function GlobalCareersSearchPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const routeLocation = useLocation();
  const initialParams = new URLSearchParams(routeLocation.search);
  const [initialQuery] = useState(() => initialParams.get("query") || initialParams.get("keywords") || "");
  const appliedRouteSearch = useRef("");
  const [countries, setCountries] = useState<GlobalCareerCountry[]>(fallbackCountries);
  const [titleSelection, setTitleSelection] = useState(initialQuery ? "Other" : "");
  const [keywords, setKeywords] = useState(initialQuery);
  const [country, setCountry] = useState((initialParams.get("country") || "IN").toUpperCase());
  const [location, setLocation] = useState(initialParams.get("location") || "");
  const [page, setPage] = useState(1);
  const [employment, setEmployment] = useState("");
  const [requirements, setRequirements] = useState<string[]>([]);
  const [datePosted, setDatePosted] = useState("");
  const [radius, setRadius] = useState("");
  const [excludedPublishers, setExcludedPublishers] = useState("");
  const [cursorStack, setCursorStack] = useState<string[]>([]);
  const [remoteOnly, setRemoteOnly] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [searchResult, setSearchResult] = useState<GlobalCareerSearchResponse | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("search");
  const [savedJobs, setSavedJobs] = useState<GlobalCareerJob[]>([]);
  const [alerts, setAlerts] = useState<GlobalCareerAlert[]>([]);
  const [preferences, setPreferences] = useState<GlobalCareerPreferences>(emptyPreferences);
  const [accountError, setAccountError] = useState("");
  const [accountMessage, setAccountMessage] = useState("");
  const [accountLoading, setAccountLoading] = useState(false);

  useEffect(() => {
    getGlobalCareerCountries().then((result) => setCountries(result.countries)).catch(() => setCountries(fallbackCountries));
  }, []);

  const loadAccount = useCallback(async () => {
    if (!user) return;
    setAccountLoading(true);
    setAccountError("");
    try {
      const [saved, alertResult, preferenceResult] = await Promise.all([
        getSavedGlobalCareerJobs(), getGlobalCareerAlerts(), getGlobalCareerPreferences(),
      ]);
      setSavedJobs(saved.jobs);
      setAlerts(alertResult.alerts);
      setPreferences(preferenceResult.preferences);
    } catch (error) {
      setAccountError(error instanceof Error ? error.message : "Could not load your career account data.");
    } finally { setAccountLoading(false); }
  }, [user]);

  useEffect(() => { void loadAccount(); }, [loadAccount]);

  const currentCountry = countries.find((item) => item.code === country) || fallbackCountries.find((item) => item.code === country)!;

  const runSearch = async (event?: FormEvent<HTMLFormElement>, nextPage = 1, category = "", cursor?: string, rememberCursor = true) => {
    event?.preventDefault();
    const query = category ? category : keywords.trim();
    if (!query) { setSearchError("Enter a job title or keyword to search."); return; }
    setSearching(true); setSearchError(""); setPage(nextPage); setActiveTab("search");
    try {
      if (nextPage === 1) setCursorStack([]);
      const result = await searchGlobalCareers({ keywords: query, country, location: location.trim(), language: countries.find((c) => c.code === country)?.defaultLanguage, num_pages: 1, cursor, date_posted: datePosted || undefined, work_from_home: remoteOnly, employment_types: employment ? [employment] : undefined, job_requirements: requirements.length ? requirements : undefined, radius: radius ? Number(radius) : undefined, exclude_job_publishers: excludedPublishers.trim() || undefined });
      if (cursor && rememberCursor) setCursorStack((stack) => [...stack, cursor]);
      setSearchResult(result);
    } catch (error) {
      setSearchResult(null);
      setSearchError(error instanceof Error ? error.message : "Job search is temporarily unavailable.");
    } finally { setSearching(false); }
  };

  useEffect(() => {
    const params = new URLSearchParams(routeLocation.search);
    const query = params.get("query") || params.get("keywords") || "";
    if (!query || appliedRouteSearch.current === routeLocation.search) return;
    appliedRouteSearch.current = routeLocation.search;
    const selectedCountry = (params.get("country") || "IN").toUpperCase();
    const selectedLocation = params.get("location") || "";
    const employmentTypes = (params.get("employment_types") || "").split(",").filter(Boolean);
    const jobRequirements = (params.get("job_requirements") || "").split(",").filter(Boolean);
    const datePosted = params.get("date_posted") || "";
    const remoteOnly = params.get("work_from_home") === "true";
    const radius = params.get("radius") || "";
    const publishers = params.get("exclude_job_publishers") || "";
    const numPages = Number(params.get("num_pages") || 1);
    const cursor = params.get("cursor") || undefined;
    const fields = params.get("fields") || undefined;
    setKeywords(query); setTitleSelection("Other"); setCountry(selectedCountry); setLocation(selectedLocation);
    setEmployment(employmentTypes[0] || ""); setRequirements(jobRequirements); setDatePosted(datePosted);
    setRemoteOnly(remoteOnly); setRadius(radius); setExcludedPublishers(publishers); setSearching(true); setSearchError(""); setActiveTab("search");
    void searchGlobalCareers({ keywords: query, country: selectedCountry, location: selectedLocation, cursor, num_pages: Number.isInteger(numPages) && numPages >= 1 && numPages <= 20 ? numPages : 1, date_posted: datePosted || undefined, work_from_home: remoteOnly, employment_types: employmentTypes.length ? employmentTypes : undefined, job_requirements: jobRequirements.length ? jobRequirements : undefined, radius: radius ? Number(radius) : undefined, exclude_job_publishers: publishers || undefined, fields })
      .then((result) => { setPage(1); setCursorStack([]); setSearchResult(result); })
      .catch((error) => { setSearchResult(null); setSearchError(error instanceof Error ? error.message : "Job search is temporarily unavailable."); })
      .finally(() => setSearching(false));
  }, [routeLocation.search]);

  const visibleJobs = useMemo(() => searchResult?.jobs || [], [searchResult]);

  const saveJob = async (job: GlobalCareerJob) => {
    if (!user) { navigate("/login"); return; }
    try {
      await saveGlobalCareerJob(job);
      setSavedJobs((current) => current.some((saved) => saved.id === job.id && saved.country === job.country) ? current : [job, ...current]);
      setAccountMessage("Job saved to your account."); setAccountError("");
    } catch (error) { setAccountError(error instanceof Error ? error.message : "Could not save this job."); }
  };

  const removeSaved = async (job: GlobalCareerJob) => {
    try {
      await removeSavedGlobalCareerJob(job.country, job.id);
      setSavedJobs((current) => current.filter((saved) => !(saved.id === job.id && saved.country === job.country)));
    } catch (error) { setAccountError(error instanceof Error ? error.message : "Could not remove this job."); }
  };

  const createAlert = async () => {
    if (!user) { navigate("/login"); return; }
    const alertKeywords = keywords.trim();
    if (!alertKeywords) { setAccountError("Enter a job title or keyword before saving an alert."); return; }
    try {
      const result = await createGlobalCareerAlert({ keywords: alertKeywords, country, city: location.trim() });
      setAlerts((current) => [result.alert, ...current]); setAccountMessage("Job search saved as an alert."); setAccountError(""); setActiveTab("alerts");
    } catch (error) { setAccountError(error instanceof Error ? error.message : "Could not save this alert."); }
  };

  const deleteAlert = async (alert: GlobalCareerAlert) => {
    try { await deleteGlobalCareerAlert(alert._id); setAlerts((current) => current.filter((item) => item._id !== alert._id)); }
    catch (error) { setAccountError(error instanceof Error ? error.message : "Could not remove this alert."); }
  };

  const togglePreference = async (kind: "preferredCountries" | "preferredCategories", value: string) => {
    const current = preferences[kind];
    const next = current.includes(value) ? current.filter((item) => item !== value) : [...current, value];
    const draft = { ...preferences, [kind]: next };
    setPreferences(draft);
    try {
      await saveGlobalCareerPreferences({ preferredCountries: draft.preferredCountries, preferredCategories: draft.preferredCategories });
      setAccountMessage("Preferences saved."); setAccountError("");
    } catch (error) { setAccountError(error instanceof Error ? error.message : "Could not save preferences."); }
  };


  return (
    <PageShell className="global-careers-page">
      <SEO
        title="Global Careers | International Job Search with IPNIA"
        description="Search international job opportunities across the United States, United Kingdom, Canada, Australia and more through IPNIA Global Careers."
        path="/global-careers"
        keywords="international jobs, jobs abroad for Indians, global careers, overseas jobs, remote international jobs"
      />
      <section className="career-hero bg-[radial-gradient(ellipse_at_85%_15%,rgba(77,151,202,.28),transparent_38%),linear-gradient(118deg,#08192d_0%,#123a5b_58%,#245e80_100%)]">
        <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-12 sm:px-6 md:py-16 lg:grid-cols-[1.05fr_.95fr] lg:px-8 lg:py-20">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold uppercase tracking-[.16em] text-[#f0ca72]"><Globe2 className="h-4 w-4" />Global Careers by IPNIA</p>
            <h1 className="mt-5 max-w-3xl font-heading text-4xl font-bold leading-tight text-white md:text-5xl lg:text-6xl">Find Your Dream Job Anywhere in the World</h1>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-white/80 md:text-lg">Explore international career opportunities and take the next step towards your global career.</p>
            <div className="mt-7 flex flex-wrap gap-2 text-xs text-white/75"><span className="rounded-full border border-white/20 px-3 py-1.5">International opportunities</span><span className="rounded-full border border-white/20 px-3 py-1.5">Jobs from JSearch</span><span className="rounded-full border border-white/20 px-3 py-1.5">Apply on the original job post</span></div>
          </div>
          <div className="rounded-3xl border border-white/20 bg-white/10 p-5 shadow-2xl backdrop-blur-lg sm:p-6">
            <div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#e2b552] text-[#10253b]"><Search className="h-5 w-5" /></span><div><p className="font-heading text-xl font-bold text-white">Start your international job search</p><p className="text-sm text-white/65">Search by role, country and city.</p></div></div>
            <form onSubmit={(event) => void runSearch(event)} className="mt-5 grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-white/90 sm:col-span-2">Job title<select value={titleSelection} onChange={(event) => { const value = event.target.value; setTitleSelection(value); if (value !== "Other") setKeywords(value); else setKeywords(""); }} required className="career-input mt-1.5"><option value="" disabled>Select a job title</option>{jobTitleOptions.map((title) => <option key={title} value={title}>{title}</option>)}<option value="Other">Other title or keywords…</option></select></label>
              {titleSelection === "Other" && <label className="text-xs font-semibold text-white/90 sm:col-span-2">Custom title or keywords<input value={keywords} onChange={(event) => setKeywords(event.target.value)} maxLength={160} required placeholder="e.g. software engineer" className="career-input mt-1.5" /></label>}
              <label className="text-xs font-semibold text-white/90">Country<select value={country} onChange={(event) => setCountry(event.target.value)} className="career-input mt-1.5">{countries.map((item) => <option key={item.code} value={item.code}>{item.name}{item.configured ? "" : " · setup required"}</option>)}</select></label>
              <label className="text-xs font-semibold text-white/90">City or location<input value={location} onChange={(event) => setLocation(event.target.value)} maxLength={120} placeholder="Any location in country" className="career-input mt-1.5" /></label>
              <Button type="submit" disabled={searching} className="ipnia-btn-gold h-12 rounded-xl font-bold sm:col-span-2">{searching ? "Searching for jobs…" : "Search Jobs"}<ArrowRight className="ml-2 h-4 w-4" /></Button>
            </form>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-9 sm:px-6 lg:px-8">
        <section aria-labelledby="global-career-countries-heading">
          <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[.18em] text-[#9a6d0b]">Explore by destination</p><h2 id="global-career-countries-heading" className="mt-1 font-heading text-2xl font-bold text-[#17324d]">Popular countries</h2></div><p className="text-xs text-slate-500">Searches use the configured JSearch country and language.</p></div>
          <div className="mt-4 flex gap-2 overflow-x-auto pb-2">
            {countries.map((item) => (
              <button key={item.code} type="button" title={`Search jobs in ${item.name}`} onClick={() => { setCountry(item.code); if (keywords.trim()) void runSearch(undefined, 1); }} className={`shrink-0 rounded-full border px-3.5 py-2 text-xs font-semibold transition ${country === item.code ? "border-sky-600 bg-sky-600 text-white" : "border-slate-200 bg-white text-[#38536c] hover:border-sky-300 hover:text-sky-700"}`}>
                {item.name}
              </button>
            ))}
          </div>
        </section>

        <section className="mt-8 rounded-2xl border border-[#d9e3ec] bg-white p-4 sm:p-5" aria-labelledby="international-career-categories-heading">
          <div className="flex items-center gap-2"><BriefcaseBusiness className="h-4 w-4 text-[#9a6d0b]" /><h2 id="international-career-categories-heading" className="font-semibold text-[#17324d]">Popular international careers</h2></div>
          <p className="mt-1 text-xs text-slate-500">Choose a category to search current JSearch jobs. These are live searches, not static job offers.</p>
          <div className="mt-3 flex flex-wrap gap-2">{careerCategories.map((category) => <button key={category} onClick={() => { setTitleSelection("Other"); setKeywords(category); void runSearch(undefined, 1, category); }} type="button" className="rounded-full border border-slate-200 bg-[#f7fafc] px-3 py-1.5 text-xs font-medium text-[#38536c] transition hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700">{category}</button>)}</div>
        </section>

        <section className="mt-8" aria-labelledby="international-jobs-heading">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div><p className="text-xs font-semibold uppercase tracking-[.18em] text-[#9a6d0b]">Your career workspace</p><h2 id="international-jobs-heading" className="mt-1 font-heading text-3xl font-bold text-[#17324d]">International job opportunities</h2></div>
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Career workspace">
              {[{ id: "search" as const, label: "Search Jobs" }, { id: "saved" as const, label: "Saved Jobs" }, { id: "alerts" as const, label: "Job Alerts" }, { id: "preferences" as const, label: "My Preferences" }].map((tab) => <button key={tab.id} role="tab" aria-selected={activeTab === tab.id} onClick={() => { setActiveTab(tab.id); setAccountMessage(""); if (tab.id !== "search" && user) void loadAccount(); }} className={`rounded-full px-3 py-2 text-xs font-semibold transition ${activeTab === tab.id ? "bg-[#17324d] text-white" : "border border-slate-200 bg-white text-[#466078] hover:border-sky-300 hover:text-sky-700"}`}>{tab.label}</button>)}
            </div>
          </div>

          {!user && activeTab !== "search" && <div className="mt-5 rounded-2xl border border-sky-100 bg-sky-50 p-5 text-sm text-[#35536c]"><p className="font-semibold text-[#17324d]">Sign in to use your career workspace.</p><p className="mt-1">Save jobs, keep search preferences and create saved job alerts with your IPNIA account.</p><Link to="/login" className="mt-3 inline-flex items-center gap-1 font-semibold text-sky-700 hover:text-[#9a6d0b]">Sign In <ArrowRight className="h-4 w-4" /></Link></div>}
          {accountError && activeTab !== "search" && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{accountError}</p>}
          {accountMessage && <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{accountMessage}</p>}

          {activeTab === "search" && <>
            <div className="mt-5 rounded-2xl border border-[#d8e3ec] bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#17324d]"><SlidersHorizontal className="h-4 w-4 text-sky-700" />Refine search</div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="text-xs font-medium text-[#52677d]">Employment type<select value={employment} onChange={(event) => setEmployment(event.target.value)} className="career-input mt-1.5"><option value="">All types</option>{employmentOptions.map((item) => <option key={item} value={item}>{item.replaceAll("_", " ").toLowerCase()}</option>)}</select></label>
                <label className="text-xs font-medium text-[#52677d]">Date posted<select value={datePosted} onChange={(event) => setDatePosted(event.target.value)} className="career-input mt-1.5"><option value="">Any time</option><option value="today">Today</option><option value="3days">Last 3 days</option><option value="week">Last week</option><option value="month">Last month</option></select></label>
                <label className="text-xs font-medium text-[#52677d]">Experience requirement<select value={requirements.find((item) => item !== "no_degree") || ""} onChange={(event) => setRequirements((current) => [...current.filter((item) => item === "no_degree"), ...(event.target.value ? [event.target.value] : [])])} className="career-input mt-1.5"><option value="">Any experience</option>{requirementOptions.filter((item) => item !== "no_degree").map((item) => <option key={item} value={item}>{item.replaceAll("_", " ")}</option>)}</select></label>
                <label className="text-xs font-medium text-[#52677d]">Distance radius (km)<input type="number" min="1" max="500" value={radius} onChange={(event) => setRadius(event.target.value)} placeholder="Any distance" className="career-input mt-1.5" /></label>
                <Button type="button" onClick={() => void runSearch(undefined, 1)} disabled={searching} variant="outline" className="mt-auto h-11 rounded-xl border-sky-200 text-sky-800 hover:bg-sky-50">Update results</Button>
              </div>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#52677d]">
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={remoteOnly} onChange={(event) => setRemoteOnly(event.target.checked)} className="accent-sky-600" />Remote jobs only</label>
                <label className="inline-flex items-center gap-2"><input type="checkbox" checked={requirements.includes("no_degree")} onChange={(event) => setRequirements((current) => event.target.checked ? [...current.filter((item) => item !== "no_degree"), "no_degree"] : current.filter((item) => item !== "no_degree"))} className="accent-sky-600" />No degree required</label>
                <label className="inline-flex min-w-64 flex-1 items-center gap-2">Exclude publishers<input value={excludedPublishers} onChange={(event) => setExcludedPublishers(event.target.value)} maxLength={1000} placeholder="Comma-separated names" className="career-input h-9" /></label>
              </div>
              <p className="mt-2 text-[11px] text-slate-500">Filters are sent to JSearch and may reduce available results.</p>
            </div>

            <div className="mt-6 flex flex-wrap items-end justify-between gap-3"><div><h3 className="font-heading text-2xl font-bold text-[#17324d]">{searchResult ? `${visibleJobs.length} matching jobs on this page` : "Search to see current jobs"}</h3>{searchResult && <p className="mt-1 text-xs text-slate-500">Page {page} · {searchResult.cached ? "cached results" : "JSearch results"}</p>}</div><Button type="button" onClick={() => void createAlert()} variant="outline" className="rounded-full border-sky-200 text-sky-800 hover:bg-sky-50"><Bookmark className="mr-2 h-4 w-4" />Save search as alert</Button></div>

            {searchResult?.message && <div role="status" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">{searchResult.message}</div>}

            {searching && <div className="mt-5 grid gap-4 md:grid-cols-2">{[0, 1, 2, 3].map((item) => <div key={item} className="h-52 animate-pulse rounded-2xl border border-slate-100 bg-white" />)}</div>}
            {!searching && searchError && <div role="alert" className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950"><p className="font-semibold">Job search unavailable</p><p className="mt-1">{searchError}</p>{!currentCountry.configured && <p className="mt-2 text-xs">JSearch server credentials are not configured.</p>}</div>}
            {!searching && !searchError && searchResult && visibleJobs.length === 0 && <div className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"><Users className="mx-auto h-8 w-8 text-slate-400"/><h3 className="mt-3 font-semibold text-[#17324d]">No jobs match these filters</h3><p className="mt-1 text-sm text-slate-600">Try a broader keyword or clear one of the result filters.</p></div>}
            {!searching && !searchError && searchResult && visibleJobs.length > 0 && <div className="mt-5 grid gap-4 md:grid-cols-2">{visibleJobs.map((job) => <GlobalCareerJobCard key={`${job.country}-${job.id}`} job={job} saved={savedJobs.some((saved) => saved.id === job.id && saved.country === job.country)} onSave={(item) => void saveJob(item)} />)}</div>}
            {!searching && searchResult && (page > 1 || searchResult.hasMore) && <div className="mt-6 flex items-center justify-center gap-3"><Button type="button" variant="outline" disabled={page <= 1 || searching} onClick={() => { const previousCursor = cursorStack.at(-2); setCursorStack((stack) => stack.slice(0, -1)); void runSearch(undefined, page - 1, "", previousCursor, false); }} className="rounded-full"><ChevronLeft className="mr-1 h-4 w-4" />Previous</Button><span className="text-xs text-slate-600">Page {page}</span><Button type="button" variant="outline" disabled={!searchResult.hasMore || searching} onClick={() => void runSearch(undefined, page + 1, "", searchResult.cursor || undefined)} className="rounded-full">Next<ChevronRight className="ml-1 h-4 w-4" /></Button></div>}
            {searchResult && <p className="mt-5 text-xs leading-relaxed text-slate-500">Job details and summaries are provided by JSearch. Availability may change. Apply through the original job post; IPNIA does not submit applications or confirm employment terms.</p>}
          </>}

          {activeTab === "saved" && user && <div className="mt-5">{accountLoading ? <div className="h-32 animate-pulse rounded-2xl bg-white" /> : savedJobs.length ? <div className="grid gap-4 md:grid-cols-2">{savedJobs.map((job) => <div key={`${job.country}-${job.id}`}><GlobalCareerJobCard job={job} saved onSave={() => void removeSaved(job)} /><button type="button" onClick={() => void removeSaved(job)} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-rose-700"><Trash2 className="h-3.5 w-3.5" />Remove saved job</button></div>)}</div> : <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">No saved jobs yet. Save a job from search results.</p>}</div>}

          {activeTab === "alerts" && user && <div className="mt-5">{accountLoading ? <div className="h-32 animate-pulse rounded-2xl bg-white" /> : alerts.length ? <div className="space-y-3">{alerts.map((alert) => <article key={alert._id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4"><div><h3 className="font-semibold text-[#17324d]">{alert.keywords}</h3><p className="mt-1 text-xs text-slate-600">{[alert.city, alert.countryName].filter(Boolean).join(" · ")}</p><p className="mt-1 text-[11px] text-slate-500">Saved search only. Email notifications are not enabled.</p></div><button type="button" aria-label="Delete saved job alert" onClick={() => void deleteAlert(alert)} className="rounded-full p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700"><Trash2 className="h-4 w-4" /></button></article>)}</div> : <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">You have no saved job alerts. Search for a role and save the search.</p>}</div>}

          {activeTab === "preferences" && user && <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-5"><h3 className="font-semibold text-[#17324d]">Preferred countries</h3><div className="mt-3 grid gap-2 sm:grid-cols-2">{countries.map((item) => <label key={item.code} className="flex items-center gap-2 text-sm text-[#52677d]"><input type="checkbox" checked={preferences.preferredCountries.includes(item.code)} onChange={() => void togglePreference("preferredCountries", item.code)} className="accent-sky-600" />{item.name}</label>)}</div></section>
            <section className="rounded-2xl border border-slate-200 bg-white p-5"><h3 className="font-semibold text-[#17324d]">Preferred job categories</h3><div className="mt-3 grid gap-2 sm:grid-cols-2">{careerCategories.map((category) => <label key={category} className="flex items-center gap-2 text-sm text-[#52677d]"><input type="checkbox" checked={preferences.preferredCategories.includes(category)} onChange={() => void togglePreference("preferredCategories", category)} className="accent-sky-600" />{category}</label>)}</div></section>
            <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-2"><h3 className="font-semibold text-[#17324d]">Recent searches</h3>{preferences.recentSearches.length ? <ul className="mt-3 flex flex-wrap gap-2">{preferences.recentSearches.map((item, index) => <li key={`${item.searchedAt}-${index}`}><button onClick={() => { setTitleSelection("Other"); setKeywords(item.keywords); setCountry(item.country); setLocation(item.location); setActiveTab("search"); void searchGlobalCareers({ keywords: item.keywords, country: item.country, location: item.location }).then(setSearchResult).catch((error) => setSearchError(error.message)); }} className="rounded-full bg-sky-50 px-3 py-1.5 text-xs font-medium text-sky-800 hover:bg-sky-100">{item.keywords} · {item.countryName}{item.location ? ` · ${item.location}` : ""}</button></li>)}</ul> : <p className="mt-2 text-sm text-slate-600">Searches made while signed in will appear here.</p>}</section>
          </div>}
        </section>

        <section className="mt-12 rounded-2xl border border-sky-100 bg-gradient-to-r from-[#edf7fd] to-white p-5 sm:p-7" aria-labelledby="global-careers-info-heading">
          <div className="flex items-start gap-3"><Globe2 className="mt-1 h-5 w-5 shrink-0 text-sky-700"/><div><h2 id="global-careers-info-heading" className="font-heading text-2xl font-bold text-[#17324d]">International opportunities for Indian job seekers</h2><p className="mt-2 max-w-4xl text-sm leading-relaxed text-[#52677d]">Explore current jobs across countries and review each employer’s requirements on the source page. Visa sponsorship and relocation filters only match wording present in the returned job description; they are not confirmation of eligibility, sponsorship or relocation benefits.</p></div></div>
        </section>
      </div>
    </PageShell>
  );
}
