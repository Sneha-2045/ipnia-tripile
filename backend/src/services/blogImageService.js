const crypto = require("node:crypto");
const MODEL = "black-forest-labs/flux-schnell";

function imageConfig() {
  const provider = String(process.env.BLOG_IMAGE_PROVIDER || "replicate").toLowerCase();
  const model = String(process.env.BLOG_IMAGE_MODEL || MODEL);
  const cloudName = String(process.env.CLOUDINARY_CLOUD_NAME || "").trim();
  const apiKey = String(process.env.CLOUDINARY_API_KEY || "").trim();
  const apiSecret = String(process.env.CLOUDINARY_API_SECRET || "").trim();
  const replicateToken = String(process.env.REPLICATE_API_TOKEN || "").trim();
  if (provider !== "replicate" || model !== MODEL) throw new Error(`Blog image generation requires BLOG_IMAGE_PROVIDER=replicate and BLOG_IMAGE_MODEL=${MODEL}.`);
  const missing = [!replicateToken && "REPLICATE_API_TOKEN", !cloudName && "CLOUDINARY_CLOUD_NAME", !apiKey && "CLOUDINARY_API_KEY", !apiSecret && "CLOUDINARY_API_SECRET"].filter(Boolean);
  if (missing.length) throw new Error(`Blog image service is not configured: ${missing.join(", ")}.`);
  return { provider, model, cloudName, apiKey, apiSecret, replicateToken };
}

async function requestJson(url, options = {}, timeoutMs = 30000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(`Image provider returned HTTP ${response.status}.`);
    return data;
  } catch (error) {
    if (error.name === "AbortError") throw new Error("Image provider request timed out.");
    throw error;
  } finally { clearTimeout(timeout); }
}

async function generateReplicateImage(config, description, title) {
  const prompt = `Professional editorial travel photography for a travel and international mobility guide. Topic: ${title}. Scene: ${description}. Photorealistic, natural available light, refined composition, believable details, no text, no logos, no watermark, landscape 16:9.`;
  let prediction = await requestJson(`https://api.replicate.com/v1/models/${config.model}/predictions`, {
    method: "POST", headers: { Authorization: `Bearer ${config.replicateToken}`, "Content-Type": "application/json", Prefer: "wait=60" },
    body: JSON.stringify({ input: { prompt, aspect_ratio: "16:9", output_format: "webp", output_quality: 85 } }),
  }, 70000);
  for (let attempt = 0; prediction.status !== "succeeded" && prediction.status !== "failed" && prediction.status !== "canceled" && attempt < 12; attempt += 1) {
    if (!prediction.urls?.get) throw new Error("Replicate did not return a prediction status URL.");
    await new Promise((resolve) => setTimeout(resolve, 5000));
    prediction = await requestJson(prediction.urls.get, { headers: { Authorization: `Bearer ${config.replicateToken}` } }, 20000);
  }
  if (prediction.status !== "succeeded") throw new Error(`Replicate image generation ${prediction.status || "timed out"}.`);
  const value = Array.isArray(prediction.output) ? prediction.output[0] : prediction.output;
  const url = typeof value === "string" ? value : value?.url;
  if (!url || new URL(url).protocol !== "https:") throw new Error("Replicate returned no verified HTTPS image output.");
  return url;
}

function cloudinarySignature(params, secret) {
  const canonical = Object.keys(params).sort().map((key) => `${key}=${params[key]}`).join("&");
  return crypto.createHash("sha1").update(canonical + secret).digest("hex");
}

async function uploadCloudinary(config, sourceUrl, publicId) {
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const params = { folder: String(process.env.CLOUDINARY_BLOG_FOLDER || "ipnia/blog").replace(/^\/+|\/+$/g, ""), overwrite: "true", public_id: publicId, timestamp };
  const form = new URLSearchParams({ ...params, api_key: config.apiKey, signature: cloudinarySignature(params, config.apiSecret), file: sourceUrl });
  const data = await requestJson(`https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudName)}/image/upload`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: form }, 70000);
  if (!data.secure_url || !data.secure_url.startsWith("https://") || data.resource_type !== "image") throw new Error("Cloudinary did not confirm a permanent HTTPS image upload.");
  return data.secure_url;
}

async function verifyImage(url) {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" || parsed.username || parsed.password) throw new Error("Featured image must use a public HTTPS URL.");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    let response = await fetch(parsed, { method: "HEAD", redirect: "error", signal: controller.signal });
    if (response.status === 405) response = await fetch(parsed, { headers: { Range: "bytes=0-0" }, redirect: "error", signal: controller.signal });
    if (!response.ok || !String(response.headers.get("content-type") || "").startsWith("image/")) throw new Error("Featured image URL failed public image verification.");
  } finally { clearTimeout(timeout); }
}

async function createFeaturedImage(article, generationKey) {
  const config = imageConfig();
  const generated = await generateReplicateImage(config, article.featuredImageDescription, article.title);
  const id = crypto.createHash("sha256").update(generationKey).digest("hex").slice(0, 40);
  const url = await uploadCloudinary(config, generated, id);
  await verifyImage(url);
  return url;
}

async function checkImageReadiness() {
  try {
    const config = imageConfig();
    const [replicateResponse, cloudinaryResponse] = await Promise.all([
      fetch("https://api.replicate.com/v1/account", { headers: { Authorization: `Bearer ${config.replicateToken}` }, signal: AbortSignal.timeout(10000) }),
      fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudName)}/ping`, { headers: { Authorization: `Basic ${Buffer.from(`${config.apiKey}:${config.apiSecret}`).toString("base64")}` }, signal: AbortSignal.timeout(10000) }),
    ]);
    if (!replicateResponse.ok) return { configured: true, reachable: false, message: `Replicate returned HTTP ${replicateResponse.status}.` };
    if (!cloudinaryResponse.ok) return { configured: true, reachable: false, message: `Cloudinary returned HTTP ${cloudinaryResponse.status}.` };
    return { configured: true, reachable: true, model: config.model, cloudinaryConfigured: true };
  } catch (error) { return { configured: false, reachable: false, message: error.message }; }
}

module.exports = { checkImageReadiness, createFeaturedImage, imageConfig, verifyImage };
