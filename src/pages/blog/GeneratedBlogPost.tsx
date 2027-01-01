import { useEffect, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Clock3 } from "lucide-react";
import SEO from "@/components/SEO";
import { PageShell } from "@/components/layout/PageShell";
import { SITE_ORIGIN } from "@/lib/seo/site";
import { getPublishedBlog, type BlogPost } from "@/services/blogApi";
import { getEditorialBlog, editorialPhotoCredits } from "@/lib/editorialBlogs";

function inlineText(value: string): ReactNode[] {
  const pieces = value.split(/(\[[^\]]+\]\(https:\/\/[^)]+\))/g);
  return pieces.map((piece, index) => {
    const match = piece.match(/^\[([^\]]+)\]\((https:\/\/[^)]+)\)$/);
    return match ? <a key={index} href={match[2]} target="_blank" rel="noopener noreferrer" className="font-medium text-[#805d12] underline">{match[1]}</a> : piece;
  });
}

function MarkdownArticle({ content }: { content: string }) {
  const lines = content.split("\n");
  const blocks: ReactNode[] = [];
  let paragraph: string[] = [];
  let list: string[] = [];
  const flushParagraph = () => {
    if (!paragraph.length) return;
    blocks.push(<p key={`p-${blocks.length}`} className="my-5 text-base leading-8 text-slate-700">{inlineText(paragraph.join(" "))}</p>);
    paragraph = [];
  };
  const flushList = () => {
    if (!list.length) return;
    blocks.push(<ul key={`ul-${blocks.length}`} className="my-5 list-disc space-y-2 pl-6 text-base leading-7 text-slate-700">{list.map((item, index) => <li key={index}>{inlineText(item)}</li>)}</ul>);
    list = [];
  };
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) { flushParagraph(); flushList(); continue; }
    const heading = trimmed.match(/^(#{2,3})\s+(.+)$/);
    if (heading) {
      flushParagraph(); flushList();
      blocks.push(heading[1].length === 2
        ? <h2 key={`h2-${blocks.length}`} className="mb-3 mt-10 font-serif text-3xl font-bold text-[#17324d]">{heading[2]}</h2>
        : <h3 key={`h3-${blocks.length}`} className="mb-2 mt-7 text-xl font-bold text-[#17324d]">{heading[2]}</h3>);
    } else if (/^[-*]\s+/.test(trimmed)) {
      flushParagraph(); list.push(trimmed.replace(/^[-*]\s+/, ""));
    } else {
      flushList(); paragraph.push(trimmed);
    }
  }
  flushParagraph(); flushList();
  return <div>{blocks}</div>;
}

function makeJsonLd(post: BlogPost) {
  const url = `${SITE_ORIGIN}/blog/${post.slug}`;
  const article = {
    "@context": "https://schema.org", "@type": "BlogPosting", headline: post.title,
    description: post.metaDescription, datePublished: post.publishedAt || post.createdAt,
    dateModified: post.updatedAt, mainEntityOfPage: url,
    image: post.featuredImage ? new URL(post.featuredImage, SITE_ORIGIN).href : `${SITE_ORIGIN}/assets/destinations/hero-travel.jpg`,
    author: { "@type": post.author ? "Person" : "Organization", name: post.author || "IPNIA Editorial Team" },
    publisher: { "@type": "Organization", name: "Ipnia Services Pvt Ltd" },
    keywords: post.keywords.join(", "), articleSection: post.category, wordCount: post.wordCount,
  };
  const breadcrumb = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
    { "@type": "ListItem", position: 1, name: "Home", item: SITE_ORIGIN },
    { "@type": "ListItem", position: 2, name: "Blog", item: `${SITE_ORIGIN}/blog` },
    { "@type": "ListItem", position: 3, name: post.title, item: url },
  ] };
  const faq = post.faqs.length ? { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: post.faqs.map((item) => ({
    "@type": "Question", name: item.question, acceptedAnswer: { "@type": "Answer", text: item.answer },
  })) } : null;
  return [article, breadcrumb, ...(faq ? [faq] : [])];
}

