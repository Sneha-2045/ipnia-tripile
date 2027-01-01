import catalog from "../../backend/src/data/editorialBlogs.json";
import photoCredits from "../../backend/src/data/editorialPhotoCredits.json";
import type { BlogPost } from "@/services/blogApi";

export const editorialBlogs = catalog as unknown as BlogPost[];
export const editorialPhotoCredits: Record<string, { source: string; creator: string; license: string; licenseUrl: string }> = photoCredits;

export function getEditorialBlog(slug: string) {
  const post = editorialBlogs.find((item) => item.slug === slug);
  if (!post) return null;
  const linked = post.internalLinks.map((link) => editorialBlogs.find((item) => `/blog/${item.slug}` === link.path)).filter(Boolean);
  const related = [...linked, ...editorialBlogs.filter((item) => item.country === post.country && item.slug !== slug && !linked.includes(item))].slice(0, 4);
  return { post, related };
}
