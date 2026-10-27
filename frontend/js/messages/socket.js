import { io } from "https://cdn.socket.io/4.7.2/socket.io.esm.min.js";

<<<<<<< HEAD
=======
/* ================= CONNECT ================= */

>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
const socket = io("http://localhost:5000",{
 transports:["websocket"],
 auth:{
  token: localStorage.getItem("accessToken")
 }
});

<<<<<<< HEAD
=======
/* ================= DEBUG ================= */

>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
socket.on("connect",()=>{
 console.log("✅ Connected:", socket.id);
});

socket.on("connect_error",(err)=>{
 console.error("❌ Socket error:", err.message);
});

<<<<<<< HEAD
function sendMessage(to,message){
 socket.emit("send_message",{to,message});
}

socket.on("receive_message",(data)=>{
 console.log("📩 New message:", data);
});

socket.on("message_sent",(data)=>{
 console.log("✅ Message saved:", data);
=======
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

>>>>>>> 5699061a6c4bc00f5922928d350f5bffcfa436d2
});