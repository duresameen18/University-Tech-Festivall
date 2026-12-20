import mongoose from "mongoose";

const refundSchema = new mongoose.Schema({
  entry: { type: mongoose.Schema.Types.ObjectId, ref: "Entry", required: true },
  transactionId: { type: String, required: true, unique: true },
  amount: { type: Number, required: true, min: 1, validate: Number.isInteger },
  settledAt: { type: Date, required: true },
  settledBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true });

export default mongoose.model("Refund", refundSchema);
