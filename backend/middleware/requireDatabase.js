const mongoose = require("mongoose");

let connectionPromise;

async function connectToDatabase() {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is not configured.");
  }

  if (mongoose.connection.readyState === 1) {
    return;
  }

  if (!connectionPromise) {
    connectionPromise = mongoose
      .connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 })
      .catch((error) => {
        connectionPromise = null;
        throw error;
      });
  }

  await connectionPromise;
}

async function requireDatabase(req, res, next) {
  if (!process.env.MONGODB_URI) {
    return res.status(503).json({ error: "MongoDB is not configured." });
  }

  try {
    await connectToDatabase();
    return next();
  } catch (error) {
    console.error("MongoDB connection failed:", error.message);
    return res.status(503).json({ error: "Could not connect to MongoDB." });
  }
}

module.exports = requireDatabase;
