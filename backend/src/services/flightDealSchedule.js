// Deal searches use a small, configurable set of future dates.
const DEFAULT_ROUTES = [{ origin: "DEL", destination: "BOM" }, { origin: "DEL", destination: "DXB" }];

function dealSchedule(now = new Date(), env = process.env) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const date = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const today = Date.UTC(Number(date.year), Number(date.month) - 1, Number(date.day));
  const routes = env.FLIGHT_DEAL_ROUTES
    ? env.FLIGHT_DEAL_ROUTES.split(",").map((route) => {
      const [origin, destination] = route.trim().toUpperCase().split("-");
      return { origin, destination };
    }).filter(({ origin, destination }) => /^[A-Z]{3}$/.test(origin || "") && /^[A-Z]{3}$/.test(destination || "") && origin !== destination).slice(0, 4)
    : DEFAULT_ROUTES;
  const offsets = [...new Set(String(env.FLIGHT_DEAL_DAY_OFFSETS || "14,35,65").split(",")
    .map(Number).filter((day) => Number.isInteger(day) && day >= 1 && day <= 180))].slice(0, 3);
  const requests = [];
  for (const route of routes) {
    for (const offset of offsets) {
      const departureDate = new Date(today + offset * 86400000).toISOString().slice(0, 10);
      requests.push({ ...route, departureDate, month: departureDate.slice(0, 7), returnDate: null,
        adults: 1, children: 0, infants: 0, cabinClass: "economy", maxConnections: null });
    }
  }
  return requests;
}

module.exports = { dealSchedule };
