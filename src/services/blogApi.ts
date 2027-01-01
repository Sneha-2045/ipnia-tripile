import { getApiBase } from "@/lib/apiBase";
import { getAuthToken } from "@/lib/authApi";

export type BlogFaq = { question: string; answer: string };
export type BlogPost = {
  _id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  category: string;
  country?: string;
  author?: string;
  tags: string[];
  metaTitle: string;
  metaDescription: string;
  primaryKeyword: string;
  keywords: string[];
  featuredImage: string;
  featuredImageDescription?: string;
  imageAlt: string;
  faqs: BlogFaq[];
  sources: { title: string; url: string; publisher: string }[];
  internalLinks: { label: string; path: string }[];
  featured: boolean;
  status: "draft" | "published" | "unpublished";
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  wordCount?: number;
};

async function request<T>(path: string, options: RequestInit = {}, authenticated = false): Promise<T> {
  const token = authenticated ? getAuthToken() : null;
  const response = await fetch(`${getApiBase()}/api/blog${path}`, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.success === false) {
    const failedResult = Array.isArray(data.results) ? data.results.find((result: { success?: boolean; message?: string }) => !result.success) : null;
    throw new Error(data.message || failedResult?.message || `Blog API request failed (${response.status}).`);
  }
  return data as T;
}

export function listPublishedBlogs() {
  return request<{ success: true; posts: BlogPost[]; popular: BlogPost[]; categories: string[] }>("/?limit=100");
}
export function getPublishedBlog(slug: string) {
  return request<{ success: true; post: BlogPost; related: BlogPost[] }>(`/${encodeURIComponent(slug)}`);
}
export function getBlogAdminDashboard() {
  return request<{ success: true; dashboard: Record<string, unknown> }>("/admin/dashboard", {}, true);
}
export function getBlogAdminPosts() {
  return request<{ success: true; posts: BlogPost[] }>("/admin/posts", {}, true);
}
export function getBlogAdminLogs() {
  return request<{ success: true; activity: Record<string, unknown>[] }>("/admin/logs", {}, true);
}
export function getBlogOllamaStatus() {
  return request<{ success: true; configured: boolean; reachable?: boolean; model?: string; modelAvailable?: boolean; message?: string; image?: { configured?: boolean; reachable?: boolean; model?: string; message?: string } }>("/admin/connectivity", {}, true);
}
export function updateBlogAutomation(enabled: boolean) {
  return request<{ success: true; enabled: boolean }>("/admin/automation", { method: "PATCH", body: JSON.stringify({ enabled }) }, true);
}
export function updateBlogTopics(topics: string[]) {
  return request<{ success: true; topics: string[] }>("/admin/topics", { method: "PATCH", body: JSON.stringify({ topics }) }, true);
}
export function generateBlogs(count: 1 | 3) {
  return request<{ success: boolean; results: { success: boolean; message?: string; blog?: BlogPost }[] }>("/admin/generate", { method: "POST", body: JSON.stringify({ count }) }, true);
}
export function updateBlog(postId: string, patch: Partial<BlogPost>) {
  return request<{ success: true; post: BlogPost }>(`/admin/posts/${encodeURIComponent(postId)}`, { method: "PATCH", body: JSON.stringify(patch) }, true);
}
export function updateBlogStatus(postId: string, status: BlogPost["status"]) {
  return request<{ success: true; post: BlogPost }>(`/admin/posts/${encodeURIComponent(postId)}/status`, { method: "PATCH", body: JSON.stringify({ status }) }, true);
}
export function deleteBlog(postId: string) {
  return request<{ success: true }>(`/admin/posts/${encodeURIComponent(postId)}`, { method: "DELETE" }, true);
}
