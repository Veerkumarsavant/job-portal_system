
const { createClient } = require("redis");

const REDIS_URL = process.env.REDIS_URL;

const redisClient = createClient({
  url: REDIS_URL || "redis://127.0.0.1:6379",
  socket: {
    reconnectStrategy: (retries) => {
      if (retries >= 5) {
        console.log("⚠ Redis unavailable. Running without cache.");
        return new Error("Redis disabled"); // stop retrying
      }
      return Math.min((retries + 1) * 1000, 5000);
    }
  }
});

// Log each distinct error message only once (stops the ECONNREFUSED spam)
let lastError = "";
redisClient.on("error", (err) => {
  if (err.message !== lastError) {
    lastError = err.message;
    console.log("Redis error:", err.message);
  }
});

redisClient.on("ready", () => {
  lastError = "";
  console.log("✅ Redis connected");
});

if (REDIS_URL) {
  redisClient.connect().catch(() => {
    console.log("⚠ Redis not reachable. App will continue without it.");
  });
} else {
  console.log("⚠ REDIS_URL not set. Redis disabled; app continues without cache.");
}

module.exports = redisClient;