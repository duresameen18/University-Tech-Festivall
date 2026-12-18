import mongoose from "mongoose";

/** A named team for one competition. `members` always includes the captain. */
const teamSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    event: { type: mongoose.Schema.Types.ObjectId, ref: "Event", required: true },
    captain: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    members: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    // Locked while the team has an active (confirmed or waiting) entry.
    locked: { type: Boolean, default: false },
  },
  { timestamps: true }
);

teamSchema.index({ event: 1, members: 1 });
teamSchema.index({ event: 1, name: 1 }, { unique: true, collation: { locale: "en", strength: 2 } });

export default mongoose.model("Team", teamSchema);
