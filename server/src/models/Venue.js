import mongoose from "mongoose";

const venueSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true, uppercase: true, trim: true, match: /^[A-Z0-9]+$/ },
  name: { type: String, required: true, trim: true },
  seats: { type: Number, required: true, min: 1, validate: Number.isInteger },
}, { timestamps: true });

export default mongoose.model("Venue", venueSchema);
