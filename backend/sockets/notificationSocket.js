const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../models/User");

module.exports = (io) => {
    const onlineUsers = new Map();

    const emitOnlineUsers = () => {
        io.emit("onlineUsers", Array.from(onlineUsers.keys()));
    };

    io.use(async (socket, next) => {
        try {
            const token = socket.handshake.auth?.token;

            if (!token) {
                return next(new Error("Authentication token missing"));
            }

            const accessSecret =
                process.env.JWT_ACCESS_SECRET ||
                process.env.JWT_SECRET;

            if (!accessSecret) {
                console.error("JWT_ACCESS_SECRET or JWT_SECRET is missing");
                return next(new Error("Authentication configuration error"));
            }

            const decoded = jwt.verify(
                token,
                accessSecret
            );

            if (
                decoded.type !== "access" ||
                !decoded.id
            ) {
                return next(new Error("Invalid access token"));
            }

            const user = await User.findById(decoded.id)
                .select("_id name email role isVerified status");

            if (
                !user ||
                !user.isVerified ||
                user.status === "suspended"
            ) {
                return next(new Error("User not authorized"));
            }

            socket.userId = user._id.toString();
            socket.user = user;
            socket.data.userId = socket.userId;

            next();

        } catch (err) {
            console.error(
                "Socket authentication failed:",
                err.message
            );

            next(new Error("Authentication failed"));
        }
    });

    // Socket connection
    io.on("connection", (socket) => {

        const userId = socket.userId;

        console.log("🟢 Socket connected:", userId);

        // Join personal notification room
        socket.join(userId);

        if (!onlineUsers.has(userId)) {
            onlineUsers.set(userId, new Set());
        }
        onlineUsers.get(userId).add(socket.id);
        emitOnlineUsers();

        socket.on("joinProfile", (profileId) => {
            if (
                typeof profileId === "string" &&
                profileId === userId
            ) {
                socket.join(`profile:${profileId}`);
            }
        });

        socket.on("joinChat", (data) => {
            const otherUserId = data?.otherUserId;

            if (
                typeof otherUserId !== "string" ||
                !mongoose.Types.ObjectId.isValid(otherUserId) ||
                otherUserId === userId
            ) {
                return;
            }

            socket.join([userId, otherUserId].sort().join("_"));
        });

        socket.on("leaveChat", (data) => {
            const otherUserId = data?.otherUserId;

            if (
                typeof otherUserId !== "string" ||
                !mongoose.Types.ObjectId.isValid(otherUserId) ||
                otherUserId === userId
            ) {
                return;
            }

            socket.leave([userId, otherUserId].sort().join("_"));
        });

        // Confirm room connection
        socket.emit("socket:ready", {
            userId
        });

        // Notification delivered acknowledgement
        socket.on("notification:delivered", (id) => {
            console.log(
                "Notification delivered:",
                id,
                "User:",
                userId
            );
        });

        // Notification read acknowledgement
        socket.on("notification:read", (id) => {
            console.log(
                "Notification read:",
                id,
                "User:",
                userId
            );
        });

        socket.on("disconnect", (reason) => {
            const sockets =
                onlineUsers.get(userId);

            if (sockets) {
                sockets.delete(socket.id);
                if (sockets.size === 0) {
                    onlineUsers.delete(userId);
                }
            }
            emitOnlineUsers();

            console.log(
                "🔴 Socket disconnected:",
                userId,
                reason
            );
        });

    });

};