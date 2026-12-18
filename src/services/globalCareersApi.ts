import { getApiBase } from "@/lib/apiBase";
import { getAuthToken } from "@/lib/authApi";

export type GlobalCareerCountry = { code: string; name: string; configured: boolean };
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
  totalCount: number;
  page: number;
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

export async function searchGlobalCareers(params: { keywords: string; country: string; location?: string; page?: number; salary?: number }) {
  const query = new URLSearchParams({ keywords: params.keywords, country: params.country, page: String(params.page || 1) });
  if (params.location) query.set("location", params.location);
  if (params.salary) query.set("salary", String(params.salary));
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
