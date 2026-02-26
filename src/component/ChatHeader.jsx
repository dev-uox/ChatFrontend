import { BsDot, BsThreeDotsVertical } from "react-icons/bs";
import { FiPhone, FiVideo, FiChevronLeft } from "react-icons/fi";
import { MdInfoOutline } from "react-icons/md";
import { useState, useEffect, useMemo } from "react";
import Avatar from "./Avatar";
import CallModal from "./CallModal";
import socket from "../socket";

const ChatHeader = ({ active, me, typingUsers, otherOf, isMobile, onBack }) => {
  const [showCallModal, setShowCallModal] = useState(false);
  const [showVideoCallModal, setShowVideoCallModal] = useState(false);
  const [callType, setCallType] = useState("audio");
  const [showMenu, setShowMenu] = useState(false);
  const [showActions, setShowActions] = useState(false);

  const other = useMemo(() => otherOf(active), [active, otherOf]);

  // ✅ local status states
  const [isOnline, setIsOnline] = useState(!!other?.online);
  const [lastSeen, setLastSeen] = useState(other?.lastSeen || null);

  const isTyping =
    other?.email &&
    typingUsers?.[other.email] &&
    typingUsers[other.email] > Date.now();

  // Listen for user status updates only
  useEffect(() => {
    if (!other?.email) return;

    const handleUserStatus = ({ email, online, lastSeen: userLastSeen }) => {
      if (email === other.email) {
        setIsOnline(!!online);
        setLastSeen(userLastSeen || null);
      }
    };

    socket.on("userStatus", handleUserStatus);

    return () => {
      socket.off("userStatus", handleUserStatus);
    };
  }, [other?.email]);

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (showMenu && !event.target.closest(".chat-header-menu")) {
        setShowMenu(false);
      }
      if (showActions && !event.target.closest(".chat-header-actions")) {
        setShowActions(false);
      }
    };

    document.addEventListener("click", handleClickOutside);
    return () => document.removeEventListener("click", handleClickOutside);
  }, [showMenu, showActions]);

  const handleStartCall = (type = "audio") => {
    setCallType(type);
    if (type === "video") setShowVideoCallModal(true);
    else setShowCallModal(true);

    // Close action menu on mobile
    if (isMobile) {
      setShowActions(false);
    }
  };

  const handleCloseCallModal = () => {
    setShowCallModal(false);
    setShowVideoCallModal(false);
  };

  const formatLastSeen = (timestamp) => {
    if (!timestamp) return "Never";

    const lastSeenDate = new Date(timestamp);
    const now = new Date();
    const diffInMinutes = Math.floor((now - lastSeenDate) / (1000 * 60));
    const diffInHours = Math.floor(diffInMinutes / 60);
    const diffInDays = Math.floor(diffInHours / 24);

    if (diffInMinutes < 1) return "Just now";
    if (diffInMinutes < 60) return `${diffInMinutes} min ago`;
    if (diffInHours < 24) return `${diffInHours} hour${diffInHours > 1 ? "s" : ""} ago`;
    if (diffInDays < 7) return `${diffInDays} day${diffInDays > 1 ? "s" : ""} ago`;

    return lastSeenDate.toLocaleDateString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const handleMenuAction = (action) => {
    setShowMenu(false);
    console.log("menu action:", action);
  };

  const truncateText = (text, maxLength = 20) => {
    if (!text) return "";
    if (text.length <= maxLength) return text;
    return text.substring(0, maxLength) + "...";
  };

  return (
    <>
      <header className="flex items-center justify-between w-full">
        {/* Left Section - Back button + User info */}
        <div className="flex items-center gap-3 flex-1 min-w-0">
          {isMobile && onBack && (
            <button
              onClick={onBack}
              className="p-2 rounded-xl hover:bg-slate-100/50 transition-colors flex-shrink-0"
              aria-label="Back to chats"
            >
              <FiChevronLeft className="text-slate-600" size={24} />
            </button>
          )}

          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className="relative group">
              <Avatar
                name={other?.name || active?.name || "Chat"}
                src={other?.avatarUrl}
                size={isMobile ? "sm" : "md"}
                className="ring-2 ring-indigo-50 group-hover:ring-indigo-100 transition-all"
              />
              {isOnline && (
                <div className="absolute bottom-0 right-0 w-3 h-3 bg-green-500 border-2 border-white rounded-full shadow-sm"></div>
              )}
            </div>

            <div className="flex-1 min-w-0">
              <h1 className="font-bold text-slate-900 truncate text-base md:text-xl tracking-tight">
                {other?.name || active?.name || "Chat"}
              </h1>

              <div className="text-[10px] md:text-xs flex items-center gap-1.5">
                {isTyping ? (
                  <span className="text-indigo-600 animate-pulse font-bold tracking-wide uppercase text-[9px]">
                    Typing...
                  </span>
                ) : isOnline ? (
                  <span className="text-green-600 font-bold flex items-center gap-1">
                    <span className="w-1.5 h-1.5 bg-green-500 rounded-full"></span>
                    Online
                  </span>
                ) : (
                  <span className="text-slate-400 font-medium">
                    {formatLastSeen(lastSeen)}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right Section - Actions */}
        <div className="flex items-center gap-1.5 md:gap-3">
          {other?.email && (
            <div className="flex items-center gap-1 md:gap-2">
              <button
                onClick={() => handleStartCall("audio")}
                className="icon-btn hover:bg-green-50 hover:text-green-600"
                title="Audio Call"
              >
                <FiPhone size={18} />
              </button>

              <button
                onClick={() => handleStartCall("video")}
                className="icon-btn hover:bg-indigo-50 hover:text-indigo-600"
                title="Video Call"
              >
                <FiVideo size={18} />
              </button>
            </div>
          )}

          <div className="h-6 w-px bg-slate-100 mx-1 hidden md:block"></div>

          <div className="relative chat-header-menu">
            <button
              onClick={() => setShowMenu(!showMenu)}
              className="icon-btn"
              title="More options"
            >
              <BsThreeDotsVertical size={20} />
            </button>

            {showMenu && (
              <div className="absolute right-0 top-full mt-2 w-48 bg-white/95 backdrop-blur-md rounded-2xl shadow-xl border border-slate-100 py-2 z-50 animate-scaleIn">
                <button
                  onClick={() => handleMenuAction("viewProfile")}
                  className="flex items-center gap-3 w-full px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-indigo-50 hover:text-indigo-600 transition-colors"
                >
                  <MdInfoOutline size={18} />
                  <span>View Details</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Call Modals */}
      {showCallModal && other?.email && (
        <CallModal
          me={me}
          otherEmail={other.email}
          otherUserId={other?._id}
          chatId={active?._id}
          incomingCall={false}
          offer={null}
          callType={callType}
          onClose={handleCloseCallModal}
          isMobile={isMobile}
        />
      )}

      {showVideoCallModal && other?.email && (
        <CallModal
          me={me}
          otherEmail={other.email}
          otherUserId={other?._id}
          chatId={active?._id}
          incomingCall={false}
          offer={null}
          callType="video"
          onClose={handleCloseCallModal}
          isMobile={isMobile}
        />
      )}
    </>
  );
};

export default ChatHeader;