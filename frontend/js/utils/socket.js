import { io } from "https://cdn.socket.io/4.7.2/socket.io.esm.min.js";

// Connect to the current origin
const socket = io({
    transports: ["websocket", "polling"],

    auth: {
        token: localStorage.getItem("accessToken")
    },

    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000
});

// Connection
socket.on("connect", () => {
    console.log("✅ ProConnect Socket Connected:", socket.id);
});

// Connection error
socket.on("connect_error", (err) => {
    console.error("❌ Socket Connection Error:", err.message);
});

// Disconnection
socket.on("disconnect", (reason) => {
    console.log("⚠️ Socket Disconnected:", reason);
});

// Send message
function sendMessage(to, message) {

    if (!socket.connected) {
        console.error("Socket not connected");
        return;
    }

    socket.emit("send_message", {
        to,
        message
    });
}

// Receive message
socket.on("receive_message", (data) => {
    console.log("📩 New Message:", data);
});

// Message sent
socket.on("message_sent", (data) => {
    console.log("✅ Message Saved:", data);
});

// Make available to other frontend scripts
window.proConnectSocket = socket;
window.sendMessage = sendMessage;