const { createClient } = require("redis");
const redisClient = createClient({
  url: process.env.REDIS_URL || "redis://127.0.0.1:6379",
  socket: {
    reconnectStrategy: (retries) => {
      if (retries > 5) {
        console.log("⚠ Redis unavailable. Running without cache.");
        return new Error("Redis disabled");
      }
      return 2000;
    }
  }
});
redisClient.on("connect", () => {
  console.log("✅ Redis connected");
});
redisClient.on("error", (err) => {
  console.log("Redis error:", err.message);
});
(async () => {
  try {
    await redisClient.connect();
  } catch (err) {
    console.log("⚠ Redis not running. App will continue.");
  }
})();
module.exports = redisClient;