export default function GeneratedBlogPost() {
  const { slug = "" } = useParams();
  const editorial = getEditorialBlog(slug);
  const credit = editorialPhotoCredits[slug];
  const [post, setPost] = useState<BlogPost | null>(editorial?.post || null);
  const [related, setRelated] = useState<BlogPost[]>(editorial?.related || []);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const local = getEditorialBlog(slug);
    if (local) {
      setPost(local.post); setRelated(local.related); setError("");
      return;
    }
    setPost(null); setError("");
    getPublishedBlog(slug).then((result) => {
      if (!active) return;
      setPost(result.post); setRelated(result.related || []);
    }).catch((reason) => { if (active) setError(reason.message || "This article is unavailable."); });
    return () => { active = false; };
  }, [slug]);

  return <PageShell>
    {post && <SEO title={post.metaTitle || post.title} description={post.metaDescription} path={`/blog/${post.slug}`} keywords={post.keywords.join(", ")} image={post.featuredImage || "/assets/destinations/hero-travel.jpg"} imageAlt={post.imageAlt} exactTitle={Boolean(post.author)} ogType="article" jsonLd={makeJsonLd(post)} />}
    <main className="bg-slate-50 px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <div className="mx-auto max-w-4xl">
        <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-2 text-sm text-slate-500"><Link to="/">Home</Link><span aria-hidden="true">/</span><Link to="/blog" className="font-semibold text-[#805d12]">Blog</Link>{post && <><span aria-hidden="true">/</span><span aria-current="page">{post.country || post.category}</span></>}</nav>
        <Link to="/blog" className="inline-flex items-center gap-2 text-sm font-semibold text-[#805d12]"><ArrowLeft className="h-4 w-4"/>All travel guides</Link>
        {!post && !error && <p role="status" className="py-16 text-center text-slate-600">Loading article…</p>}
        {error && <div className="my-12 rounded-2xl border border-slate-200 bg-white p-8 text-center"><h1 className="font-serif text-3xl font-bold text-[#17324d]">Article unavailable</h1><p className="mt-3 text-slate-600">{error}</p><Link to="/blog" className="mt-5 inline-flex font-semibold text-[#805d12]">Browse the blog <ArrowRight className="ml-2 h-4 w-4"/></Link></div>}
        {post && <article className="mt-7 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <img src={post.featuredImage || "/assets/destinations/hero-travel.jpg"} alt={post.featuredImage ? post.imageAlt : "Airplane above the clouds"} decoding="async" fetchPriority="high" className="h-64 w-full object-cover sm:h-96" />
          {credit && <p className="px-5 pt-2 text-xs text-slate-500 sm:px-10">Photo by {credit.creator.split("\n")[0]} · <a href={credit.source} className="underline">Wikimedia Commons</a> · <a href={credit.licenseUrl || credit.source} className="underline">{credit.license}</a> · Resized</p>}
          <div className="px-5 py-8 sm:px-10 sm:py-12">
            <p className="text-xs font-bold uppercase tracking-[.2em] text-[#946b19]">{post.country || post.category}</p>
            <h1 className="mt-3 font-serif text-4xl font-bold leading-tight text-[#17324d] sm:text-5xl">{post.title}</h1>
            <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-slate-500"><Clock3 className="h-4 w-4"/>{new Date(post.publishedAt || post.createdAt).toLocaleDateString("en-GB", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })}{post.author && ` · ${post.author}`} · {post.wordCount || 0} words</div>
            <p className="mt-7 border-l-4 border-[#e2b552] pl-4 text-lg leading-8 text-slate-600">{post.excerpt}</p>
            <MarkdownArticle content={post.content}/>
            {post.internalLinks.length > 0 && <nav aria-label="Related IPNIA links" className="my-9 rounded-2xl bg-[#f2f6fa] p-5"><h2 className="font-bold text-[#17324d]">Explore with IPNIA</h2><div className="mt-3 flex flex-wrap gap-3">{post.internalLinks.map((link) => <Link key={link.path} to={link.path} className="font-semibold text-[#805d12] underline">{link.label}</Link>)}</div></nav>}
            {post.sources.length > 0 && <section className="mt-9 border-t border-slate-200 pt-6"><h2 className="font-serif text-2xl font-bold text-[#17324d]">Sources</h2><ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600">{post.sources.map((source) => <li key={source.url}><a href={source.url} target="_blank" rel="noopener noreferrer" className="text-[#805d12] underline">{source.title}</a> · {source.publisher}</li>)}</ul></section>}
            {post.faqs.length > 0 && <section className="mt-10 border-t border-slate-200 pt-7"><h2 className="font-serif text-3xl font-bold text-[#17324d]">Frequently asked questions</h2><div className="mt-4 space-y-5">{post.faqs.map((faq) => <div key={faq.question}><h3 className="font-bold text-[#17324d]">{faq.question}</h3><p className="mt-1 leading-7 text-slate-600">{faq.answer}</p></div>)}</div></section>}
          </div>
        </article>}
        {related.length > 0 && <section className="mt-12"><h2 className="font-serif text-3xl font-bold text-[#17324d]">Related articles</h2><div className="mt-5 grid gap-4 sm:grid-cols-2">{related.map((item) => <Link key={item._id} to={`/blog/${item.slug}`} className="rounded-2xl border border-slate-200 bg-white p-5 hover:shadow-md"><p className="text-xs font-semibold uppercase text-[#946b19]">{item.category}</p><h3 className="mt-2 text-xl font-bold text-[#17324d]">{item.title}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{item.excerpt}</p></Link>)}</div></section>}
      </div>
    </main>
  </PageShell>;
}
