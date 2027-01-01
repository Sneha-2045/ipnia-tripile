const test = require("node:test");
const assert = require("node:assert/strict");
const { dealSchedule } = require("../src/services/flightDealSchedule");

test("deal searches use future India dates across a year boundary", () => {
  const requests = dealSchedule(new Date("2026-12-31T20:00:00Z"), {});
  assert.equal(requests.length, 6);
  assert.equal(requests[0].departureDate, "2027-01-15");
  for (const request of requests) {
    assert.notEqual(request.origin, request.destination);
    assert.equal(request.adults, 1);
    assert.equal(request.cabinClass, "economy");
    assert.ok(request.departureDate > "2027-01-01");
    assert.equal(request.month, request.departureDate.slice(0, 7));
  }
});

test("deal schedule bounds configured routes and dates", () => {
  const requests = dealSchedule(new Date("2027-01-01T00:00:00Z"), {
    FLIGHT_DEAL_ROUTES: "BLR-DEL,XXX-XXX,invalid,DEL-DXB",
    FLIGHT_DEAL_DAY_OFFSETS: "0,-1,7,7,181,30",
  });
  assert.equal(requests.length, 4);
  assert.equal(requests[0].origin, "BLR");
  assert.equal(requests[0].departureDate, "2027-01-08");
});
