// A Duffel offer ID identifies a fare. Multiple fares and codeshares can
// describe the same operated itinerary. Keep one cheapest fare per itinerary
// and currency, retaining incomplete itineraries by offer ID.
function itineraryStages() {
  const complete = {
    $and: [
      { $gt: [{ $size: "$_dealSegments" }, 0] },
      { $allElementsTrue: [{ $map: {
        input: "$_dealSegments", as: "s", in: { $and: [
          { $ne: [{ $ifNull: ["$$s.origin.iataCode", ""] }, ""] },
          { $ne: [{ $ifNull: ["$$s.destination.iataCode", ""] }, ""] },
          { $ne: [{ $ifNull: ["$$s.departingAt", ""] }, ""] },
          { $ne: [{ $ifNull: ["$$s.arrivingAt", ""] }, ""] },
          { $ne: [{ $ifNull: ["$$s.operatingCarrier.iataCode", ""] }, ""] },
          { $ne: [{ $ifNull: ["$$s.operatingCarrierFlightNumber", ""] }, ""] },
        ] },
      } }] },
    ],
  };
  return [
    { $set: { _dealSegments: { $let: {
      vars: { slice: { $arrayElemAt: [{ $ifNull: ["$offer.slices", []] }, 0] } },
      in: { $ifNull: ["$$slice.segments", []] },
    } } } },
    { $set: { _itineraryKey: { $cond: [complete, { $map: {
      input: "$_dealSegments", as: "s", in: {
        origin: "$$s.origin.iataCode", destination: "$$s.destination.iataCode",
        departure: "$$s.departingAt", arrival: "$$s.arrivingAt",
        carrier: "$$s.operatingCarrier.iataCode", number: "$$s.operatingCarrierFlightNumber",
        cabin: { $ifNull: ["$$s.cabinClass", "economy"] },
      },
    } }, { offerId: "$_id" }] } } },
    { $sort: { currency: 1, amount: 1, checkedAt: -1, _id: 1 } },
    { $group: { _id: { itinerary: "$_itineraryKey", currency: "$currency" }, deal: { $first: "$$ROOT" } } },
    { $replaceRoot: { newRoot: "$deal" } },
    { $unset: ["_dealSegments", "_itineraryKey"] },
  ];
}

function paddedInteger(expression) {
  const padded = { $concat: ["00000000000000000000", { $toString: expression }] };
  return { $substrBytes: [padded, { $subtract: [{ $strLenBytes: padded }, 20] }, 20] };
}

function diversityStages() {
  const price = { $toLong: { $round: [{ $multiply: [{ $toDecimal: "$amount" }, 10000] }, 0] } };
  return [
    { $set: { _priceKey: { $concat: ["$currency", "|", paddedInteger(price), "|", "$_id"] } } },
    { $setWindowFields: {
      partitionBy: { route: "$routeKey", airline: "$airlineKey", currency: "$currency" },
      sortBy: { _priceKey: 1 }, output: { airlineRouteRank: { $documentNumber: {} } },
    } },
    { $set: { _routeSortKey: { $concat: [paddedInteger("$airlineRouteRank"), "|", "$_priceKey"] } } },
    { $setWindowFields: {
      partitionBy: "$routeKey", sortBy: { _routeSortKey: 1 },
      output: { routeRank: { $documentNumber: {} } },
    } },
    { $unset: ["_priceKey", "_routeSortKey"] },
  ];
}

module.exports = { itineraryStages, diversityStages };
