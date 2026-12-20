import mongoose from "mongoose";
import { DIVISIONS, ENTRY_STATUS, FORMATS } from "../config/constants.js";

/**
 * One place requested in an event: an individual workshop entry or a team
 * competition entry. Roster, captain and division are snapshots taken at
 * submission, so a member's history never changes after the fact.
 */
const rosterMemberSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true },
    email: { type: String, required: true },
  },
  { _id: false }
);

const entrySchema = new mongoose.Schema(
  {
    // Unique, increasing; orders same-minute requests and forms the public entry ID.
    sequence: { type: Number, required: true, unique: true },
    event: { type: mongoose.Schema.Types.ObjectId, ref: "Event", required: true },
    eventCode: { type: String, required: true },
    format: { type: String, enum: Object.values(FORMATS), required: true },
    team: { type: mongoose.Schema.Types.ObjectId, ref: "Team", default: null },
    teamName: { type: String, default: null },
    captain: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }, // workshop entrant or team captain
    division: { type: String, enum: DIVISIONS, required: true },
    roster: { type: [rosterMemberSchema], required: true },
    status: { type: String, enum: Object.values(ENTRY_STATUS), required: true },
    submittedAt: { type: Date, required: true },
    confirmedAt: { type: Date, default: null },
    endedAt: { type: Date, default: null }, // withdrawal or expiry time
    withdrawnBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    withdrawalReason: { type: String, default: null },
    originalFee: { type: Number, default: 0 },
    discountPercent: { type: Number, default: 0 },
    charge: { type: Number, default: 0 },
    verifiedAmount: { type: Number, default: 0 },
    balance: { type: Number, default: 0 },
    refundEntitlement: { type: Number, default: 0 },
    refundedAmount: { type: Number, default: 0 },
    refundStillDue: { type: Number, default: 0 },
    attendance: { type: Map, of: String, default: {} },
    cancellationId: { type: String, default: null },
    cancellationEntitlementSet: { type: Boolean, default: false },
    invoiceStatus: { type: String, enum: ["Unpaid", "Settled", "Refunded"], default: "Unpaid" },
  },
  { timestamps: true }
);

entrySchema.virtual("entryId").get(function entryId() {
  return `EN-${String(this.sequence).padStart(6, "0")}`;
});

entrySchema.index({ event: 1, status: 1 });
entrySchema.index({ "roster.user": 1, status: 1 });

export default mongoose.model("Entry", entrySchema);
