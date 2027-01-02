// Run during a maintenance window before enabling repeat-booking credits.
// Existing records are retained. Only the obsolete per-user unique index is removed.
require("dotenv").config({ quiet: true });
const mongoose = require("mongoose");
const { FlightPromoRedemption: Redemption } = require("../src/models/FlightPromotion");
(async () => {
  if (process.argv[2] !== "apply") throw new Error("Pass apply to remove the obsolete per-user index.");
  await mongoose.connect(process.env.MONGODB_URI);
  const collection = Redemption.collection;
  const indexes = await collection.indexes();
  const old = indexes.find(i => i.unique && Object.keys(i.key).length === 2 &&
    i.key.campaignId === 1 && i.key.userId === 1);
  const key = indexes.find(i => i.unique && i.key.redemptionKey === 1);
  if (!key) throw new Error("Create the unique redemptionKey index before migrating.");
  if (old) await collection.dropIndex(old.name);
  console.log(old ? "Obsolete per-user index removed; records retained." : "No obsolete index found.");
})().catch(e => { console.error(e.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
