const COUNTRIES = {
  US: { name: "United States", domain: "jooble.org" },
  GB: { name: "United Kingdom", domain: "uk.jooble.org" },
  CA: { name: "Canada", domain: "ca.jooble.org" },
  AU: { name: "Australia", domain: "au.jooble.org" },
  AE: { name: "United Arab Emirates", domain: "ae.jooble.org" },
  DE: { name: "Germany", domain: "de.jooble.org" },
  SG: { name: "Singapore", domain: "sg.jooble.org" },
  NL: { name: "Netherlands", domain: "nl.jooble.org" },
  IE: { name: "Ireland", domain: "ie.jooble.org" },
  NZ: { name: "New Zealand", domain: "nz.jooble.org" },
};

function getCountryConfig(code) {
  const country = COUNTRIES[String(code || "").trim().toUpperCase()];
  if (!country) return null;
  const apiKey = String(process.env.JOOBLE_API_KEY || "").trim();
  return { ...country, code: String(code).trim().toUpperCase(), apiKey };
}

module.exports = { COUNTRIES, getCountryConfig };
