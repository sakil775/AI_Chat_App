const express = require("express");
const jwt = require("jsonwebtoken");
const { OAuth2Client } = require("google-auth-library");
const requireDatabase = require("../middleware/requireDatabase");
const requireSession = require("../middleware/requireSession");
const User = require("../models/User");

const router = express.Router();
const googleClient = new OAuth2Client();
const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

function getSessionCookieOptions() {
  const isProduction = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    path: "/",
    sameSite: isProduction ? "none" : "lax",
    secure: isProduction,
  };
}

function toPublicUser(user) {
  return {
    id: user._id.toString(),
    email: user.email,
    name: user.name,
    picture: user.picture,
  };
}

router.post("/google", requireDatabase, async (req, res, next) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return res.status(503).json({ error: "Google sign-in is not configured." });
  }

  const sessionSecret = process.env.SESSION_SECRET;
  if (!sessionSecret || sessionSecret.length < 32) {
    return res
      .status(503)
      .json({ error: "Session authentication is not configured." });
  }

  const credential =
    req.body && typeof req.body.credential === "string"
      ? req.body.credential
      : "";
  if (!credential) {
    return res.status(400).json({ error: "A Google credential is required." });
  }

  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: clientId,
    });
    payload = ticket.getPayload();
  } catch (error) {
    return res
      .status(401)
      .json({ error: "Google sign-in credential is invalid." });
  }

  if (!payload || !payload.sub) {
    return res
      .status(401)
      .json({ error: "Google sign-in credential is invalid." });
  }

  try {
    const user = await User.findOneAndUpdate(
      { googleId: payload.sub },
      {
        $set: {
          email: payload.email || "",
          name: payload.name || "",
          picture: payload.picture || "",
          lastLoginAt: new Date(),
        },
        $setOnInsert: { googleId: payload.sub },
      },
      { new: true, upsert: true, runValidators: true }
    );
    const sessionToken = jwt.sign(
      { googleId: user.googleId },
      sessionSecret,
      { expiresIn: "7d" }
    );

    res.cookie(
      requireSession.cookieName,
      sessionToken,
      { ...getSessionCookieOptions(), maxAge: SESSION_DURATION_MS }
    );
    return res.json({ user: toPublicUser(user) });
  } catch (error) {
    return next(error);
  }
});

router.get("/me", requireSession, requireDatabase, async (req, res, next) => {
  try {
    const user = await User.findOne({ googleId: req.googleUserId }).lean();
    if (!user) {
      res.clearCookie(requireSession.cookieName, getSessionCookieOptions());
      return res.status(401).json({ error: "Your account could not be found." });
    }

    return res.json({ user: toPublicUser(user) });
  } catch (error) {
    return next(error);
  }
});

router.post("/logout", (req, res) => {
  res.clearCookie(requireSession.cookieName, getSessionCookieOptions());
  return res.status(204).end();
});

module.exports = router;
