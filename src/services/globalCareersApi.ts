import { getApiBase } from "@/lib/apiBase";
import { getAuthToken } from "@/lib/authApi";

export type GlobalCareerCountry = { code: string; name: string; configured: boolean; languages?: string[]; defaultLanguage?: string };
export type GlobalCareerJob = {
  id: string;
  title: string;
  location: string;
  snippet: string;
  salary: string;
  employmentType: string;
  source: string;
  link: string;
  company: string;
  updated: string;
  country: string;
  countryName: string;
  provider?: string;
  companyLogo?: string;
  publisher?: string;
  salaryPeriod?: string;
  description?: string;
  remote?: boolean;
  postedAt?: string;
  experienceYears?: number | null;
  education?: string;
  remote?: boolean;
  salaryMin?: number | null;
  salaryMax?: number | null;
  link?: string;
};
export type GlobalCareerAlert = {
  _id: string;
  keywords: string;
  country: string;
  countryName: string;
  city: string;
  category: string;
  createdAt: string;
};
export type GlobalCareerPreferences = {
  preferredCountries: string[];
  preferredCategories: string[];
  recentSearches: Array<{ keywords: string; country: string; countryName: string; location: string; searchedAt: string }>;
};
export type GlobalCareerSearchResponse = {
  jobs: GlobalCareerJob[];
  cursor: string | null;
  hasMore: boolean;
  numPages: number;
  pageSize: number;
  country: string;
  countryName: string;
  cached: boolean;
  stale?: boolean;
  quotaReached?: boolean;
  message?: string;
};

const endpoint = `${getApiBase()}/api/global-careers`;

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getAuthToken();
  const response = await fetch(`${endpoint}${path}`, {
    ...init,
    headers: {
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  let data: Record<string, unknown>;
  try {
    data = await response.json();
  } catch {
    throw new Error("The careers service returned an invalid response.");
  }
  if (!response.ok || data.success === false) {
    throw new Error(typeof data.message === "string" ? data.message : "The careers request could not be completed.");
  }
  return data as T;
}

export async function getGlobalCareerCountries() {
  return request<{ countries: GlobalCareerCountry[]; categories: string[] }>("/countries");
}

export type GlobalCareerSearchParams = { keywords: string; country: string; location?: string; language?: string; cursor?: string; num_pages?: number; date_posted?: string; work_from_home?: boolean; employment_types?: string[]; job_requirements?: string[]; radius?: number; exclude_job_publishers?: string; fields?: string };
export async function searchGlobalCareers(params: GlobalCareerSearchParams) {
  const query = new URLSearchParams({ keywords: params.keywords, country: params.country, num_pages: String(params.num_pages || 1) });
  for (const key of ["location", "language", "cursor", "date_posted", "exclude_job_publishers", "fields"] as const) if (params[key]) query.set(key, params[key]!);
  if (params.work_from_home) query.set("work_from_home", "true");
  if (params.radius) query.set("radius", String(params.radius));
  if (params.employment_types?.length) query.set("employment_types", params.employment_types.join(","));
  if (params.job_requirements?.length) query.set("job_requirements", params.job_requirements.join(","));
  return request<GlobalCareerSearchResponse>(`/search?${query.toString()}`);
}

export async function getGlobalCareerJob(country: string, id: string) {
  return request<{ job: GlobalCareerJob }>(`/job/${encodeURIComponent(country)}/${encodeURIComponent(id)}`);
}

export async function getSavedGlobalCareerJobs() {
  return request<{ jobs: GlobalCareerJob[] }>("/saved");
}

export async function saveGlobalCareerJob(job: GlobalCareerJob) {
  return request<{ job: GlobalCareerJob }>("/saved", { method: "POST", body: JSON.stringify(job) });
}

export async function removeSavedGlobalCareerJob(country: string, id: string) {
  return request<{ success: boolean }>(`/saved/${encodeURIComponent(country)}/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function getGlobalCareerAlerts() {
  return request<{ alerts: GlobalCareerAlert[] }>("/alerts");
}

export async function createGlobalCareerAlert(payload: { keywords: string; country: string; city?: string; category?: string }) {
  return request<{ alert: GlobalCareerAlert }>("/alerts", { method: "POST", body: JSON.stringify(payload) });
}

export async function deleteGlobalCareerAlert(id: string) {
  return request<{ success: boolean }>(`/alerts/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function getGlobalCareerPreferences() {
  return request<{ preferences: GlobalCareerPreferences }>("/preferences");
}

export async function saveGlobalCareerPreferences(payload: Pick<GlobalCareerPreferences, "preferredCountries" | "preferredCategories">) {
  return request<{ preferences: GlobalCareerPreferences }>("/preferences", { method: "PUT", body: JSON.stringify(payload) });
}
