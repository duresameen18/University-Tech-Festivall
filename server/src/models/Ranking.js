import mongoose from "mongoose";

const rankedSchema = new mongoose.Schema({
  entry: { type: mongoose.Schema.Types.ObjectId, ref: "Entry", required: true },
  teamName: String,
  design: Number,
  execution: Number,
  impact: Number,
  total: Number,
  rank: Number,
  qualified: Boolean,
  reason: { type: String, default: null },
}, { _id: false });

const rankingSchema = new mongoose.Schema({
  event: { type: mongoose.Schema.Types.ObjectId, ref: "Event", required: true },
  version: { type: Number, required: true },
  rankings: { type: [rankedSchema], default: [] },
  publishedAt: { type: Date, required: true },
  publishedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  immutable: { type: Boolean, default: true },
}, { timestamps: true });

rankingSchema.index({ event: 1, version: 1 }, { unique: true });
export default mongoose.model("Ranking", rankingSchema);
