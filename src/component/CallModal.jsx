// src/components/CallModal.jsx
import { useEffect, useRef, useState, useCallback } from "react";
import socket from "../socket";
import { callsAPI } from "../api-utils";

export default function CallModal({
  me,
  otherEmail,
  otherUserId,
  chatId,
  incomingCall,
  onClose,
  offer: incomingOffer,
  callType = "audio",
}) {
  const localAudioRef = useRef(null);
  const remoteAudioRef = useRef(null);

  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const mountedRef = useRef(false);
  const candidateQueue = useRef([]);
  const endedRef = useRef(false);

  const [callState, setCallState] = useState(incomingCall ? "incoming" : "calling");
  const [callStarted, setCallStarted] = useState(false);
  const [mediaError, setMediaError] = useState(null);
  const [hasPermission, setHasPermission] = useState(null);

  const configuration = {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
      { urls: "stun:stun2.l.google.com:19302" },
    ],
  };

  // --- NEW: Mic & Speaker states ---
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isSpeakerMuted, setIsSpeakerMuted] = useState(false);
  const [speakerVolume, setSpeakerVolume] = useState(1); // 0..1

  const [callDuration, setCallDuration] = useState(0);
  const timerRef = useRef(null);

  // ------------------ Helpers ------------------
  const safeSetState = (fn) => {
    if (mountedRef.current) fn();
  };

  const stopStream = (stream) => {
    if (!stream) return;
    stream.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {}
    });
  };

  const clearTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const cleanup = useCallback(() => {
    clearTimer();

    // stop media
    if (localAudioRef.current?.srcObject) {
      stopStream(localAudioRef.current.srcObject);
      localAudioRef.current.srcObject = null;
    }
    if (remoteAudioRef.current?.srcObject) {
      stopStream(remoteAudioRef.current.srcObject);
      remoteAudioRef.current.srcObject = null;
    }

    if (localStreamRef.current) {
      stopStream(localStreamRef.current);
      localStreamRef.current = null;
    }

    // close pc
    if (pcRef.current) {
      try {
        pcRef.current.ontrack = null;
        pcRef.current.onicecandidate = null;
        pcRef.current.oniceconnectionstatechange = null;
        pcRef.current.close();
      } catch {}
      pcRef.current = null;
    }
  }, []);

  const [callId, setCallId] = useState(null);
  const [remoteOffer, setRemoteOffer] = useState(incomingOffer || null);

  function endCall({ notify = true } = {}) {
    if (endedRef.current) return; // prevent double end
    endedRef.current = true;

    try {
      if (notify && callId) {
        callsAPI.endCall(callId).catch((err) => {
          console.error("❌ Error ending call via API:", err);
        });
      }

      if (notify && otherEmail) {
        socket.emit("endCall", {
          toEmail: otherEmail,
          fromEmail: me?.email,
          callId: callId,
        });
      }
    } catch {}

    cleanup();
    safeSetState(() => {
      setCallStarted(false);
      setCallState("ended");
    });

    onClose?.();
  }

  const attachRemote = (stream) => {
    const audio = remoteAudioRef.current;
    if (!audio) return;

    audio.srcObject = stream;
    audio.autoplay = true;
    audio.playsInline = true;
    audio.muted = isSpeakerMuted; // NEW
    audio.volume = speakerVolume; // NEW

    const play = async () => {
      try {
        await audio.play();
      } catch (err) {
        const unlock = async () => {
          try {
            await audio.play();
          } catch (e) {
            console.error("Autoplay still blocked:", e);
          }
          window.removeEventListener("click", unlock);
          window.removeEventListener("touchstart", unlock);
          window.removeEventListener("keydown", unlock);
        };

        window.addEventListener("click", unlock, { once: true });
        window.addEventListener("touchstart", unlock, { once: true });
        window.addEventListener("keydown", unlock, { once: true });
      }
    };

    play();
  };

  const attachLocal = (stream) => {
    if (!localAudioRef.current) return;
    localAudioRef.current.srcObject = stream;
  };

  const ensurePeerConnection = () => {
    if (pcRef.current) return pcRef.current;

    const pc = new RTCPeerConnection(configuration);

    pc.ontrack = (event) => {
      let stream = event.streams?.[0];

      if (!stream) {
        stream = new MediaStream([event.track]);
      }

      // ensure remote audio track enabled
      stream.getAudioTracks().forEach((track) => (track.enabled = true));

      attachRemote(stream);
      safeSetState(() => setCallState("connected"));
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit("iceCandidate", {
          toEmail: otherEmail,
          fromEmail: me?.email,
          candidate: event.candidate,
          callId: callId,
        });
      }
    };

    pc.oniceconnectionstatechange = () => {
      const s = pc.iceConnectionState;
      if (s === "failed" || s === "closed") {
        endCall({ notify: false });
      }
    };

    pcRef.current = pc;
    return pc;
  };

  const getMicrophone = async () => {
    const constraints = {
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: callType === "video",
    };

    const stream = await navigator.mediaDevices.getUserMedia(constraints);

    localStreamRef.current = stream;
    attachLocal(stream);

    const pc = ensurePeerConnection();

    const senders = pc.getSenders();
    stream.getTracks().forEach((track) => {
      const alreadyHas = senders.find((s) => s.track && s.track.id === track.id);
      if (!alreadyHas) {
        pc.addTrack(track, stream);
        track.onended = () => endCall({ notify: true });
      }
    });

    // apply current mic mute state to tracks
    stream.getAudioTracks().forEach((t) => (t.enabled = !isMicMuted));

    return stream;
  };

  // ------------------ Timer effect ------------------
  useEffect(() => {
    if (callState === "connected" && !timerRef.current) {
      const startTime = Date.now();
      timerRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - startTime) / 1000);
        safeSetState(() => setCallDuration(elapsed));
      }, 1000);
    } else if (callState !== "connected" && timerRef.current) {
      clearTimer();
      safeSetState(() => setCallDuration(0));
    }

    return () => clearTimer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callState]);

  // ------------------ Speaker state sync to element ------------------
  useEffect(() => {
    const audio = remoteAudioRef.current;
    if (!audio) return;
    audio.muted = isSpeakerMuted;
  }, [isSpeakerMuted]);

  useEffect(() => {
    const audio = remoteAudioRef.current;
    if (!audio) return;
    audio.volume = speakerVolume;
  }, [speakerVolume]);

  // ------------------ Permission check ------------------
  useEffect(() => {
    mountedRef.current = true;
    endedRef.current = false;

    (async () => {
      try {
        if (!navigator.permissions?.query) {
          safeSetState(() => setHasPermission("unknown"));
          return;
        }
        const status = await navigator.permissions.query({ name: "microphone" });
        safeSetState(() => {
          if (status.state === "granted") setHasPermission(true);
          else if (status.state === "prompt") setHasPermission("prompt");
          else setHasPermission(false);
        });

        status.onchange = () => {
          safeSetState(() => setHasPermission(status.state === "granted"));
        };
      } catch {
        safeSetState(() => setHasPermission("unknown"));
      }
    })();

    return () => {
      mountedRef.current = false;
    };
  }, []);

  // ------------------ Socket listeners ------------------
  useEffect(() => {
    const onCallAnswer = async (payload) => {
      try {
        const pc = pcRef.current;
        if (!pc) return;

        const answer = payload?.answer || payload;

        await pc.setRemoteDescription(new RTCSessionDescription(answer));

        // Process queued candidates
        while (candidateQueue.current.length > 0) {
          const c = candidateQueue.current.shift();
          try {
            await pc.addIceCandidate(c);
          } catch (e) {
            console.error("Error adding queued candidate:", e);
          }
        }

        safeSetState(() => {
          setCallStarted(true);
          setCallState("connected");
        });
      } catch (e) {
        console.error("callAnswer error:", e);
        safeSetState(() => setMediaError("Failed to set remote answer."));
      }
    };

    const onIceCandidate = async (payload) => {
      try {
        const pc = pcRef.current;
        const raw =
          payload?.candidate && typeof payload.candidate === "object"
            ? payload.candidate
            : payload;

        if (!raw) return;

        const candidate = raw.candidate ? new RTCIceCandidate(raw) : raw;

        if (pc && pc.remoteDescription) {
          await pc.addIceCandidate(candidate);
        } else {
          candidateQueue.current.push(candidate);
        }
      } catch (e) {
        console.error("addIceCandidate error:", e);
      }
    };

    const onCallEnded = async () => endCall({ notify: false });

    const onCallRejected = async (data) => {
      safeSetState(() => setMediaError(`Call rejected: ${data?.reason || "User declined"}`));
      endCall({ notify: false });
    };

    socket.on("callAnswer", onCallAnswer);
    socket.on("iceCandidate", onIceCandidate);
    socket.on("callEnded", onCallEnded);
    socket.on("callRejected", onCallRejected);

    return () => {
      socket.off("callAnswer", onCallAnswer);
      socket.off("iceCandidate", onIceCandidate);
      socket.off("callEnded", onCallEnded);
      socket.off("callRejected", onCallRejected);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [otherEmail, callId]);

  // incoming offer payload
  useEffect(() => {
    const onCallOffer = (payload) => {
      try {
        if (!payload) return;
        if (payload.fromEmail && payload.fromEmail !== otherEmail) return;
        if (payload.callId) setCallId(payload.callId);
        if (payload.offer) setRemoteOffer(payload.offer);
      } catch (e) {
        console.error("callOffer handler error:", e);
      }
    };

    socket.on("callOffer", onCallOffer);
    return () => socket.off("callOffer", onCallOffer);
  }, [otherEmail]);

  // ------------------ Outgoing call auto start ------------------
  useEffect(() => {
    if (incomingCall) return;

    (async () => {
      try {
        safeSetState(() => setMediaError(null));
        if (!mountedRef.current) return;

        await getMicrophone();
        if (!mountedRef.current) return;

        const pc = ensurePeerConnection();

        const offer = await pc.createOffer();
        if (!mountedRef.current) return;

        await pc.setLocalDescription(offer);

        const effectiveChatId = chatId || "direct-chat";
        const callResponse = await callsAPI.initiateCall(
          effectiveChatId,
          callType,
          otherUserId ? [otherUserId] : []
        );

        const newCallId = callResponse.id || callResponse._id;
        safeSetState(() => setCallId(newCallId));

        socket.emit("initiateCall", {
          toEmail: otherEmail,
          fromEmail: me?.email,
          chatId: effectiveChatId,
          callType,
          callId: newCallId,
        });

        socket.emit("callOffer", {
          toEmail: otherEmail,
          fromEmail: me?.email,
          offer,
          callId: newCallId,
        });

        safeSetState(() => setCallState("calling"));
      } catch (err) {
        console.error("❌ Outgoing call error:", err);

        let msg;
        if (err?.response) {
          msg = `Server error: ${err.response.status} ${err.response.data?.error || err.response.data || err.message}`;
        } else if (err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError") {
          msg = "Please allow microphone permission in browser settings.";
        } else if (err?.name === "NotFoundError") {
          msg = "No microphone detected on this device.";
        } else if (err?.name === "NotReadableError") {
          msg = "Microphone is in use by another app.";
        } else {
          msg = `Microphone error: ${err?.message || "Unknown error"}`;
        }

        safeSetState(() => {
          setMediaError(msg);
          setHasPermission(false);
        });
      }
    })();

    return () => cleanup();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingCall, otherEmail, me?.email]);

  // ------------------ Accept incoming call ------------------
  const acceptCall = async () => {
    try {
      if (!remoteOffer) {
        setMediaError("Incoming offer is missing.");
        return;
      }

      setMediaError(null);

      await getMicrophone();

      if (callId) {
        try {
          await callsAPI.acceptCall(callId);
        } catch (err) {
          const serverMsg = err?.response
            ? `Server error: ${err.response.status} ${err.response.data?.error || err.response.data || err.message}`
            : err.message;
          safeSetState(() => setMediaError(serverMsg));
        }
      }

      const pc = ensurePeerConnection();

      await pc.setRemoteDescription(new RTCSessionDescription(remoteOffer));

      await new Promise((r) => setTimeout(r, 50));

      while (candidateQueue.current.length > 0) {
        const c = candidateQueue.current.shift();
        try {
          await pc.addIceCandidate(c);
        } catch (e) {
          console.error("Error adding queued candidate:", e);
        }
      }

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      socket.emit("callAnswer", {
        toEmail: otherEmail,
        fromEmail: me?.email,
        answer,
        callId: callId,
      });

      setCallStarted(true);
      setCallState("connected");
    } catch (err) {
      console.error("Accept call error:", err);
      const msg =
        err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError"
          ? "Please allow microphone permission in browser settings."
          : err?.name === "NotFoundError"
            ? "No microphone detected on this device."
            : err?.name === "NotReadableError"
              ? "Microphone is in use by another app."
              : `Failed to accept call: ${err?.message || "Unknown error"}`;
      setMediaError(msg);
    }
  };

  const retryMicrophone = async () => {
    setMediaError(null);
    setHasPermission(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      stopStream(s);
      if (incomingCall) setHasPermission(true);
      else window.location.reload();
    } catch (e) {
      console.error("retryMicrophone error:", e);
    }
  };

  // ------------------ NEW: Mic/Speaker Actions ------------------
  const toggleMic = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !isMicMuted;
    stream.getAudioTracks().forEach((t) => (t.enabled = !next));
    setIsMicMuted(next);
  };

  const toggleSpeaker = () => {
    const next = !isSpeakerMuted;
    setIsSpeakerMuted(next);
    const audio = remoteAudioRef.current;
    if (audio) audio.muted = next;
  };

  const onVolumeChange = (val01) => {
    const v = Math.max(0, Math.min(1, val01));
    setSpeakerVolume(v);
    const audio = remoteAudioRef.current;
    if (audio) audio.volume = v;
  };

  // ------------------ UI: Error ------------------
  if (mediaError) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-sm">
        <div className="bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 rounded-2xl p-6 sm:p-10 max-w-md w-full mx-4 border border-red-500/20 shadow-2xl">
          <div className="text-center">
            {/* Error Icon */}
            <div className="relative w-16 h-16 sm:w-20 sm:h-20 mx-auto mb-6">
              <div className="absolute inset-0 bg-red-500/20 rounded-full blur-lg animate-pulse"></div>
              <div className="relative bg-gradient-to-br from-red-600 to-red-700 rounded-full flex items-center justify-center w-full h-full shadow-lg">
                <svg className="w-8 h-8 sm:w-10 sm:h-10 text-red-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.928-.833-2.698 0L4.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
                </svg>
              </div>
            </div>

            <h2 className="text-white text-xl sm:text-2xl font-bold mb-2">
              Microphone Issue
            </h2>
            <p className="text-gray-300 mb-6 text-sm sm:text-base leading-relaxed">{mediaError}</p>

            <div className="flex flex-col gap-3 mb-6">
              <button
                onClick={retryMicrophone}
                className="group relative px-6 py-3 bg-gradient-to-r from-blue-600 to-blue-500 rounded-xl text-white font-semibold overflow-hidden transition-all duration-300 hover:shadow-lg hover:shadow-blue-500/50 transform hover:scale-105 active:scale-95"
              >
                <span className="absolute inset-0 bg-white/0 group-hover:bg-white/10 transition-colors"></span>
                <span className="relative flex items-center justify-center gap-2">
                  🔄 Try Again
                </span>
              </button>

              <button
                onClick={() => endCall({ notify: true })}
                className="relative px-6 py-3 bg-gray-700/50 hover:bg-gray-700 border border-gray-600 rounded-xl text-gray-100 font-semibold transition-all duration-300 active:scale-95"
              >
                ❌ Cancel Call
              </button>
            </div>

            <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-4 text-left">
              <p className="font-semibold text-gray-200 text-sm mb-3">💡 Try these fixes:</p>
              <ul className="space-y-2 text-xs text-gray-300">
                <li className="flex items-center gap-2">
                  <span className="text-blue-400">•</span>
                  Check browser microphone permission (🔒 icon)
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-blue-400">•</span>
                  Close other apps using the microphone
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-blue-400">•</span>
                  Try Chrome, Firefox, or Edge
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-blue-400">•</span>
                  Check Windows Sound settings
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ------------------ UI: Normal ------------------
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-sm">
      <div className="relative w-11/12 sm:w-10/12 md:w-8/12 lg:max-w-2xl min-h-screen sm:min-h-[70vh] md:min-h-[80vh] bg-gradient-to-br from-gray-900 via-gray-800 to-gray-950 rounded-none sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col items-center justify-center p-4 sm:p-6 md:p-8 border-0 sm:border sm:border-gray-700/50 transition-all duration-300">
        {/* Animated background gradients */}
        <div className="absolute top-0 left-0 w-96 h-96 bg-blue-500/5 rounded-full blur-3xl animate-pulse"></div>
        <div className="absolute bottom-0 right-0 w-96 h-96 bg-purple-500/5 rounded-full blur-3xl animate-pulse delay-1000"></div>

        {/* Status Badge */}
        <div className="absolute top-4 right-4 sm:top-6 sm:right-6 flex items-center gap-2 bg-gray-800/70 backdrop-blur-md px-3 sm:px-4 py-2 rounded-full border border-gray-700/50 shadow-lg">
          <div className="flex items-center gap-2">
            <div
              className={`w-2.5 h-2.5 rounded-full transition-all duration-300 ${
                callState === "connected"
                  ? "bg-green-500 animate-pulse shadow-lg shadow-green-500/50"
                  : callState === "calling"
                    ? "bg-yellow-500 animate-pulse"
                    : "bg-blue-500 animate-pulse"
              }`}
            ></div>
            <span className="text-xs font-semibold text-gray-200">
              {callState === "connected" 
                ? "CONNECTED" 
                : callState === "calling" 
                  ? "CALLING" 
                  : "INCOMING"}
            </span>
          </div>
        </div>

        {/* Main Call Header */}
        <div className="text-center mb-6 md:mb-8 relative z-10 flex flex-col items-center">
          {/* Avatar Circle with Animation */}
          <div className="relative mb-6 sm:mb-8">
            {/* Animated rings background */}
            {callState === "calling" && (
              <>
                <div className="absolute inset-0 border-3 border-transparent border-t-blue-500 rounded-full animate-spin" style={{ animationDuration: "3s" }}></div>
                <div className="absolute inset-4 border-3 border-transparent border-t-cyan-500 rounded-full animate-spin" style={{ animationDuration: "2s", animationDirection: "reverse" }}></div>
              </>
            )}

            {callState === "connected" && (
              <div className="absolute inset-0 border-3 border-green-500/30 rounded-full animate-pulse"></div>
            )}

            {callState === "incoming" && (
              <>
                <div className="absolute inset-0 border-3 border-blue-500/30 rounded-full animate-pulse"></div>
                <div className="absolute inset-8 border-2 border-blue-400/20 rounded-full animate-pulse delay-500"></div>
              </>
            )}

            {/* Avatar */}
            <div
              className={`w-32 h-32 sm:w-36 sm:h-36 md:w-44 md:h-44 rounded-full flex items-center justify-center mx-auto font-bold transition-all duration-500 shadow-2xl ${
                callState === "connected"
                  ? "bg-gradient-to-br from-green-600 to-emerald-600 shadow-green-500/40"
                  : callState === "calling"
                    ? "bg-gradient-to-br from-yellow-600 to-orange-600 shadow-yellow-500/40"
                    : "bg-gradient-to-br from-blue-600 to-cyan-600 shadow-blue-500/40"
              }`}
            >
              <span
                className={`transition-all duration-300 font-bold ${
                  callState === "connected" ? "text-5xl sm:text-6xl md:text-7xl" : "text-4xl sm:text-5xl md:text-6xl"
                }`}
              >
                {otherEmail ? otherEmail.charAt(0).toUpperCase() : "U"}
              </span>
            </div>
          </div>

          {/* Call Duration Timer */}
          {callState === "connected" && (
            <div className="mb-4 inline-block">
              <div className="flex items-center gap-3 bg-gradient-to-r from-green-500/20 to-emerald-500/20 px-4 sm:px-6 py-2.5 rounded-full border border-green-500/40 backdrop-blur-md shadow-lg">
                <div className="relative">
                  <div className="w-2 h-2 bg-green-400 rounded-full"></div>
                  <div className="absolute inset-0 bg-green-400 rounded-full animate-ping opacity-75"></div>
                </div>
                <span className="text-green-300 font-mono font-semibold text-sm sm:text-base">
                  {Math.floor(callDuration / 60)}:{String(callDuration % 60).padStart(2, "0")}
                </span>
              </div>
            </div>
          )}

          {/* User Email/Name */}
          <h2 className="text-white text-2xl sm:text-3xl md:text-4xl font-bold mb-3 transition-transform duration-300 drop-shadow-lg">
            {otherEmail || "Unknown User"}
          </h2>

          {/* Call Status Text */}
          <div className="flex items-center justify-center gap-2">
            {callState === "connected" ? (
              <>
                <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                <p className="text-green-400 font-semibold text-sm">Live Call • Connected</p>
              </>
            ) : callState === "calling" ? (
              <>
                <div className="w-2 h-2 bg-yellow-500 rounded-full animate-pulse"></div>
                <p className="text-yellow-400 font-semibold text-sm">Connecting...</p>
              </>
            ) : (
              <>
                <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse"></div>
                <p className="text-blue-400 font-semibold text-sm">Incoming Call</p>
              </>
            )}
          </div>
        </div>

        {/* Mic & Speaker Controls */}
        {(callState === "connected" || callState === "calling") && (
          <div className="w-full max-w-sm px-4 relative z-10 mb-6">
            <div className="grid grid-cols-2 gap-3 mb-4">
              <button
                onClick={toggleMic}
                className={`group relative px-4 py-3 rounded-xl font-semibold transition-all duration-300 border overflow-hidden transform hover:scale-105 active:scale-95 ${
                  isMicMuted
                    ? "bg-red-900/40 border-red-500/50 text-red-100 hover:bg-red-900/50 shadow-lg shadow-red-500/20"
                    : "bg-gray-700/60 border-gray-600/50 text-gray-100 hover:bg-gray-700/80"
                }`}
                title="Toggle Microphone"
              >
                <span className="absolute inset-0 bg-white/0 group-hover:bg-white/5 transition-colors"></span>
                <span className="relative text-lg">{isMicMuted ? "🎙️" : "🎤"}</span>
                <span className="relative block text-xs mt-0.5">{isMicMuted ? "Muted" : "On"}</span>
              </button>

              <button
                onClick={toggleSpeaker}
                className={`group relative px-4 py-3 rounded-xl font-semibold transition-all duration-300 border overflow-hidden transform hover:scale-105 active:scale-95 ${
                  isSpeakerMuted
                    ? "bg-yellow-900/40 border-yellow-500/50 text-yellow-100 hover:bg-yellow-900/50 shadow-lg shadow-yellow-500/20"
                    : "bg-gray-700/60 border-gray-600/50 text-gray-100 hover:bg-gray-700/80"
                }`}
                title="Toggle Speaker"
              >
                <span className="absolute inset-0 bg-white/0 group-hover:bg-white/5 transition-colors"></span>
                <span className="relative text-lg">{isSpeakerMuted ? "🔇" : "🔊"}</span>
                <span className="relative block text-xs mt-0.5">{isSpeakerMuted ? "Off" : "On"}</span>
              </button>
            </div>

            {/* Volume Control */}
            <div className="bg-gray-800/50 border border-gray-700/50 rounded-2xl p-4 backdrop-blur-sm">
              <div className="flex items-center justify-between text-xs text-gray-300 mb-3">
                <label className="font-semibold">🔉 Volume</label>
                <span className="font-mono bg-gray-900/50 px-2 py-1 rounded text-blue-400">{Math.round(speakerVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={Math.round(speakerVolume * 100)}
                onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
                className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
              />
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap gap-4 sm:gap-6 mt-8 md:mt-10 justify-center relative z-10 w-full px-4">
          {callState === "incoming" && (
            <>
              <button
                onClick={acceptCall}
                className="group relative px-8 sm:px-10 py-4 sm:py-5 bg-gradient-to-r from-green-600 to-emerald-600 rounded-2xl text-white font-semibold shadow-xl hover:shadow-green-500/50 overflow-hidden transition-all duration-300 transform hover:scale-110 active:scale-95 flex items-center gap-3"
              >
                <span className="absolute inset-0 bg-white/20 opacity-0 group-hover:opacity-100 transition-opacity"></span>
                <span className="absolute inset-0 bg-gradient-to-r from-transparent to-white/10 group-hover:from-white/5 group-hover:to-transparent transition-all"></span>
                <span className="relative text-lg">✅</span>
                <span className="relative hidden sm:inline">Accept Call</span>
              </button>

              <button
                onClick={() => endCall({ notify: true })}
                className="group relative px-8 sm:px-10 py-4 sm:py-5 bg-gradient-to-r from-red-600 to-pink-600 rounded-2xl text-white font-semibold shadow-xl hover:shadow-red-500/50 overflow-hidden transition-all duration-300 transform hover:scale-110 active:scale-95 flex items-center gap-3"
              >
                <span className="absolute inset-0 bg-white/20 opacity-0 group-hover:opacity-100 transition-opacity"></span>
                <span className="absolute inset-0 bg-gradient-to-r from-transparent to-white/10 group-hover:from-white/5 group-hover:to-transparent transition-all"></span>
                <span className="relative text-lg">❌</span>
                <span className="relative hidden sm:inline">Decline</span>
              </button>
            </>
          )}

          {(callState === "calling" || callState === "connected") && (
            <button
              onClick={() => endCall({ notify: true })}
              className="group relative px-10 sm:px-14 py-4 sm:py-5 bg-gradient-to-r from-red-600 to-rose-700 rounded-2xl text-white font-semibold text-lg shadow-2xl hover:shadow-red-600/50 overflow-hidden transition-all duration-300 transform hover:scale-110 active:scale-95 flex items-center gap-3"
            >
              <span className="absolute inset-0 bg-white/20 opacity-0 group-hover:opacity-100 transition-opacity"></span>
              <span className="absolute inset-0 bg-gradient-to-r from-transparent to-white/10 group-hover:from-white/5 group-hover:to-transparent transition-all"></span>
              <span className="relative">📞</span>
              <span className="relative">End Call</span>
            </button>
          )}
        </div>

        {/* hidden audio elements */}
        <audio
          ref={remoteAudioRef}
          autoPlay
          playsInline
          crossOrigin="anonymous"
          controls={false}
          preload="auto"
        />
        <audio ref={localAudioRef} autoPlay muted playsInline controls={false} />
      </div>
    </div>
  );
}
