require("dotenv").config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const requireDatabase = require("./middleware/requireDatabase");
const requireSession = require("./middleware/requireSession");

const app = express();
const port = process.env.PORT || 5000;
const configuredOrigins = (process.env.FRONTEND_ORIGIN || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const developmentOrigins = ["http://localhost:3000", "http://127.0.0.1:3000"];

app.disable("x-powered-by");
app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      const isAllowed =
        !origin ||
        configuredOrigins.includes(origin) ||
        (process.env.NODE_ENV !== "production" &&
          developmentOrigins.includes(origin));

      callback(
        isAllowed ? null : new Error("Origin is not allowed by CORS"),
        isAllowed
      );
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE"],
    allowedHeaders: ["Content-Type"],
  })
);
app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());

app.get("/", (req, res) => {
  res.send("Server is running!");
});

app.get("/healthz", (req, res) => {
  res.status(200).json({ status: "ok" });
});

app.use("/api/auth", require("./routes/auth"));
app.use("/api/chat", requireSession, require("./routes/chat"));
app.use(
  "/api/conversations",
  requireSession,
  requireDatabase,
  require("./routes/conversations")
);

app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  if (err.message === "Origin is not allowed by CORS") {
    return res.status(403).json({ error: "Origin is not allowed." });
  }

  if (err.type === "entity.too.large") {
    return res.status(413).json({ error: "Request body is too large." });
  }

  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Request body must be valid JSON." });
  }

  console.error("Unhandled request error:", err.message);
  return res.status(500).json({ error: "Internal server error." });
});

module.exports = app;

if (require.main === module) {
  app.listen(port, () => {
    console.log(`Server running on port ${port}`);
  });
}
