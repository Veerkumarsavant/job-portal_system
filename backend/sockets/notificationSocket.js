const jwt = require("jsonwebtoken");

module.exports = (io) => {

  /* ================= AUTH ================= */

  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth.token;

      if (!token) return next(new Error("Auth error"));

      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      socket.userId = decoded.id;

      next();

    } catch (err) {
      next(new Error("Auth error"));
    }
  });

  /* ================= CONNECTION ================= */

  io.on("connection", (socket) => {

    const userId = socket.userId;

    console.log("🟢 Connected:", userId);

    socket.join(userId.toString());

    socket.on("notification:delivered", (id) => {
      console.log("Delivered:", id);
    });

    socket.on("notification:read", (id) => {
      console.log("Read:", id);
    });

    socket.on("disconnect", () => {
      console.log("🔴 Disconnected:", userId);
    });

  });
};