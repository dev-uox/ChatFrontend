import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { FiPaperclip, FiSend, FiMic, FiSmile, FiImage, FiX } from "react-icons/fi";
import { ImAttachment } from "react-icons/im";
import { IoClose } from "react-icons/io5";
import EmojiPicker from "emoji-picker-react";
import socket from "../socket";
import Avatar from "./Avatar";
import API from "../api";
import { mediaAPI } from "../api-utils";

const BACKEND_URL = "https://chatbackend-ruwj.onrender.com";

const MessageInput = ({
  text,
  setText,
  onPickFiles,
  sendText,
  uploading,
  active,
  me,
  disabled = false,
  replyingTo,
  setReplyingTo,
  members = [],
  chatType = "direct",
}) => {
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showAttachmentMenu, setShowAttachmentMenu] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [mediaPreview, setMediaPreview] = useState([]);
  const [inputFocused, setInputFocused] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [mentionSearch, setMentionSearch] = useState("");
  const [showMentions, setShowMentions] = useState(false);
  const [mentionStartIndex, setMentionStartIndex] = useState(-1);

  const inputRef = useRef(null);
  const fileInputRef = useRef(null);
  const imageInputRef = useRef(null);
  const containerRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const timerRef = useRef(null);

  // Filter members for mentions
  const mentionSuggestions = useMemo(() => {
    if (!mentionSearch) return members.filter(m => m.email !== me.email);
    const query = mentionSearch.toLowerCase();
    return members.filter(
      (m) =>
        m.email !== me.email &&
        (m.name?.toLowerCase().includes(query) || m.email?.toLowerCase().includes(query))
    );
  }, [members, mentionSearch, me.email]);

  // Check screen size
  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  // Close menus on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setShowEmojiPicker(false);
        setShowAttachmentMenu(false);
        setShowMentions(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleTextareaInput = (e) => {
    const target = e.target;
    target.style.height = "auto";
    target.style.height = `${Math.min(target.scrollHeight, isMobile ? 80 : 120)}px`;
  };

  const handleTextChange = (e) => {
    const newText = e.target.value;
    const cursorPosition = e.target.selectionStart;
    setText(newText);

    // Typing socket event
    if (active?._id) {
      if (newText.trim()) {
        socket.emit("typing", { chatId: active._id, email: me.email });
      } else {
        socket.emit("stopTyping", { chatId: active._id, email: me.email });
      }
    }

    // Mention detection logic
    const lastAtPos = newText.lastIndexOf("@", cursorPosition - 1);
    if (lastAtPos !== -1) {
      const textAfterAt = newText.substring(lastAtPos + 1, cursorPosition);
      // Check if there's a space before @ or if it's the start
      const charBeforeAt = lastAtPos > 0 ? newText[lastAtPos - 1] : " ";

      if (charBeforeAt === " " || charBeforeAt === "\n") {
        if (!textAfterAt.includes(" ")) {
          setMentionSearch(textAfterAt);
          setMentionStartIndex(lastAtPos);
          setShowMentions(true);
        } else {
          setShowMentions(false);
        }
      } else {
        setShowMentions(false);
      }
    } else {
      setShowMentions(false);
    }
  };

  const insertMention = (user) => {
    const before = text.substring(0, mentionStartIndex);
    const after = text.substring(inputRef.current.selectionStart);
    const inserted = `@${user.name || user.email} `;
    setText(before + inserted + after);
    setShowMentions(false);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e) => {
    if (showMentions && mentionSuggestions.length > 0) {
      if (e.key === "Tab" || e.key === "Enter") {
        e.preventDefault();
        insertMention(mentionSuggestions[0]);
        return;
      }
      if (e.key === "Escape") {
        setShowMentions(false);
        return;
      }
    }

    if (e.key === "Enter" && !e.shiftKey && !isMobile) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const handleEmojiClick = (emojiData) => {
    setText((prev) => prev + emojiData.emoji);
    // setShowEmojiPicker(false); // Keep it open for multiple emojis?
  };

  const handleAttachmentType = (type) => {
    setShowAttachmentMenu(false);
    if (type === 'image') {
      imageInputRef.current?.click();
    } else {
      fileInputRef.current?.click();
    }
  };

  const handleFileSelect = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    const newPreviews = files.map(file => ({
      file,
      preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : null,
      name: file.name
    }));

    setMediaPreview(prev => [...prev, ...newPreviews]);
    onPickFiles(e); // Propagate to parent if needed
  };

  const removeMediaPreview = (index) => {
    setMediaPreview(prev => {
      const updated = [...prev];
      if (updated[index].preview) URL.revokeObjectURL(updated[index].preview);
      updated.splice(index, 1);
      return updated;
    });
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const audioFile = new File([audioBlob], `voice_message_${Date.now()}.webm`, { type: 'audio/webm' });

        // Wrap in a mock event for onPickFiles
        const mockEvent = {
          target: {
            files: [audioFile]
          }
        };
        onPickFiles(mockEvent);

        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingTime(0);
      timerRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);
    } catch (err) {
      console.error("Error accessing microphone:", err);
      alert("Could not access microphone");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      clearInterval(timerRef.current);
    }
  };

  const formatRecordingTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!text.trim() && mediaPreview.length === 0) return;

    sendText(e);
    setMediaPreview([]);
    if (inputRef.current) {
      inputRef.current.style.height = "auto";
    }
  };

  const getEmojiPickerPosition = () => {
    if (isMobile) return { bottom: '100%', left: 0, width: '100%' };
    return { bottom: '100%', left: '10px' };
  };

  return (
    <div className="relative w-full" ref={containerRef}>
      {/* Mentions Suggestion List */}
      {showMentions && mentionSuggestions.length > 0 && (
        <div className="absolute bottom-full left-0 mb-2 w-64 glass-panel border border-white/50 rounded-2xl shadow-2xl animate-scaleIn overflow-hidden z-[100]">
          <div className="px-4 py-3 border-b border-white/20 bg-white/10 backdrop-blur-md">
            <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Mention Someone</span>
          </div>
          <div className="max-h-60 overflow-y-auto custom-scrollbar">
            {mentionSuggestions.map((member) => (
              <button
                key={member._id}
                type="button"
                onClick={() => insertMention(member)}
                className="flex items-center gap-3 w-full px-4 py-3 hover:bg-indigo-50/50 transition-colors text-left group"
              >
                <Avatar name={member.name} src={member.avatarUrl} size="sm" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold text-slate-700 truncate group-hover:text-indigo-600 transition-colors">
                    {member.name || member.email}
                  </div>
                  {member.name && <div className="text-[10px] text-slate-400 truncate">{member.email}</div>}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Reply Preview */}
      {replyingTo && (
        <div className="px-4 py-3 bg-white/40 backdrop-blur-md border-b border-slate-100 flex items-center justify-between animate-slideUp">
          <div className="flex-1 border-l-4 border-indigo-500 pl-3">
            <div className="text-[10px] text-indigo-600 font-black uppercase tracking-widest mb-0.5">
              Replying to {replyingTo.sender?.name || "User"}
            </div>
            <div className="text-sm text-slate-600 truncate opacity-80 italic">
              {replyingTo.text || "📷 Attachment"}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setReplyingTo(null)}
            className="icon-btn hover:bg-slate-100/50"
          >
            <FiX size={16} />
          </button>
        </div>
      )}

      {/* Media Previews */}
      {mediaPreview.length > 0 && (
        <div className="px-4 py-3 bg-white/40 backdrop-blur-md border-b border-slate-100">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
              Attachments ({mediaPreview.length})
            </span>
            <button
              type="button"
              onClick={() => {
                mediaPreview.forEach((item) => item.preview && URL.revokeObjectURL(item.preview));
                setMediaPreview([]);
              }}
              className="text-[10px] font-black text-rose-500 uppercase tracking-widest hover:bg-rose-50 px-3 py-1.5 rounded-full transition-colors"
            >
              Clear All
            </button>
          </div>
          <div className="flex gap-3 overflow-x-auto pb-2 custom-scrollbar">
            {mediaPreview.map((item, index) => (
              <div key={index} className="relative group shrink-0">
                {item.preview ? (
                  <img
                    src={item.preview}
                    alt="Preview"
                    className="w-20 h-20 object-cover rounded-2xl ring-2 ring-white shadow-lg"
                  />
                ) : (
                  <div className="w-20 h-20 bg-slate-100 rounded-2xl flex items-center justify-center p-2 text-center">
                    <span className="text-[10px] font-bold text-slate-500 truncate w-full">{item.name}</span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => removeMediaPreview(index)}
                  className="absolute -top-2 -right-2 w-7 h-7 bg-rose-500 text-white rounded-full flex items-center justify-center border-2 border-white shadow-xl opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <IoClose size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Voice Recording UI */}
      {isRecording && (
        <div className="px-4 py-4 bg-rose-50/80 backdrop-blur-md border-b border-rose-100 flex items-center justify-between animate-pulse">
          <div className="flex items-center gap-4">
            <div className="flex gap-1">
              <div className="w-1.5 h-1.5 bg-rose-500 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
              <div className="w-1.5 h-1.5 bg-rose-500 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
              <div className="w-1.5 h-1.5 bg-rose-500 rounded-full animate-bounce"></div>
            </div>
            <div className="text-[10px] font-black text-rose-600 uppercase tracking-[.2em]">
              Recording {formatRecordingTime(recordingTime)}
            </div>
          </div>
          <button
            type="button"
            onClick={stopRecording}
            className="bg-rose-500 text-white text-[10px] font-black uppercase tracking-widest px-6 py-2 rounded-full shadow-lg shadow-rose-200 hover:bg-rose-600 active:scale-95 transition-all"
          >
            Stop & Send
          </button>
        </div>
      )}

      {/* Attachment Menu */}
      {showAttachmentMenu && (
        <div className="absolute bottom-full left-4 mb-4 glass-panel p-2 rounded-2xl shadow-2xl border border-white/50 animate-scaleIn min-w-[200px]">
          <button
            type="button"
            onClick={() => handleAttachmentType('image')}
            className="flex items-center gap-3 w-full px-4 py-3 text-xs font-black uppercase tracking-widest text-slate-600 hover:bg-indigo-50 hover:text-indigo-600 rounded-xl transition-colors"
          >
            <FiImage size={18} />
            <span>Gallery</span>
          </button>
          <button
            type="button"
            onClick={() => handleAttachmentType('file')}
            className="flex items-center gap-3 w-full px-4 py-3 text-xs font-black uppercase tracking-widest text-slate-600 hover:bg-indigo-50 hover:text-indigo-600 rounded-xl transition-colors"
          >
            <FiPaperclip size={18} />
            <span>Document</span>
          </button>
        </div>
      )}

      {/* Input Form */}
      <form onSubmit={handleSubmit} className="p-3 md:p-4 bg-transparent">
        <div className="flex items-end gap-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowEmojiPicker(!showEmojiPicker)}
              className={`icon-btn ${showEmojiPicker ? 'text-indigo-600 bg-indigo-50' : ''}`}
              title="Emoji"
            >
              <FiSmile size={20} />
            </button>

            <button
              type="button"
              onClick={() => setShowAttachmentMenu(!showAttachmentMenu)}
              className={`icon-btn ${showAttachmentMenu ? 'text-indigo-600 bg-indigo-50' : ''}`}
              title="Attach"
            >
              <ImAttachment size={18} />
            </button>
          </div>

          <div className="flex-1 relative">
            <textarea
              ref={inputRef}
              value={text}
              onChange={handleTextChange}
              onKeyDown={handleKeyDown}
              onInput={handleTextareaInput}
              onFocus={() => setInputFocused(true)}
              onBlur={() => setInputFocused(false)}
              placeholder={disabled ? "Select a chat" : uploading ? "Uploading..." : "Write something..."}
              disabled={disabled || uploading}
              rows="1"
              className="w-full bg-slate-100/50 hover:bg-slate-100 focus:bg-white border-2 border-transparent focus:border-indigo-100 rounded-2xl px-5 py-3 text-sm font-medium transition-all focus:outline-none resize-none custom-scrollbar shadow-inner"
              style={{
                minHeight: "48px",
                maxHeight: isMobile ? "100px" : "150px",
              }}
            />
          </div>

          <div className="shrink-0">
            {text.trim() || mediaPreview.length > 0 ? (
              <button
                type="submit"
                disabled={disabled || uploading}
                className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-indigo-700 text-white flex items-center justify-center shadow-lg shadow-indigo-200 hover:shadow-indigo-300 active:scale-95 transition-all disabled:opacity-50"
              >
                <FiSend size={20} />
              </button>
            ) : (
              <button
                type="button"
                onClick={isRecording ? stopRecording : startRecording}
                disabled={disabled || uploading}
                className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all active:scale-95 ${isRecording
                  ? 'bg-rose-500 text-white shadow-lg shadow-rose-200 animate-pulse'
                  : 'bg-slate-100 text-slate-500 hover:bg-rose-50 hover:text-rose-500'
                  }`}
              >
                <FiMic size={20} />
              </button>
            )}
          </div>
        </div>

        {/* Hidden Inputs */}
        <input ref={fileInputRef} type="file" multiple onChange={handleFileSelect} className="hidden" />
        <input ref={imageInputRef} type="file" multiple onChange={handleFileSelect} className="hidden" accept="image/*,video/*" />

        {/* Emoji Picker */}
        {showEmojiPicker && (
          <div
            className="fixed md:absolute z-[100] bottom-20 left-4 right-4 md:right-auto md:left-4"
          >
            <div className="glass-panel p-2 rounded-3xl shadow-2xl border border-white/50 animate-scaleIn">
              <EmojiPicker
                onEmojiClick={handleEmojiClick}
                width="100%"
                height={isMobile ? 350 : 400}
                previewConfig={{ showPreview: false }}
                skinTonesDisabled
              />
            </div>
          </div>
        )}

        {/* Uploading indicator */}
        {uploading && (
          <div className="absolute -top-10 left-1/2 -translate-x-1/2 px-4 py-2 bg-indigo-600 text-white text-[10px] font-black uppercase tracking-widest rounded-full shadow-xl animate-bounce">
            Uploading...
          </div>
        )}
      </form>
    </div>
  );
};

export default MessageInput;
