// src/socket.js
import { io } from "socket.io-client";

const SOCKET_URL =  "https://chatbackend-ruwj.onrender.com"

const socket = io(SOCKET_URL, {
  autoConnect: false,
  transports: ["websocket", "polling"],
  reconnection: true,
  reconnectionAttempts: 10,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 5000,
  forceNew: false,
});

// Debug logging
socket.on("connect", () => {
  console.log("✅ Socket connected:", socket.id);
});

socket.on("disconnect", (reason) => {
  console.log("❌ Socket disconnected:", reason);
});

socket.on("error", (error) => {
  console.error("⚠️ Socket error:", error);
});

export default socket;
