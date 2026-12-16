(() => {
    "use strict";

    if (window.PROCONNECT_SOCKET_INITIALIZED) return;
    window.PROCONNECT_SOCKET_INITIALIZED = true;

    if (typeof window.io !== "function") {
        console.error("Socket.IO client library did not load.");
        return;
    }

    let socket = window.io({
        transports: ["websocket", "polling"],
        auth: {
            token: localStorage.getItem("accessToken")
        },
        reconnection: true,
        reconnectionAttempts: 10,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000
    });

    socket.on("connect", () => {
        console.log("✅ ProConnect Socket Connected:", socket.id);
    });

    socket.on("connect_error", (err) => {
        console.error("❌ Socket Connection Error:", err.message);
    });

    socket.on("disconnect", (reason) => {
        console.log("⚠️ Socket Disconnected:", reason);
    });

    function refreshSocketAuth() {
        const token = localStorage.getItem("accessToken");
        socket.auth = { ...(socket.auth || {}), token };

        if (!socket.connected) {
            socket.connect();
        }
    }

    function sendMessage(to, message) {
        if (!socket.connected) {
            console.error("Socket not connected");
            return;
        }

        socket.emit("send_message", { to, message });
    }

    window.socket = socket;
    window.proConnectSocket = socket;
    window.proconnectSocket = socket;
    window.notificationSocket = socket;
    window.sendMessage = sendMessage;
    window.refreshSocketAuth = refreshSocketAuth;
    window.addEventListener("proconnect:token-refreshed", refreshSocketAuth);
})();