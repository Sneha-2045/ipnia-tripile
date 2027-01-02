// ECB reference rates define the promotional credit only. Supplier settlement is separate.
const CURRENCIES = new Set(["AUD","BRL","CAD","CNY","CZK","EUR","HKD","HUF","ILS","JPY","MYR","MXN","TWD","NZD","NOK","PHP","PLN","GBP","SGD","SEK","CHF","THB","USD","INR"]);
const SOURCE = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml";
let cached, pending;
function parseRates(xml) {
  const date = /time=['"]([\d-]{10})['"]/.exec(xml)?.[1];
  if (!date || !Number.isFinite(Date.parse(date))) throw new Error("Invalid exchange-rate date.");
  const rates = { EUR: 1 };
  for (const m of xml.matchAll(/currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g)) {
    const rate = Number(m[2]);
    if (Number.isFinite(rate) && rate > 0) rates[m[1]] = rate;
  }
  if (!rates.USD) throw new Error("Exchange rates are unavailable.");
  return { date, rates };
}
async function getPromotionRate(currency) {
  if (!CURRENCIES.has(currency)) throw new Error("Unsupported payment currency.");
  if (currency === "USD") return { rate: 1, date: null, source: "USD" };
  if (!cached || Date.now() - cached.fetchedAt > 6 * 3600000) {
    if (!pending) pending = (async () => {
      const response = await fetch(SOURCE, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error("Exchange rates are unavailable.");
      const parsed = parseRates(await response.text());
      if (Date.now() - Date.parse(parsed.date) > 7 * 86400000 || Date.parse(parsed.date) > Date.now() + 86400000)
        throw new Error("Exchange rates are stale.");
      cached = { ...parsed, fetchedAt: Date.now() };
    })().finally(() => { pending = null; });
    await pending;
  }
  if (!cached.rates[currency]) throw new Error("No reference rate for this currency.");
  return { rate: cached.rates[currency] / cached.rates.USD, date: cached.date, source: "ECB_REFERENCE" };
}
function minorDigits(currency) {
  if (!CURRENCIES.has(currency)) throw new Error("Unsupported payment currency.");
  return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits;
}
module.exports = { CURRENCIES, parseRates, getPromotionRate, minorDigits };
