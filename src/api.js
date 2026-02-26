import axios from "axios";

const API = axios.create({
  baseURL: "https://chatbackend-ruwj.onrender.com" 
  // baseURL: process.env.NODE_ENV === 'production' ? "http://localhost:5000" : "/",
  // baseURL: "https://7kj0m21z-4000.inc1.devtunnels.ms/",
});

API.interceptors.request.use((req) => {
  // // 🔹 ngrok warning bypass
  // req.headers["ngrok-skip-browser-warning"] = "true";

  const t = localStorage.getItem("token");
  if (t) req.headers.Authorization = `Bearer ${t}`;


  
  return req;
});

export default API;
