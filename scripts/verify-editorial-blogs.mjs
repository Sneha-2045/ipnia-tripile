import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const posts = require("../backend/src/data/editorialBlogs.json");
const credits = require("../backend/src/data/editorialPhotoCredits.json");
const controller = require("../backend/src/controllers/blogController.js");
const read = (path) => readFileSync(path, "utf8");
const sitemap = read("public/sitemaps/sitemap-blog.xml");
assert.equal(posts.length, 10);
assert.equal(new Set(posts.map((post) => post.slug)).size, 10);
assert.deepEqual(Object.fromEntries(["Thailand", "Malaysia", "Vietnam", "China"].map((country) => [country, posts.filter((post) => post.country === country).length])), { Thailand: 3, Malaysia: 2, Vietnam: 3, China: 2 });
for (const post of posts) {
  assert.ok(post.content.match(/^## /gm)?.length >= 5, post.slug);
  assert.ok(post.metaTitle && post.metaDescription && post.keywords.length && post.author, post.slug);
  assert.ok(posts.some((item) => post.internalLinks.some((link) => link.path === `/blog/${item.slug}`)), post.slug);
  assert.ok(credits[post.slug]?.source && credits[post.slug]?.license, post.slug);
  const image = readFileSync(`public${post.featuredImage}`);
  assert.equal(image.toString("ascii", 0, 4), "RIFF");
  assert.equal(image.toString("ascii", 8, 12), "WEBP");
  assert.ok(sitemap.includes(`https://ipnia.com/blog/${post.slug}`), post.slug);
  const html = read(`dist/blog/${post.slug}.html`);
  for (const value of [`https://ipnia.com/blog/${post.slug}`, 'property="og:title"', '"@type":"BlogPosting"', 'name="robots" content="index, follow"']) assert.ok(html.includes(value), `${post.slug}: ${value}`);
  let response;
  await controller.getPublished({ params: { slug: post.slug } }, { json: (value) => { response = value; } }, (error) => { throw error; });
  assert.equal(response.post.content, post.content);
  assert.ok(response.related.length);
}
console.log("Verified 10 editorial articles, images, links, API responses, prerendered metadata and sitemap entries.");
