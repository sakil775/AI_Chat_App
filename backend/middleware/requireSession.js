const jwt = require("jsonwebtoken");

const SESSION_COOKIE_NAME = "ai_chat_session";

function requireSession(req, res, next) {
  const sessionSecret = process.env.SESSION_SECRET;
  if (!sessionSecret || sessionSecret.length < 32) {
    return res
      .status(503)
      .json({ error: "Session authentication is not configured." });
  }

  const sessionToken = req.cookies && req.cookies[SESSION_COOKIE_NAME];
  if (!sessionToken) {
    return res.status(401).json({ error: "Sign in to continue." });
  }

  try {
    const session = jwt.verify(sessionToken, sessionSecret);
    if (!session || typeof session.googleId !== "string") {
      return res.status(401).json({ error: "Your session is invalid." });
    }

    req.googleUserId = session.googleId;
    return next();
  } catch (error) {
    if (
      error instanceof jwt.JsonWebTokenError ||
      error instanceof jwt.TokenExpiredError
    ) {
      return res.status(401).json({ error: "Your session is invalid or expired." });
    }
    return next(error);
  }
}

requireSession.cookieName = SESSION_COOKIE_NAME;

module.exports = requireSession;
