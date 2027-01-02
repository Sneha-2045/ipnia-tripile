const mongoose = require("mongoose");
const { Schema } = mongoose;

const campaign = new Schema({
  _id: String, active: { type: Boolean, default: false },
  termsVersion: { type: String, required: true }, terms: { type: String, required: true },
  seniorAge: { type: Number, required: true, min: 18, max: 120 },
  amountUsdCents: { type: Number, required: true, min: 1 },
  budgetUsdCents: { type: Number, required: true, min: 1 },
  remainingUsdCents: { type: Number, required: true, min: 0 },
  fundingReference: { type: String, required: true },
  fulfillmentReference: { type: String, required: true },
  startsAt: { type: Date, required: true }, endsAt: { type: Date, required: true },
}, { timestamps: true });
const claim = new Schema({
  campaignId: { type: String, required: true }, userId: { type: String, required: true },
  type: { type: String, enum: ["student", "senior"], required: true },
  termsVersion: { type: String, required: true }, acceptedAt: { type: Date, required: true },
  status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" },
  verifiedName: String, eligibleThrough: String, seniorEligibleFrom: String,
  acceptedCampaignId: String, acceptedCampaignTermsVersion: String, campaignAcceptedAt: Date,
  reviewedBy: String, reviewedAt: Date, reviewReference: String,
}, { timestamps: true });
claim.index({ campaignId: 1, userId: 1 }, { unique: true });
const redemption = new Schema({
  campaignId: { type: String, required: true }, userId: { type: String, required: true },
  claimId: { type: Schema.Types.ObjectId, required: true },
  orderId: { type: String, required: true, unique: true },
  redemptionKey: { type: String, unique: true, sparse: true },
  offerId: { type: String, required: true }, amountUsdCents: { type: Number, required: true },
  type: { type: String, enum: ["student", "senior"] }, currency: String,
  originalMinor: Number, creditMinor: Number, payableMinor: Number, verificationStatus: String,
  status: { type: String, enum: ["reserved", "redeemed", "released"], default: "reserved" },
  reconciliationReference: String,
}, { timestamps: true });
module.exports = {
  FlightPromoCampaign: mongoose.model("FlightPromoCampaign", campaign),
  FlightPromoClaim: mongoose.model("FlightPromoClaim", claim),
  FlightPromoRedemption: mongoose.model("FlightPromoRedemption", redemption),
};
