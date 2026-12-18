const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ["You", "AI"], required: true },
    text: { type: String, required: true },
  },
  { _id: false }
);

const conversationSchema = new mongoose.Schema(
  {
    googleUserId: { type: String, required: true },
    conversationId: { type: String, required: true },
    title: { type: String, required: true },
    messages: { type: [messageSchema], default: [] },
    updatedAt: { type: Number, required: true },
  },
  { versionKey: false }
);

conversationSchema.index(
  { googleUserId: 1, conversationId: 1 },
  { unique: true }
);

module.exports =
  mongoose.models.Conversation ||
  mongoose.model("Conversation", conversationSchema);
