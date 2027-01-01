import test from "node:test";
import assert from "node:assert/strict";
import { flightDealLink } from "../src/lib/flightDealLink";

test("deal links open the existing one way flight search with the selected offer", () => {
  const url = new URL(flightDealLink("DEL", "BOM", "2027-02-15", "off_example"), "https://ipnia.com");
  assert.equal(url.pathname, "/flights/search");
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    from: "DEL", to: "BOM", departure: "2027-02-15", adults: "1", children: "0",
    infants: "0", cabin: "economy", tripType: "oneway", offerId: "off_example",
  });
});
