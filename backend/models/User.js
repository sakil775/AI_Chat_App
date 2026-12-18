const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    googleId: { type: String, required: true, unique: true },
    email: { type: String, default: "" },
    name: { type: String, default: "" },
    picture: { type: String, default: "" },
    lastLoginAt: { type: Date, required: true },
  },
  { timestamps: true, versionKey: false }
);

module.exports =
  mongoose.models.User || mongoose.model("User", userSchema);
