const express = require("express");
const OpenAI = require("openai");

const router = express.Router();
const MAX_MESSAGE_LENGTH = 4000;

router.post("/", async (req, res) => {
  const message =
    req.body && typeof req.body.message === "string"
      ? req.body.message.trim()
      : "";

  if (!message) {
    return res.status(400).json({ error: "A non-empty message is required." });
  }

  if (message.length > MAX_MESSAGE_LENGTH) {
    return res.status(400).json({
      error: `Messages must be ${MAX_MESSAGE_LENGTH} characters or fewer.`,
    });
  }

  if (!process.env.GROQ_API_KEY) {
    return res.status(503).json({ error: "Chat service is not configured." });
  }

  try {
    const groq = new OpenAI({
      apiKey: process.env.GROQ_API_KEY,
      baseURL: "https://api.groq.com/openai/v1",
      timeout: 30000,
      maxRetries: 0,
    });
    const completion = await groq.chat.completions.create({
      model: process.env.GROQ_MODEL || "openai/gpt-oss-20b",
      messages: [
        {
          role: "system",
          content:
            "You are Qurtuba, a helpful AI assistant. Do not identify yourself as ChatGPT or claim to be a different assistant.",
        },
        { role: "user", content: message },
      ],
    });

    const reply = completion.choices[0]?.message?.content;
    if (!reply) {
      console.error("Groq returned an empty chat response.");
      return res.status(502).json({ error: "Could not generate a response." });
    }

    return res.json({ reply });
  } catch (error) {
    console.error("Groq chat request failed:", error.message);
    return res.status(502).json({ error: "Could not generate a response." });
  }
});

module.exports = router;