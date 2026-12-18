const express = require("express");
const Conversation = require("../models/Conversation");

const router = express.Router();
const MAX_TITLE_LENGTH = 100;
const MAX_MESSAGES = 500;
const MAX_MESSAGE_LENGTH = 16000;

function isValidConversationId(id) {
  return typeof id === "string" && id.length > 0 && id.length <= 128;
}

function validateConversation(body) {
  if (
    !body ||
    typeof body.title !== "string" ||
    !body.title.trim() ||
    body.title.length > MAX_TITLE_LENGTH ||
    !Array.isArray(body.messages) ||
    body.messages.length > MAX_MESSAGES
  ) {
    return false;
  }

  return body.messages.every(
    (message) =>
      message &&
      (message.role === "You" || message.role === "AI") &&
      typeof message.text === "string" &&
      message.text.length > 0 &&
      message.text.length <= MAX_MESSAGE_LENGTH
  );
}

router.get("/", async (req, res, next) => {
  try {
    const conversations = await Conversation.find({
      googleUserId: req.googleUserId,
    })
      .sort({ updatedAt: -1 })
      .lean();

    return res.json(
      conversations.map((conversation) => ({
        id: conversation.conversationId,
        title: conversation.title,
        messages: conversation.messages,
        updatedAt: conversation.updatedAt,
      }))
    );
  } catch (error) {
    return next(error);
  }
});

router.put("/:conversationId", async (req, res, next) => {
  const { conversationId } = req.params;
  if (!isValidConversationId(conversationId) || !validateConversation(req.body)) {
    return res.status(400).json({ error: "Conversation data is invalid." });
  }

  const updatedAt = Number(req.body.updatedAt);
  if (!Number.isFinite(updatedAt)) {
    return res.status(400).json({ error: "Conversation timestamp is invalid." });
  }

  try {
    await Conversation.findOneAndUpdate(
      { googleUserId: req.googleUserId, conversationId },
      {
        $set: {
          title: req.body.title.trim(),
          messages: req.body.messages,
          updatedAt,
        },
        $setOnInsert: { googleUserId: req.googleUserId, conversationId },
      },
      { upsert: true, runValidators: true }
    );

    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});

router.delete("/:conversationId", async (req, res, next) => {
  if (!isValidConversationId(req.params.conversationId)) {
    return res.status(400).json({ error: "Conversation ID is invalid." });
  }

  try {
    await Conversation.deleteOne({
      googleUserId: req.googleUserId,
      conversationId: req.params.conversationId,
    });
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
