export function flightDealLink(origin: string, destination: string, date: string, offerId: string) {
  const query = new URLSearchParams({
    from: origin, to: destination, departure: date, adults: "1", children: "0",
    infants: "0", cabin: "economy", tripType: "oneway", offerId,
  });
  return `/flights/search?${query.toString()}`;
}
