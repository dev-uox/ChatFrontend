import React, { useState, useEffect, useRef, useMemo, useCallback, memo } from "react";
import { FiDownload, FiPlay, FiPause, FiCornerUpLeft, FiSmile, FiMoreHorizontal, FiShare, FiCheck, FiCheckCircle } from "react-icons/fi";
import EmojiPicker from "emoji-picker-react";
import Avatar from "./Avatar";
import { messagesAPI } from "../api-utils";

const BACKEND_URL = "https://chatbackend-ruwj.onrender.com";

// Memoized time formatter
const TimeFormatter = memo(({ time, isMine }) => (
  <span className={`text-[10px] font-medium ${isMine ? 'text-white/70' : 'text-slate-400'}`}>
    {new Date(time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
  </span>
));
TimeFormatter.displayName = 'TimeFormatter';

// Memoized message item component
const MessageItem = memo(({ msg, me, isMine, showAvatar, setReplyingTo, onForward, activeReactionMessage, setActiveReactionMessage, handleReaction, setSelectedMessage, selectedMessage, toggleImageExpansion, expandedImages, renderMessageText, messageRefs, reactionPickerRef }) => {
  return (
    <div
      key={msg._id || `${msg.sender?.email}-${msg.createdAt}`}
      ref={el => messageRefs.current[msg._id] = el}
      className={`flex animate-fadeIn ${isMine ? 'justify-end' : 'justify-start'}`}
    >
      {/* Avatar column */}
      <div className="flex-shrink-0 w-10 mr-3">
        {!isMine && showAvatar ? (
          <Avatar
            name={msg.sender?.name}
            src={msg.sender?.avatarUrl}
            size="md"
            className="ring-2 ring-white shadow-md hover:shadow-lg transition-all"
          />
        ) : !isMine && !showAvatar ? (
          <div className="w-10 h-10" />
        ) : null}
      </div>

      {/* Message content */}
      <div className={`flex flex-col ${isMine ? 'items-end' : 'items-start'} max-w-[70%] md:max-w-[60%]`}>
        {/* Sender name */}
        {!isMine && showAvatar && msg.sender?.name && (
          <span className="text-xs font-medium text-slate-500 ml-2 mb-1">
            {msg.sender.name}
          </span>
        )}

        {/* Message bubble */}
        <div
          className={`relative group message-bubble ${isMine
            ? 'bg-gradient-to-br from-indigo-500 to-indigo-600 text-white shadow-indigo-100'
            : 'bg-white border border-slate-200 text-slate-800 shadow-sm hover:shadow-md'
            } rounded-2xl px-4 py-2.5 transition-all duration-200`}
        >
          {/* Forwarded label */}
          {msg.isForwarded && (
            <div className="flex items-center gap-1.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wide opacity-70">
              <FiShare size={10} className={isMine ? 'text-white/80' : 'text-slate-500'} />
              <span>Forwarded</span>
            </div>
          )}

          {/* Quoted message */}
          {msg.replyTo && (
            <div
              className={`mb-2 p-2 rounded-xl text-xs cursor-pointer transition-colors ${isMine
                ? 'bg-white/10 hover:bg-white/20'
                : 'bg-slate-50 hover:bg-slate-100 border-l-4 border-indigo-400'
                }`}
              onClick={() => setReplyingTo(msg.replyTo)}
            >
              <div className="font-semibold mb-0.5 flex items-center gap-1.5">
                <FiCornerUpLeft size={10} />
                {msg.replyTo.sender?.name || "User"}
              </div>
              <div className="text-xs opacity-75 line-clamp-2">
                {msg.replyTo.text || "📎 Media"}
              </div>
            </div>
          )}

          {/* Message text */}
          {msg.text && (
            <div className={`text-sm leading-relaxed ${isMine ? 'text-white' : 'text-slate-800'}`}>
              {renderMessageText(msg.text, isMine)}
            </div>
          )}

          {/* Media files */}
          {msg.media?.length > 0 && (
            <div className="mt-2 -mx-1 space-y-2">
              {msg.media.map((file) => (
                <div key={file._id} className="rounded-lg overflow-hidden">
                  {file.mimetype.startsWith('image/') ? (
                    <div className="relative group/image">
                      <img
                        src={`${BACKEND_URL}${file.path}`}
                        alt={file.filename}
                        className={`max-w-full h-auto rounded-lg transition-all duration-300 ${expandedImages[file._id]
                          ? 'fixed inset-0 z-50 m-auto max-h-[90vh] max-w-[90vw] object-contain bg-black/90 p-4'
                          : 'max-h-64 cursor-pointer hover:opacity-95'
                          }`}
                        onClick={() => toggleImageExpansion(file._id)}
                      />
                      {!expandedImages[file._id] && (
                        <button
                          onClick={() => toggleImageExpansion(file._id)}
                          className="absolute bottom-2 right-2 p-1.5 bg-black/50 backdrop-blur-sm rounded-lg text-white opacity-0 group-hover/image:opacity-100 transition-opacity"
                        >
                          <FiDownload size={14} />
                        </button>
                      )}
                    </div>
                  ) : file.mimetype.startsWith('video/') ? (
                    <video
                      controls
                      className="max-w-full h-auto rounded-lg"
                      poster={`${BACKEND_URL}${file.path}?poster=1`}
                    >
                      <source src={`${BACKEND_URL}${file.path}`} type={file.mimetype} />
                    </video>
                  ) : (
                    <a
                      href={`${BACKEND_URL}${file.path}`}
                      download
                      className={`flex items-center gap-3 p-3 rounded-lg transition-colors ${isMine
                        ? 'bg-white/10 hover:bg-white/20'
                        : 'bg-slate-50 hover:bg-slate-100 border border-slate-200'
                        }`}
                    >
                      <div className={`p-2 rounded-lg ${isMine ? 'bg-white/20' : 'bg-white border border-slate-200'
                        }`}>
                        <FiDownload size={16} className={isMine ? 'text-white' : 'text-slate-600'} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium truncate">{file.filename}</p>
                        <p className="text-[10px] opacity-70">
                          {(file.size / 1024).toFixed(1)} KB
                        </p>
                      </div>
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Reactions */}
          {msg.reactions?.length > 0 && (
            <div className={`flex flex-wrap gap-1 mt-2 ${isMine ? 'justify-end' : 'justify-start'
              }`}>
              {Object.entries(
                msg.reactions.reduce((acc, r) => ({
                  ...acc,
                  [r.emoji]: (acc[r.emoji] || 0) + 1
                }), {})
              ).map(([emoji, count]) => (
                <div
                  key={emoji}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs shadow-sm ${isMine
                    ? 'bg-white/20 text-white'
                    : 'bg-white border border-slate-200 text-slate-700'
                    }`}
                >
                  <span>{emoji}</span>
                  {count > 1 && <span className="font-medium">{count}</span>}
                </div>
              ))}
            </div>
          )}

          {/* Message footer (time & status) */}
          <div className={`flex items-center gap-2 mt-1 ${isMine ? 'justify-end' : 'justify-start'
            }`}>
            <TimeFormatter time={msg.createdAt} isMine={isMine} />
            {isMine && (
              <span className="text-[10px]">
                {msg.read ? (
                  <div className="flex items-center gap-0.5 text-white/70">
                    <FiCheckCircle size={12} />
                    <span className="sr-only">Read</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-0.5 text-white/50">
                    <FiCheck size={12} />
                    <FiCheck size={12} className="-ml-1" />
                  </div>
                )}
              </span>
            )}
          </div>

          {/* Quick actions */}
          <div className={`absolute top-0 ${isMine ? '-left-12' : '-right-12'
            } opacity-0 group-hover:opacity-100 transition-all duration-200 flex flex-col gap-2`}>
            <button
              onClick={() => setReplyingTo(msg)}
              className={`p-2 rounded-full shadow-lg transition-all hover:scale-110 ${isMine
                ? 'bg-white text-indigo-600 hover:bg-indigo-50'
                : 'bg-indigo-600 text-white hover:bg-indigo-700'
                }`}
              title="Reply"
            >
              <FiCornerUpLeft size={14} />
            </button>
            <button
              onClick={() => setActiveReactionMessage(
                activeReactionMessage === msg._id ? null : msg._id
              )}
              className={`p-2 rounded-full shadow-lg transition-all hover:scale-110 ${isMine
                ? 'bg-white text-indigo-600 hover:bg-indigo-50'
                : 'bg-indigo-600 text-white hover:bg-indigo-700'
                }`}
              title="React"
            >
              <FiSmile size={14} />
            </button>
            <button
              onClick={() => onForward(msg)}
              className={`p-2 rounded-full shadow-lg transition-all hover:scale-110 ${isMine
                ? 'bg-white text-indigo-600 hover:bg-indigo-50'
                : 'bg-indigo-600 text-white hover:bg-indigo-700'
                }`}
              title="Forward"
            >
              <FiShare size={14} />
            </button>
          </div>
        </div>

        {/* Emoji picker */}
        {activeReactionMessage === msg._id && (
          <div
            ref={reactionPickerRef}
            className={`absolute z-50 ${isMine ? 'right-full mr-2' : 'left-full ml-2'
              } -top-20 animate-slideIn`}
          >
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
              <EmojiPicker
                onEmojiClick={(emoji) => handleReaction(msg._id, emoji)}
                width={280}
                height={360}
                previewConfig={{ showPreview: false }}
                skinTonesDisabled
                searchDisabled
                lazyLoadEmojis
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}, (prevProps, nextProps) => {
  return (
    prevProps.msg._id === nextProps.msg._id &&
    prevProps.msg.createdAt === nextProps.msg.createdAt &&
    prevProps.msg.text === nextProps.msg.text &&
    prevProps.msg.media === nextProps.msg.media &&
    prevProps.msg.reactions?.length === nextProps.msg.reactions?.length &&
    prevProps.isMine === nextProps.isMine &&
    prevProps.showAvatar === nextProps.showAvatar &&
    prevProps.activeReactionMessage === nextProps.activeReactionMessage
  );
});
MessageItem.displayName = 'MessageItem';

const Messages = ({ msgs, me, typingUsers = {}, otherEmail = null, setReplyingTo, onForward, isMobile }) => {
  const [playingAudio, setPlayingAudio] = useState(null);
  const [audioProgress, setAudioProgress] = useState({});
  const [expandedImages, setExpandedImages] = useState({});
  const [activeReactionMessage, setActiveReactionMessage] = useState(null);
  const [selectedMessage, setSelectedMessage] = useState(null);
  const containerRef = useRef(null);
  const reactionPickerRef = useRef(null);
  const messageRefs = useRef({});
  const audioRefs = useRef({});

  // Memoized message groups - recalculates only when msgs changes
  const messageGroups = useMemo(() => {
    const groups = {};
    msgs.forEach((msg) => {
      const date = new Date(msg.createdAt).toDateString();
      if (!groups[date]) {
        groups[date] = [];
      }
      groups[date].push(msg);
    });
    return groups;
  }, [msgs]);

  // Memoized typing status check
  const isAnyoneTyping = useMemo(() => {
    if (!otherEmail || !typingUsers[otherEmail]) return false;
    return typingUsers[otherEmail] > Date.now();
  }, [typingUsers, otherEmail]);

  // Memoized date formatter
  const formatDateHeader = useCallback((dateString) => {
    const date = new Date(dateString);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (date.toDateString() === today.toDateString()) {
      return "Today";
    } else if (date.toDateString() === yesterday.toDateString()) {
      return "Yesterday";
    } else {
      return date.toLocaleDateString([], {
        month: 'long',
        day: 'numeric',
        year: 'numeric'
      });
    }
  }, []);

  // Memoized text renderer
  const renderMessageText = useCallback((text, isMine) => {
    if (!text) return null;

    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const mentionRegex = /(@[a-zA-Z0-9._%-]+)/g;

    let parts = text.split(/(https?:\/\/[^\s]+|@[a-zA-Z0-9._%-]+)/g);

    return parts.map((part, index) => {
      if (!part) return null;

      if (part.match(/^https?:\/\//)) {
        return (
          <a
            key={index}
            href={part}
            target="_blank"
            rel="noopener noreferrer"
            className={`font-medium underline underline-offset-2 transition-all ${isMine
              ? 'text-white decoration-white/30 hover:decoration-white'
              : 'text-indigo-600 decoration-indigo-200 hover:decoration-indigo-600'
              }`}
          >
            {part}
          </a>
        );
      } else if (part.match(/^@[a-zA-Z0-9._%-]+/)) {
        return (
          <span
            key={index}
            className={`inline-block px-1.5 py-0.5 rounded-md font-bold shadow-sm transition-all ${isMine
              ? 'bg-white/20 text-white ring-1 ring-white/30'
              : 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-100'
              }`}
          >
            {part}
          </span>
        );
      }
      return part;
    });
  }, []);

  // Handle audio play/pause
  const handleAudioPlay = useCallback((audioId) => {
    const audio = audioRefs.current[audioId];
    if (!audio) return;

    if (playingAudio === audioId) {
      audio.pause();
      setPlayingAudio(null);
    } else {
      if (playingAudio && audioRefs.current[playingAudio]) {
        audioRefs.current[playingAudio].pause();
        audioRefs.current[playingAudio].currentTime = 0;
      }
      audio.play().catch(err => console.error("Error playing audio:", err));
      setPlayingAudio(audioId);
    }
  }, [playingAudio]);

  // Handle audio progress
  const handleAudioTimeUpdate = useCallback((audioId) => {
    const audio = audioRefs.current[audioId];
    if (audio) {
      const progress = (audio.currentTime / audio.duration) * 100;
      setAudioProgress(prev => ({ ...prev, [audioId]: progress }));
    }
  }, []);

  // Handle audio ended
  const handleAudioEnded = useCallback((audioId) => {
    setPlayingAudio(null);
    setAudioProgress(prev => ({ ...prev, [audioId]: 0 }));
  }, []);

  // Toggle image expansion - memoized
  const toggleImageExpansion = useCallback((mediaId) => {
    setExpandedImages(prev => ({
      ...prev,
      [mediaId]: !prev[mediaId]
    }));
  }, []);

  // Handle reaction - memoized
  const handleReaction = useCallback(async (msgId, emojiData) => {
    try {
      await messagesAPI.reactToMessage(msgId, emojiData.emoji);
      setActiveReactionMessage(null);
    } catch (error) {
      console.error("Failed to react:", error);
    }
  }, []);

  // Close reaction picker on click outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (reactionPickerRef.current && !reactionPickerRef.current.contains(event.target)) {
        setActiveReactionMessage(null);
      }
      if (!event.target.closest('.message-actions')) {
        setSelectedMessage(null);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Scroll to bottom when new messages arrive
  useEffect(() => {
    if (containerRef.current) {
      const shouldScroll = containerRef.current.scrollHeight - containerRef.current.scrollTop < 150;
      if (shouldScroll) {
        containerRef.current.scrollTo({
          top: containerRef.current.scrollHeight,
          behavior: 'smooth'
        });
      }
    }
  }, [msgs.length]);

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      Object.values(audioRefs.current).forEach(audio => {
        if (audio) {
          audio.pause();
          audio.src = '';
        }
      });
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="flex-1 overflow-y-auto bg-gradient-to-b from-slate-50 to-white"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8">
        {Object.entries(messageGroups).map(([date, messages]) => (
          <div key={date} className="space-y-6">
            {/* Date separator */}
            <div className="relative flex items-center justify-center">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200"></div>
              </div>
              <div className="relative px-4">
                <span className="bg-white px-4 py-1.5 text-xs font-semibold text-slate-500 shadow-sm border border-slate-200 rounded-full">
                  {formatDateHeader(date)}
                </span>
              </div>
            </div>

            {/* Messages */}
            <div className="space-y-4">
              {messages.map((msg, index) => {
                const isMine = msg.sender?._id === me._id || msg.sender === me._id;
                const prevMsg = messages[index - 1];
                const showAvatar = !prevMsg ||
                  prevMsg.sender?.email !== msg.sender?.email ||
                  (new Date(msg.createdAt) - new Date(prevMsg.createdAt)) > 300000; // 5 minutes

                return (
                  <MessageItem
                    key={msg._id}
                    msg={msg}
                    me={me}
                    isMine={isMine}
                    showAvatar={showAvatar}
                    setReplyingTo={setReplyingTo}
                    onForward={onForward}
                    activeReactionMessage={activeReactionMessage}
                    setActiveReactionMessage={setActiveReactionMessage}
                    handleReaction={handleReaction}
                    setSelectedMessage={setSelectedMessage}
                    selectedMessage={selectedMessage}
                    toggleImageExpansion={toggleImageExpansion}
                    expandedImages={expandedImages}
                    renderMessageText={renderMessageText}
                    messageRefs={messageRefs}
                    reactionPickerRef={reactionPickerRef}
                  />
                );
              })}
            </div>
          </div>
        ))}

        {/* Empty state */}
        {msgs.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 px-4 animate-fadeIn">
            <div className="w-24 h-24 bg-gradient-to-br from-indigo-50 to-purple-50 rounded-full flex items-center justify-center mb-6">
              <span className="text-4xl">💬</span>
            </div>
            <h3 className="text-lg font-semibold text-slate-800 mb-2">
              No messages yet
            </h3>
            <p className="text-sm text-slate-500 text-center max-w-sm">
              Start the conversation by sending your first message
            </p>
          </div>
        )}

        {/* Typing indicator */}
        {isAnyoneTyping && (
          <div className="flex items-center gap-3 animate-fadeIn">
            <div className="flex-shrink-0 w-10">
              <Avatar
                name={otherEmail || "User"}
                size="md"
                className="ring-2 ring-white shadow-md"
              />
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 shadow-sm">
              <div className="flex gap-1.5">
                <div className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce"
                  style={{ animationDelay: '0ms' }} />
                <div className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce"
                  style={{ animationDelay: '150ms' }} />
                <div className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce"
                  style={{ animationDelay: '300ms' }} />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default memo(Messages, (prevProps, nextProps) => {
  return (
    prevProps.msgs.length === nextProps.msgs.length &&
    prevProps.msgs[prevProps.msgs.length - 1]?.createdAt === nextProps.msgs[nextProps.msgs.length - 1]?.createdAt &&
    prevProps.me._id === nextProps.me._id &&
    prevProps.otherEmail === nextProps.otherEmail &&
    prevProps.isMobile === nextProps.isMobile &&
    prevProps.onForward === nextProps.onForward &&
    prevProps.setReplyingTo === nextProps.setReplyingTo &&
    !!Object.keys(prevProps.typingUsers || {}).length === !!Object.keys(nextProps.typingUsers || {}).length
  );
});