import { useEffect, useState } from "react";
import "./styles.css";
import API from "./api";
import socket from "./socket";
import Auth from "./Pages/Auth";
import Chat from "./Pages/Chat";
import CallModal from "./component/CallModal";

export default function App() {
  const [me, setMe] = useState(null);
  const [loading, setLoading] = useState(true);

  // Global call state - survives page/chat changes
  const [incomingCall, setIncomingCall] = useState(false);
  const [callData, setCallData] = useState(null);
  const [callOffer, setCallOffer] = useState(null);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      setLoading(false);
      return;
    }

    API.get("/auth/me")
      .then((r) => setMe(r.data))
      .catch(() => {
        localStorage.removeItem("token");
        setMe(null);
      })
      .finally(() => setLoading(false));
  }, []);

  // Global socket listener for incoming calls - shows even outside chat
  useEffect(() => {
    if (!me?.email) return;

    const handleIncomingCall = (data) => {
      console.log("📞 Incoming call (app-level):", data);
      setCallData({
        fromEmail: data.fromEmail,
        callType: data.callType || "audio",
        callId: data.callId, // Store callId from initial signal
        chatId: data.chatId,
      });
      setCallOffer(null); // Will arrive via callOffer event
      setIncomingCall(true);
    };

    const handleCallOffer = (payload) => {
      console.log("📋 Call offer received (app-level):", payload);
      if (payload?.offer) {
        setCallOffer(payload.offer);
      }
      // Update callId if we have it now
      if (payload?.callId) {
        setCallData((prev) => ({ ...prev, callId: payload.callId }));
      }
    };

    socket.on("incomingCall", handleIncomingCall);
    socket.on("callOffer", handleCallOffer);

    return () => {
      socket.off("incomingCall", handleIncomingCall);
      socket.off("callOffer", handleCallOffer);
    };
  }, [me?.email]);

  const handleCloseCall = () => {
    setIncomingCall(false);
    setCallData(null);
    setCallOffer(null);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-900 text-white">
        Loading...
      </div>
    );
  }

  return (
    <>
      {me ? <Chat me={me} setMe={setMe} /> : <Auth onAuth={setMe} />}

      {/* Global call modal - shows even outside chat */}
      {incomingCall && callData?.fromEmail && me && (
        <CallModal
          me={me}
          otherEmail={callData.fromEmail}
          otherUserId={callData.otherUserId}
          chatId={callData.chatId}
          incomingCall={true}
          offer={callOffer}
          callType={callData.callType}
          onClose={handleCloseCall}
        />
      )}
    </>
  );
}
