import { io } from "https://cdn.socket.io/4.7.2/socket.io.esm.min.js";

/* ================= CONNECT ================= */

const socket = io("http://localhost:5000",{
 transports:["websocket"],
 auth:{
  token: localStorage.getItem("accessToken")
 }
});

/* ================= DEBUG ================= */

socket.on("connect",()=>{
 console.log("✅ Connected:", socket.id);
});

socket.on("connect_error",(err)=>{
 console.error("❌ Socket error:", err.message);
});

/* ================= SEND ================= */

function sendMessage(to,message){

 socket.emit("send_message",{
  to,
  message
 });

}

/* ================= RECEIVE ================= */

socket.on("receive_message",(data)=>{

 console.log("📩 New message:", data);

});

/* ================= SENT CONFIRM ================= */

socket.on("message_sent",(data)=>{

 console.log("✅ Message saved:", data);

});