// Create an inactive, funded campaign from an operator-reviewed JSON file.
// Activation is a separate, explicit command. Requires a MongoDB replica set.
require("dotenv").config({ quiet: true });
const fs = require("node:fs");
const mongoose = require("mongoose");
const { FlightPromoCampaign: Campaign, FlightPromoClaim: Claim, FlightPromoRedemption: Redemption } = require("../src/models/FlightPromotion");
(async () => {
  const [, , path, action] = process.argv;
  if (!path || !["create", "activate"].includes(action)) throw new Error("Usage: node scripts/init-flight-promotion.js config.json create|activate");
  const c = JSON.parse(fs.readFileSync(path, "utf8"));
  for (const k of ["id", "termsVersion", "terms", "fundingReference", "fulfillmentReference"])
    if (typeof c[k] !== "string" || !c[k].trim()) throw new Error("Missing " + k);
  if (!Number.isSafeInteger(c.amountUsdCents) || c.amountUsdCents < 1 ||
      !Number.isSafeInteger(c.budgetUsdCents) || c.budgetUsdCents < c.amountUsdCents ||
      !Number.isInteger(c.seniorAge) || c.seniorAge < 18 || c.seniorAge > 120 ||
      !Number.isFinite(Date.parse(c.startsAt)) || !Number.isFinite(Date.parse(c.endsAt)) ||
      Date.parse(c.endsAt) <= Date.parse(c.startsAt)) throw new Error("Invalid campaign terms or budget");
  await mongoose.connect(process.env.MONGODB_URI);
  await Promise.all([Campaign.init(), Claim.createIndexes(), Redemption.createIndexes()]);
  if (action === "create") {
    await Campaign.create({ _id: c.id, active: false, termsVersion: c.termsVersion, terms: c.terms,
      seniorAge: c.seniorAge, amountUsdCents: c.amountUsdCents, budgetUsdCents: c.budgetUsdCents,
      remainingUsdCents: c.budgetUsdCents, fundingReference: c.fundingReference,
      fulfillmentReference: c.fulfillmentReference, startsAt: c.startsAt, endsAt: c.endsAt });
    console.log("Inactive campaign created.");
  } else {
    const result = await Campaign.updateOne({ _id: c.id, active: false,
      fundingReference: c.fundingReference, fulfillmentReference: c.fulfillmentReference,
      termsVersion: c.termsVersion }, { $set: { active: true } });
    if (!result.modifiedCount) throw new Error("Campaign or references do not match.");
    console.log("Campaign activated. Set FLIGHT_PROMO_CAMPAIGN_ID to select it.");
  }
})().catch(e => { console.error(e.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
