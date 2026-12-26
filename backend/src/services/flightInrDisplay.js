// Reference-rate estimates are for display only. Provider amounts remain authoritative.
let cached;
let inFlight;
let retryAfter = 0;
const CACHE_MS = 12 * 60 * 60 * 1000;

async function getRates() {
  if (cached && Date.now() - cached.fetchedAt < CACHE_MS) return cached;
  if (Date.now() < retryAfter) return null;
  if (inFlight) return inFlight;
  inFlight = (async () => {
    try {
      retryAfter = Date.now() + 60 * 1000;
      const response = await fetch("https://open.er-api.com/v6/latest/USD", { signal: AbortSignal.timeout(4000) });
      if (!response.ok) return null;
      const data = await response.json();
      if (data.result !== "success" || !data.rates?.INR || !Number.isFinite(data.time_last_update_unix)) return null;
      // Reject old data rather than presenting an outdated estimate as current.
      if (Date.now() - data.time_last_update_unix * 1000 > 48 * 60 * 60 * 1000) return null;
      cached = { rates: data.rates, updatedAt: new Date(data.time_last_update_unix * 1000).toISOString(), fetchedAt: Date.now() };
      retryAfter = 0;
      return cached;
    } catch { return null; }
  })().finally(() => { inFlight = null; });
  return inFlight;
}

function convertToInr(amount, currency, snapshot) {
  if (amount == null || amount === "" || !Number.isFinite(Number(amount))) return null;
  const code = String(currency || "").toUpperCase();
  if (code === "INR") return Number(amount).toFixed(2);
  const rate = snapshot?.rates?.[code];
  if (!Number.isFinite(rate) || rate <= 0) return null;
  return (Number(amount) * snapshot.rates.INR / rate).toFixed(2);
}

async function addInrDisplay(flights) {
  const needsRates = flights.some((f) => [f.totalCurrency, f.baseCurrency, f.taxCurrency].some((c) => c && c !== "INR"));
  const snapshot = needsRates ? await getRates() : null;
  return flights.map((f) => ({ ...f, inrDisplay: {
    total: convertToInr(f.totalAmount, f.totalCurrency, snapshot),
    base: convertToInr(f.baseAmount, f.baseCurrency || f.totalCurrency, snapshot),
    tax: convertToInr(f.taxAmount, f.taxCurrency || f.totalCurrency, snapshot),
    estimated: f.totalCurrency !== "INR",
    rateUpdatedAt: snapshot?.updatedAt || null,
  } }));
}

module.exports = { addInrDisplay, convertToInr };
