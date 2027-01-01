import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const posts = JSON.parse(readFileSync("backend/src/data/editorialBlogs.json", "utf8"));
const credits = JSON.parse(readFileSync("backend/src/data/editorialPhotoCredits.json", "utf8"));
const template = readFileSync("dist/index.html", "utf8");
const escape = (value) => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
const absolute = (path) => new URL(path, "https://ipnia.com").href;

mkdirSync("dist/blog", { recursive: true });
for (const post of posts) {
  const url = absolute(`/blog/${post.slug}`);
  const image = absolute(post.featuredImage);
  const article = {
    "@context": "https://schema.org", "@type": "BlogPosting",
    headline: post.title, description: post.metaDescription, url,
    mainEntityOfPage: url, image, datePublished: post.publishedAt,
    dateModified: post.updatedAt, author: { "@type": "Person", name: post.author },
    publisher: { "@type": "Organization", name: "Ipnia Services Pvt Ltd" },
    keywords: post.keywords.join(", "), articleSection: post.category,
  };
  const breadcrumbs = {
    "@context": "https://schema.org", "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: absolute("/") },
      { "@type": "ListItem", position: 2, name: "Blog", item: absolute("/blog") },
      { "@type": "ListItem", position: 3, name: post.title, item: url },
    ],
  };
  const head = `<title>${escape(post.metaTitle)}</title>
<meta name="description" content="${escape(post.metaDescription)}">
<meta name="keywords" content="${escape(post.keywords.join(", "))}">
<meta name="author" content="${escape(post.author)}">
<meta name="robots" content="index, follow">
<link rel="canonical" href="${url}">
<meta property="og:type" content="article">
<meta property="og:title" content="${escape(post.metaTitle)}">
<meta property="og:description" content="${escape(post.metaDescription)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${escape(image)}">
<meta property="og:image:alt" content="${escape(post.imageAlt)}">
<meta property="article:published_time" content="${post.publishedAt}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escape(post.metaTitle)}">
<meta name="twitter:description" content="${escape(post.metaDescription)}">
<meta name="twitter:image" content="${escape(image)}">
<script type="application/ld+json" id="ipnia-jsonld">${JSON.stringify([article, breadcrumbs]).replace(/</g, "\\u003c")}</script>`;
  const content = post.content.split("\n\n").map((block) => block.startsWith("## ")
    ? `<h2>${escape(block.slice(3))}</h2>` : `<p>${escape(block)}</p>`).join("\n");
  const links = post.internalLinks.map((link) => `<a href="${escape(link.path)}">${escape(link.label)}</a>`).join(" ");
  const related = posts.filter((item) => item.country === post.country && item.slug !== post.slug)
    .map((item) => `<li><a href="/blog/${escape(item.slug)}">${escape(item.title)}</a></li>`).join("");
  const credit = credits[post.slug];
  const attribution = credit ? `<p>Photo by ${escape(credit.creator.split("\n")[0])} · <a href="${escape(credit.source)}">Wikimedia Commons</a> · <a href="${escape(credit.licenseUrl || credit.source)}">${escape(credit.license)}</a> · Resized</p>` : "";
  const body = `<div id="root"><main><nav><a href="/">Home</a> / <a href="/blog">Blog</a></nav><article>
<h1>${escape(post.title)}</h1><p>${escape(post.author)} · ${post.publishedAt.slice(0, 10)} · ${escape(post.country)}</p>
<img src="${escape(post.featuredImage)}" alt="${escape(post.imageAlt)}">${attribution}
${content}<nav aria-label="Suggested reading">${links}</nav></article>
<section><h2>Related articles</h2><ul>${related}</ul></section><a href="/blog">All travel guides</a></main></div>`;
  const html = template.replace(/<title>[\s\S]*?<\/title>|<meta\s+(?:name|property)="(?:description|author|og:[^"]+|twitter:[^"]+)"[^>]*>/g, "")
    .replace("</head>", `${head}\n</head>`).replace('<div id="root"></div>', body);
  writeFileSync(resolve("dist/blog", `${post.slug}.html`), html);
}
console.log(`Prerendered ${posts.length} editorial blog pages.`);
