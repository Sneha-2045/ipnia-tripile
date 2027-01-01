import { useCallback, useEffect, useState } from "react";
import { Activity, Bot, Check, LoaderCircle, RefreshCw, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import IntegrationStatus from "./IntegrationStatus";
import {
  deleteBlog, generateBlogs, getBlogAdminDashboard, getBlogAdminLogs, getBlogAdminPosts,
  getBlogOllamaStatus, updateBlog, updateBlogAutomation, updateBlogStatus,
  updateBlogTopics,
  type BlogPost,
} from "@/services/blogApi";

type Dashboard = {
  totalGenerated: number;
  totalPublished: number;
  failedGenerations: number;
  blogsPublishedToday: number;
  dailyTarget: number;
  automationEnabled: boolean;
  recent: { _id: string; status: string; topic: string; error: string; createdAt: string; attemptCount: number; slot: string; blogId?: { title: string; slug: string } | null }[];
  ollamaConfigured: boolean;
  imageConfigured: boolean;
  blogsPublishedThisMonth: number;
  topics: string[];
  schedule: string[];
};
type LogItem = { _id: string; status: string; topic: string; error: string; trigger: string; slot: string; createdAt: string; attemptCount: number; blogId?: { title: string; slug: string } | null };

function nextSchedule(schedule: string[]) {
  const now = new Date();
  const local = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
  const next = schedule.find((time) => time > local) || schedule[0];
  return `${next || "09:00"} IST`;
}

export default function BlogAutomationAdmin() {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [logs, setLogs] = useState<LogItem[]>([]);
  const [ollama, setOllama] = useState<{ reachable: boolean; model?: string; modelAvailable?: boolean; message?: string; image?: { configured?: boolean; reachable?: boolean; model?: string; message?: string } } | null>(null);
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [drafts, setDrafts] = useState<Record<string, Partial<BlogPost>>>({});
  const [topicText, setTopicText] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const dashboardResult = await getBlogAdminDashboard();
      setDashboard(dashboardResult.dashboard as Dashboard);
      setTopicText(((dashboardResult.dashboard as Dashboard).topics || []).join("\n"));
      setAuthorized(true);
      const [postResult, logResult, connectivity] = await Promise.all([
      getBlogAdminPosts(), getBlogAdminLogs(), getBlogOllamaStatus().catch((error) => ({ success: false as const, configured: false, reachable: false, model: undefined, modelAvailable: false, image: undefined, message: error.message })),
      ]);
      setPosts(postResult.posts);
      setLogs(logResult.activity as LogItem[]);
      setOllama({ reachable: Boolean(connectivity.reachable && connectivity.modelAvailable), model: connectivity.model, modelAvailable: connectivity.modelAvailable, image: connectivity.image, message: connectivity.message || (connectivity.reachable && !connectivity.modelAvailable ? `Ollama is reachable, but ${connectivity.model} is not installed.` : undefined) });
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Unable to load the blog dashboard.";
      setAuthorized(!reason.includes("Administrator access required") && !reason.includes("Authentication required") && !reason.includes("Session expired"));
      setMessage(reason);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const generate = async (count: 1 | 3) => {
    setBusy(true); setMessage("");
    try {
      const result = await generateBlogs(count);
      const successes = result.results.filter((item) => item.success).length;
      setMessage(`${successes} article${successes === 1 ? "" : "s"} generated and published.`);
      await refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Generation failed. Check the recent activity logs."); await refresh(); }
    finally { setBusy(false); }
  };

  const toggleAutomation = async () => {
    if (!dashboard) return;
    setBusy(true); setMessage("");
    try { await updateBlogAutomation(!dashboard.automationEnabled); await refresh(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not update automation."); }
    finally { setBusy(false); }
  };

  const savePost = async (post: BlogPost) => {
    setBusy(true); setMessage("");
    try { await updateBlog(post._id, drafts[post._id] || {}); setDrafts((current) => { const copy = { ...current }; delete copy[post._id]; return copy; }); setMessage("Article changes saved."); await refresh(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not save article."); }
    finally { setBusy(false); }
  };

  if (loading && authorized === null) return <section className="mt-8 rounded-2xl border border-white/10 bg-[#0c1a2e] p-6 text-white/70"><LoaderCircle className="mr-2 inline h-4 w-4 animate-spin"/>Checking blog administrator access…</section>;
  if (authorized === false) return <section className="mt-8 rounded-2xl border border-white/10 bg-[#0c1a2e] p-6"><h2 className="font-heading text-2xl font-bold text-white">Blog Automation</h2><p className="mt-2 text-sm text-white/65">This section is available to site administrators. Ask an administrator to provision your account if you need access.</p></section>;
  if (loading && !dashboard) return <section className="mt-8 rounded-2xl bg-[#0c1a2e] p-6 text-white/70">Loading blog automation dashboard…</section>;

  return <section className="mt-8 rounded-2xl border border-[#e2b552]/30 bg-[#0c1a2e] p-5 sm:p-7">
    <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[.2em] text-[#f0ca72]">Content operations</p><h2 className="mt-2 font-heading text-3xl font-bold text-white">Blog Automation</h2><p className="mt-2 max-w-2xl text-sm text-white/65">Generate and review travel articles with the configured self-hosted Ollama model.</p></div><Button type="button" variant="outline" onClick={() => void refresh()} disabled={loading} className="border-white/25 text-white hover:bg-white/10 hover:text-white"><RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`}/>Refresh</Button></div>
    {message && <p role="status" className="mt-4 rounded-xl border border-[#e2b552]/25 bg-white/5 p-3 text-sm text-[#f0ca72]">{message}</p>}
    <IntegrationStatus />
    <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[
      ["Blogs generated", dashboard?.totalGenerated ?? 0], ["Published", dashboard?.totalPublished ?? 0], ["Failed generations", dashboard?.failedGenerations ?? 0], ["Today / daily target", `${dashboard?.blogsPublishedToday ?? 0} / ${dashboard?.dailyTarget ?? 3}`], ["Published this month", dashboard?.blogsPublishedThisMonth ?? 0],
    ].map(([label, value]) => <div key={String(label)} className="rounded-xl border border-white/10 bg-white/5 p-4"><p className="text-xs text-white/55">{label}</p><p className="mt-1 text-2xl font-bold text-white">{value}</p></div>)}</div>
    <div className="mt-5 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
      <div className="rounded-xl border border-white/10 bg-white/5 p-4 sm:p-5"><div className="flex items-center gap-2"><Bot className="h-5 w-5 text-[#f0ca72]"/><h3 className="font-semibold text-white">Automation settings</h3></div><p className="mt-2 text-sm text-white/60">Schedule: {(dashboard?.schedule || ["09:00", "14:00", "19:00"]).join(" · ")} · Asia/Kolkata</p><p className="mt-1 text-sm text-white/60">Next scheduled generation: {nextSchedule(dashboard?.schedule || ["09:00", "14:00", "19:00"])}</p><p className="mt-2 text-xs text-white/50">Ollama {ollama?.reachable ? `connected · ${ollama.model}` : ollama?.message || "not configured or unavailable"}</p><p className="mt-1 text-xs text-white/50">Replicate + Cloudinary {ollama?.image?.reachable ? `ready · ${ollama.image.model}` : ollama?.image?.message || "not configured or unavailable"}</p><div className="mt-4 flex flex-wrap gap-2"><Button type="button" onClick={() => void toggleAutomation()} disabled={busy || (!dashboard?.automationEnabled && (!ollama?.reachable || !ollama?.image?.reachable))} className="ipnia-btn-gold rounded-xl">{dashboard?.automationEnabled ? "Disable automation" : "Enable automation"}</Button><Button type="button" variant="outline" onClick={() => void generate(1)} disabled={busy || !ollama?.reachable || !ollama?.image?.reachable} className="rounded-xl border-white/25 text-white hover:bg-white/10 hover:text-white">{busy ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin"/> : null}Generate one</Button><Button type="button" variant="outline" onClick={() => void generate(3)} disabled={busy || !ollama?.reachable || !ollama?.image?.reachable} className="rounded-xl border-white/25 text-white hover:bg-white/10 hover:text-white">Generate three</Button></div>{(!dashboard?.ollamaConfigured || !dashboard?.imageConfigured) && <p className="mt-3 text-xs text-amber-200">Configure server-side Ollama, Replicate, and Cloudinary settings before enabling scheduled publishing.</p>}</div>
      <div className="rounded-xl border border-white/10 bg-white/5 p-4 sm:p-5"><h3 className="font-semibold text-white">Recent generation activity</h3><div className="mt-3 max-h-64 space-y-2 overflow-y-auto">{(dashboard?.recent || logs).slice(0, 12).map((entry) => <div key={entry._id} className="rounded-lg bg-black/15 p-3"><div className="flex items-center justify-between gap-2"><span className="text-sm font-semibold text-white">{entry.topic || entry.blogId?.title || entry.slot}</span><span className={entry.status === "published" ? "text-xs text-emerald-300" : entry.status === "failed" ? "text-xs text-rose-300" : "text-xs text-amber-200"}>{entry.status} · {entry.attemptCount} attempts</span></div><p className="mt-1 text-xs text-white/45">{new Date(entry.createdAt).toLocaleString()} {entry.error ? `· ${entry.error}` : ""}</p></div>)}{!(dashboard?.recent?.length) && <p className="text-sm text-white/50">No generation activity yet.</p>}</div></div>
    </div>
    <div className="mt-5 rounded-xl border border-white/10 bg-white/5 p-4 sm:p-5"><h3 className="font-semibold text-white">Editorial topic queue</h3><p className="mt-1 text-xs text-white/55">Add one topic per line. The generator selects an unused topic and still checks for duplicates.</p><textarea value={topicText} onChange={(event) => setTopicText(event.target.value)} className="career-input mt-3 min-h-28" placeholder="Student travel planning for a first semester abroad"/><Button type="button" onClick={async () => { setBusy(true); try { const result = await updateBlogTopics(topicText.split("\n").map((topic) => topic.trim()).filter(Boolean)); setTopicText(result.topics.join("\n")); setMessage("Editorial topics saved."); await refresh(); } catch (error) { setMessage(error instanceof Error ? error.message : "Could not save editorial topics."); } finally { setBusy(false); } }} disabled={busy} className="ipnia-btn-gold mt-3 rounded-xl"><Save className="mr-2 h-4 w-4"/>Save topics</Button></div>
    <div className="mt-7 flex items-center gap-2"><Activity className="h-5 w-5 text-[#f0ca72]"/><h3 className="font-heading text-2xl font-bold text-white">Articles</h3></div>
    <div className="mt-3 space-y-3">{posts.length === 0 && <p className="rounded-xl bg-white/5 p-4 text-sm text-white/55">No generated articles yet.</p>}{posts.map((post) => {
      const draft = drafts[post._id] || {};
      return <details key={post._id} className="rounded-xl border border-white/10 bg-white/5"><summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 p-4"><span><span className="block font-semibold text-white">{post.title}</span><span className="mt-1 block text-xs text-white/50">{post.category} · {post.wordCount || 0} words · {post.status} · {post.featuredImage ? "image ready" : "image pending"}</span></span><select aria-label={`Set publication status for ${post.title}`} value={post.status} onClick={(event) => event.stopPropagation()} onChange={async (event) => { try { await updateBlogStatus(post._id, event.target.value as BlogPost["status"]); await refresh(); } catch (error) { setMessage(error instanceof Error ? error.message : "Could not change article status."); } }} className="rounded-lg border border-white/20 bg-[#10243a] px-3 py-2 text-xs text-white"><option value="draft">Draft</option><option value="published">Published</option><option value="unpublished">Unpublished</option></select></summary>
        <div className="grid gap-3 border-t border-white/10 p-4 md:grid-cols-2"><label className="text-xs text-white/60">Title<input value={String(draft.title ?? post.title)} onChange={(event) => setDrafts((current) => ({ ...current, [post._id]: { ...current[post._id], title: event.target.value } }))} className="career-input mt-1"/></label><label className="text-xs text-white/60">Slug<input value={String(draft.slug ?? post.slug)} onChange={(event) => setDrafts((current) => ({ ...current, [post._id]: { ...current[post._id], slug: event.target.value } }))} className="career-input mt-1"/></label><label className="text-xs text-white/60 md:col-span-2">Excerpt<textarea value={String(draft.excerpt ?? post.excerpt)} onChange={(event) => setDrafts((current) => ({ ...current, [post._id]: { ...current[post._id], excerpt: event.target.value } }))} className="career-input mt-1 min-h-20"/></label><label className="text-xs text-white/60 md:col-span-2">Article content (Markdown)<textarea value={String(draft.content ?? post.content)} onChange={(event) => setDrafts((current) => ({ ...current, [post._id]: { ...current[post._id], content: event.target.value } }))} className="career-input mt-1 min-h-64 font-mono text-xs"/></label><label className="text-xs text-white/60">SEO title<input value={String(draft.metaTitle ?? post.metaTitle)} onChange={(event) => setDrafts((current) => ({ ...current, [post._id]: { ...current[post._id], metaTitle: event.target.value } }))} className="career-input mt-1"/></label><label className="text-xs text-white/60">SEO description<textarea value={String(draft.metaDescription ?? post.metaDescription)} onChange={(event) => setDrafts((current) => ({ ...current, [post._id]: { ...current[post._id], metaDescription: event.target.value } }))} className="career-input mt-1 min-h-16"/></label><label className="flex items-center gap-2 text-sm text-white/70"><input type="checkbox" checked={Boolean(draft.featured ?? post.featured)} onChange={(event) => setDrafts((current) => ({ ...current, [post._id]: { ...current[post._id], featured: event.target.checked } }))} className="accent-[#e2b552]"/>Featured article</label><div className="flex flex-wrap items-center gap-2 md:col-span-2"><Button type="button" onClick={() => void savePost(post)} disabled={busy} className="ipnia-btn-gold rounded-xl"><Save className="mr-2 h-4 w-4"/>Save article</Button><a href={`/blog/${post.slug}`} target="_blank" rel="noreferrer" className="rounded-xl border border-white/25 px-4 py-2 text-sm text-white">Preview</a><Button type="button" variant="outline" onClick={async () => { if (!window.confirm(`Delete “${post.title}”?`)) return; try { await deleteBlog(post._id); await refresh(); setMessage("Article deleted."); } catch (error) { setMessage(error instanceof Error ? error.message : "Could not delete article."); } }} className="ml-auto rounded-xl border-rose-300/40 text-rose-200 hover:bg-rose-500/10 hover:text-rose-100"><Trash2 className="mr-2 h-4 w-4"/>Delete</Button></div></div>
      </details>;
    })}</div>
    {dashboard?.automationEnabled && ollama?.reachable && <p className="mt-4 inline-flex items-center gap-2 text-xs text-emerald-300"><Check className="h-4 w-4"/>Scheduled publishing is enabled.</p>}
  </section>;
}
