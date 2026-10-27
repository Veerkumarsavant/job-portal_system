const jwt = require("jsonwebtoken");
const Message = require("./models/Message");
const Notification = require("./models/Notification");
const User = require("./models/User");

function setupSocket(io) {
<<<<<<< HEAD
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) {
        return next(new Error("Unauthorized"));
      }
      const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
=======

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;

      if (!token) {
        return next(new Error("Unauthorized"));
      }

      const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);

>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
      const user = await User.findById(decoded.id).select("_id name");
      if (!user) {
        return next(new Error("Unauthorized"));
      }
<<<<<<< HEAD
      socket.user = user;
      next();
=======

      socket.user = user;
      next();

>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
    } catch (err) {
      return next(new Error("Unauthorized"));
    }
  });


  io.on("connection", (socket) => {
    const userId = socket.user._id.toString();
<<<<<<< HEAD
    console.log("🟢 Connected:", userId);
    socket.join(userId);
    io.emit("onlineUsers", getOnlineUsers(io));
    socket.on("sendMessage", async ({ to, text, image, audio }, callback) => {
      try {
        const roomId = [userId, to].sort().join("_");
        socket.join(roomId);
=======

    console.log("🟢 Connected:", userId);

    socket.join(userId);


    io.emit("onlineUsers", getOnlineUsers(io));

    socket.on("sendMessage", async ({ to, text, image, audio }, callback) => {
      try {
        const roomId = [userId, to].sort().join("_");

  
        socket.join(roomId);

>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
        const message = await Message.create({
          sender: userId,
          receiver: to,
          roomId,
          text: text || "",
          attachments: [
            ...(image ? [image] : []),
            ...(audio ? [audio] : [])
          ],
          status: "sent",
          readBy: [userId]
        });

        await message.populate("sender", "name");
<<<<<<< HEAD
        io.to(roomId).emit("newMessage", message);
        socket.emit("messageSent", message);
        if (callback) callback({ status: "ok", message });
=======

  
        io.to(roomId).emit("newMessage", message);

  
        socket.emit("messageSent", message);


        if (callback) callback({ status: "ok", message });

  
>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
        const notification = await Notification.create({
          recipient: to,
          sender: userId,
          type: "message",
          message: "sent you a message",
          link: `/user/messages.html?user=${userId}`
        });
<<<<<<< HEAD
        io.to(to).emit("newNotification", notification);
=======

        io.to(to).emit("newNotification", notification);

>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
      } catch (err) {
        console.error("❌ Message error:", err);
        if (callback) callback({ status: "error" });
      }
    });
<<<<<<< HEAD
=======



>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
    socket.on("joinChat", ({ otherUserId }) => {
      const room = [userId, otherUserId].sort().join("_");
      socket.join(room);
    });

    socket.on("leaveChat", ({ otherUserId }) => {
      const room = [userId, otherUserId].sort().join("_");
      socket.leave(room);
    });

<<<<<<< HEAD
=======

>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
    socket.on("typing", ({ to }) => {
      const room = [userId, to].sort().join("_");
      socket.to(room).emit("userTyping", { from: userId });
    });

    socket.on("stopTyping", ({ to }) => {
      const room = [userId, to].sort().join("_");
      socket.to(room).emit("userStoppedTyping", { from: userId });
    });

<<<<<<< HEAD
=======

>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
    socket.on("messageSeen", async ({ from }) => {
      try {
        await Message.updateMany(
          {
            sender: from,
            receiver: userId,
            status: { $ne: "seen" }
          },
          { status: "seen" }
        );
<<<<<<< HEAD
        io.to(from).emit("messageSeen", { by: userId });
=======

        io.to(from).emit("messageSeen", { by: userId });

>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
      } catch (err) {
        console.error("❌ Seen error:", err);
      }
    });


    socket.on("postInteraction", async ({ to, type, postId }) => {
      try {
        const notification = await Notification.create({
          recipient: to,
          sender: userId,
          type,
          message:
            type === "post_like"
              ? "liked your post"
              : "commented on your post",
          link: `/posts/${postId}`
        });

        io.to(to).emit("newNotification", notification);

      } catch (err) {
        console.error("❌ Post interaction error:", err);
      }
    });

<<<<<<< HEAD
    socket.on("disconnect", () => {
      console.log("🔴 Disconnected:", userId);
=======

    socket.on("disconnect", () => {
      console.log("🔴 Disconnected:", userId);

>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
      io.emit("onlineUsers", getOnlineUsers(io));
    });

  });
}

<<<<<<< HEAD
function getOnlineUsers(io) {
  const users = [];
=======

function getOnlineUsers(io) {
  const users = [];

>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
  for (let [room, sockets] of io.sockets.adapter.rooms) {
    if (!io.sockets.sockets.get(room)) {
      users.push(room);
    }
  }
<<<<<<< HEAD
  return users;
}
=======

  return users;
}

>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
module.exports = { setupSocket };