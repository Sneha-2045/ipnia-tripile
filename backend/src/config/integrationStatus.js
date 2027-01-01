// Configuration presence only. This does not verify provider credentials or availability.
const integrations = {
  database: ["MONGODB_URI"],
  authentication: ["JWT_SECRET"],
  jsearch: ["JSEARCH_API_KEY"],
  duffel: ["DUFFEL_API_KEY"],
  cashfree: ["CASHFREE_CLIENT_ID", "CASHFREE_CLIENT_SECRET"],
  googlePlaces: ["GOOGLE_PLACES_API_KEY"],
  gemini: ["GEMINI_API_KEY"],
  ollama: ["OLLAMA_BASE_URL", "OLLAMA_MODEL", "OLLAMA_API_KEY"],
  replicate: ["REPLICATE_API_TOKEN"],
  cloudinary: ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"],
};

function integrationStatus() {
  return Object.fromEntries(Object.entries(integrations).map(([name, keys]) => {
    const missing = keys.filter((key) => !String(process.env[key] || "").trim());
    return [name, { configured: missing.length === 0, missing }];
  }));
}

module.exports = { integrationStatus };
