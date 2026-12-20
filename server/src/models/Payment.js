import mongoose from "mongoose";

const paymentSchema = new mongoose.Schema({
  entry: { type: mongoose.Schema.Types.ObjectId, ref: "Entry", required: true },
  reference: { type: String, required: true, trim: true },
  referenceNormalized: { type: String, required: true, unique: true, index: true },
  amount: { type: Number, required: true, min: 0, validate: Number.isInteger },
  status: { type: String, enum: ["Pending", "Verified", "Rejected"], default: "Pending" },
  submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  submittedAt: { type: Date, required: true },
  decidedAt: { type: Date, default: null },
  decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  reason: { type: String, default: null },
  transactionId: { type: String, default: null },
}, { timestamps: true });

paymentSchema.index({ entry: 1, status: 1 });
export default mongoose.model("Payment", paymentSchema);
