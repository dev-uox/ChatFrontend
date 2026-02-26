import { useEffect, useState, useRef, useCallback } from "react";
import API from "../api";
import socket from "../socket";
import { chatsAPI, messagesAPI, mediaAPI } from "../api-utils";
import ChatSidebar from "../component/ChatSidebar";
import ChatHeader from "../component/ChatHeader";
import Messages from "../component/Messages";
import MessageInput from "../component/MessageInput";
import ForwardModal from "../component/ForwardModal";

export default function Chat({ me, setMe }) {
  const [q, setQ] = useState("");
  const [chats, setChats] = useState([]);
  const [active, setActive] = useState(null);
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState("");
  const [typingUsers, setTypingUsers] = useState({});
  const [replyingTo, setReplyingTo] = useState(null);
  const [forwardingMsg, setForwardingMsg] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [loadingChats, setLoadingChats] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [showSidebar, setShowSidebar] = useState(true);
  const [isMobile, setIsMobile] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const typingTimeoutRef = useRef(null);
  const viewRef = useRef(null);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      if (viewRef.current) {
        viewRef.current.scrollTo({
          top: viewRef.current.scrollHeight,
          behavior: 'smooth'
        });
      }
    }, 100);
  }, []);

  // Check screen size
  useEffect(() => {
    const checkMobile = () => {
      const mobile = window.innerWidth < 1024;
      setIsMobile(mobile);
      if (!mobile) setShowSidebar(true);
    };

    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  const otherOf = (c) =>
    c?.members?.find((m) => m.email !== me.email) || c?.members?.[0];

  // Fetch chats on mount
  useEffect(() => {
    if (!me?.email) return;

    const fetchChats = async () => {
      try {
        setLoadingChats(true);
        const response = await chatsAPI.getAllChats(me.email);
        setChats(response);
      } catch (error) {
        console.error("Failed to fetch chats:", error);
      } finally {
        setLoadingChats(false);
      }
    };

    fetchChats();

    socket.connect();
    socket.emit("identify", { email: me.email });

    return () => {
      socket.disconnect();
    };
  }, [me]);

  // Socket event listeners
  useEffect(() => {
    if (!me?.email) return;

    const handleNewMessage = (payload) => {
      const message = payload?.message || payload;
      const chatId = payload?.chatId || (message && message.chat);

      if (!chatId || String(chatId) !== String(active?._id)) return;

      setMsgs((prev) => {
        const isDuplicate = prev.some((m) => String(m._id) === String(message._id));
        if (isDuplicate) return prev;
        return [...prev, message];
      });

      scrollToBottom();

      setChats((prev) =>
        prev
          .map((chat) =>
            chat._id === active?._id
              ? {
                ...chat,
                lastMessage: message,
                updatedAt: new Date().toISOString(),
              }
              : chat
          )
          .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
      );
    };

    const handleTyping = ({ email, chatId }) => {
      if (chatId === active?._id && email !== me.email) {
        setTypingUsers((prev) => ({
          ...prev,
          [email]: Date.now() + 3000,
        }));
      }
    };

    const handleStopTyping = ({ email, chatId }) => {
      if (chatId === active?._id) {
        setTypingUsers((prev) => {
          const updated = { ...prev };
          delete updated[email];
          return updated;
        });
      }
    };

    const handleUserOnline = ({ email, online }) => {
      setChats((prev) =>
        prev.map((chat) => ({
          ...chat,
          members: chat.members.map((member) =>
            member.email === email ? { ...member, online } : member
          ),
        }))
      );
    };

    const handleMessageReaction = ({ chatId, messageId, reactions }) => {
      if (active && String(active._id) === String(chatId)) {
        setMsgs((prev) =>
          prev.map((msg) =>
            String(msg._id) === String(messageId) ? { ...msg, reactions } : msg
          )
        );
      }
    };

    const handleMessageDeleted = ({ chatId, messageId }) => {
      if (active && String(active._id) === String(chatId)) {
        setMsgs((prev) => prev.filter(msg => String(msg._id) !== String(messageId)));
      }
    };

    socket.on("newMessage", handleNewMessage);
    socket.on("typing", handleTyping);
    socket.on("stopTyping", handleStopTyping);
    socket.on("userStatus", handleUserOnline);
    socket.on("messageReaction", handleMessageReaction);
    socket.on("messageDeleted", handleMessageDeleted);

    return () => {
      socket.off("newMessage", handleNewMessage);
      socket.off("typing", handleTyping);
      socket.off("stopTyping", handleStopTyping);
      socket.off("userStatus", handleUserOnline);
      socket.off("messageReaction", handleMessageReaction);
      socket.off("messageDeleted", handleMessageDeleted);
    };
  }, [me?.email, active, scrollToBottom]);

  // Global listener: update chat list
  useEffect(() => {
    if (!me?.email) return;

    const handleGlobalNewMessage = (payload) => {
      const message = payload?.message || payload;
      const chatId = payload?.chatId || (message && message.chat);
      if (!chatId) return;

      setChats((prev) => {
        const updated = prev
          .map((chat) => {
            if (String(chat._id) !== String(chatId)) return chat;

            const isActiveChat = active && String(active._id) === String(chatId);
            const fromMe = message?.sender?.email === me.email;

            return {
              ...chat,
              lastMessage: message,
              updatedAt: new Date().toISOString(),
              unreadCount: isActiveChat
                ? 0
                : fromMe
                  ? chat.unreadCount || 0
                  : (chat.unreadCount || 0) + 1,
            };
          })
          .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));

        return updated;
      });

      if (active && String(active._id) === String(chatId)) {
        setMsgs((prev) => {
          const isDuplicate = prev.some((m) => String(m._id) === String(message._id));
          if (isDuplicate) return prev;
          return [...prev, message];
        });
        scrollToBottom();
      }
    };

    socket.on("newMessage", handleGlobalNewMessage);
    return () => socket.off("newMessage", handleGlobalNewMessage);
  }, [me?.email, active, scrollToBottom]);

  // Clean up expired typing indicators
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      setTypingUsers(prev => {
        const updated = { ...prev };
        Object.keys(updated).forEach(email => {
          if (updated[email] < now) {
            delete updated[email];
          }
        });
        return updated;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  // Handle typing indicator
  const handleTyping = useCallback(() => {
    if (!active || !me?.email) return;

    if (!isTyping) {
      setIsTyping(true);
      socket.emit("typing", {
        chatId: active._id,
        email: me.email,
      });
    }

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    typingTimeoutRef.current = setTimeout(() => {
      if (isTyping) {
        setIsTyping(false);
        socket.emit("stopTyping", {
          chatId: active._id,
          email: me.email,
        });
      }
    }, 2000);
  }, [active, me?.email, isTyping]);

  const openChat = async (chat) => {
    try {
      setLoadingMessages(true);
      setActive(chat);
      setReplyingTo(null);
      setText("");

      if (isMobile) {
        setShowSidebar(false);
      }

      socket.emit("joinChat", { chatId: chat._id });

      const messages = await chatsAPI.getMessages(chat._id, me.email);
      setMsgs(messages);

      // Reset unread count
      setChats((prev) =>
        prev.map((c) =>
          c._id === chat._id ? { ...c, unreadCount: 0 } : c
        )
      );

      setTimeout(scrollToBottom, 100);
    } catch (error) {
      console.error("Failed to open chat:", error);
    } finally {
      setLoadingMessages(false);
    }
  };

  const sendText = async (e) => {
    e.preventDefault();
    if (!text.trim() || !active || uploading) return;

    const messageText = text.trim();
    setText("");
    const currentReply = replyingTo;
    setReplyingTo(null);

    // Optimistic update
    const tempId = `temp-${Date.now()}`;
    const optimisticMessage = {
      _id: tempId,
      text: messageText,
      sender: me,
      createdAt: new Date().toISOString(),
      replyTo: currentReply,
      isForwarded: false,
      media: [],
      reactions: [],
    };

    setMsgs((prev) => [...prev, optimisticMessage]);
    scrollToBottom();

    try {
      const response = await API.post(`/chats/${active._id}/messages`, {
        senderEmail: me.email,
        text: messageText,
        mediaIds: [],
        replyTo: currentReply?._id,
      });

      // Replace optimistic message with real one
      setMsgs((prev) =>
        prev.map((msg) =>
          msg._id === tempId ? response.data : msg
        )
      );

      setChats((prev) =>
        prev
          .map((chat) =>
            chat._id === active._id
              ? {
                ...chat,
                lastMessage: response.data,
                updatedAt: new Date().toISOString(),
                unreadCount: 0,
              }
              : chat
          )
          .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
      );

      if (isTyping) {
        setIsTyping(false);
        socket.emit("stopTyping", {
          chatId: active._id,
          email: me.email,
        });
      }
    } catch (error) {
      console.error("Failed to send message:", error);
      // Remove optimistic message on error
      setMsgs((prev) => prev.filter((msg) => msg._id !== tempId));
      setText(messageText);
      setReplyingTo(currentReply);
    }
  };

  const onPickFiles = async (e) => {
    if (!active || uploading) return;
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    setUploading(true);

    // Optimistic update for images
    const tempId = `temp-${Date.now()}`;
    const optimisticMedia = files.map(file => ({
      _id: `temp-${Date.now()}-${file.name}`,
      filename: file.name,
      mimetype: file.type,
      size: file.size,
      path: URL.createObjectURL(file),
      isOptimistic: true
    }));

    const optimisticMessage = {
      _id: tempId,
      text: "",
      sender: me,
      createdAt: new Date().toISOString(),
      media: optimisticMedia,
      isForwarded: false,
      reactions: [],
    };

    setMsgs((prev) => [...prev, optimisticMessage]);
    scrollToBottom();

    try {
      const mediaResponse = await mediaAPI.uploadFiles(files, me.email);
      const mediaIds = mediaResponse.map((media) => media._id || media.id);

      const messageResponse = await chatsAPI.sendMessage(
        active._id,
        me.email,
        "",
        mediaIds
      );

      // Replace optimistic message with real one
      setMsgs((prev) =>
        prev.map((msg) =>
          msg._id === tempId ? messageResponse : msg
        )
      );

      socket.emit("sendMessage", {
        chatId: active._id,
        message: messageResponse,
      });

      setChats((prev) =>
        prev
          .map((chat) =>
            chat._id === active._id
              ? {
                ...chat,
                lastMessage: messageResponse,
                updatedAt: new Date().toISOString(),
                unreadCount: 0,
              }
              : chat
          )
          .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
      );
    } catch (error) {
      console.error("Failed to upload files:", error);
      // Remove optimistic message on error
      setMsgs((prev) => prev.filter((msg) => msg._id !== tempId));
    } finally {
      setUploading(false);
      if (e.target) {
        e.target.value = "";
      }
    }
  };

  const createNewChat = async (otherEmail) => {
    try {
      const response = await chatsAPI.createPrivateChat(me.email, otherEmail);
      setChats(prev => [response, ...prev]);
      openChat(response);
    } catch (error) {
      console.error("Failed to create chat:", error);
    }
  };

  const handleForwardMessage = async (selectedChatIds) => {
    if (!forwardingMsg) return;

    try {
      await Promise.all(selectedChatIds.map(async (chatId) => {
        const mediaIds = forwardingMsg.media?.map(m => m._id) || [];
        await chatsAPI.sendMessage(
          chatId,
          me.email,
          forwardingMsg.text || "",
          mediaIds,
          true
        );
      }));

      setForwardingMsg(null);
    } catch (error) {
      console.error("Failed to forward message:", error);
    }
  };

  return (
    <div className="flex w-full h-screen bg-gradient-to-br from-slate-50 via-white to-slate-50 overflow-hidden">
      {/* Mobile Sidebar Toggle Overlay */}
      {isMobile && showSidebar && (
        <div
          className="fixed inset-0 bg-black/20 backdrop-blur-sm z-20 lg:hidden"
          onClick={() => setShowSidebar(false)}
        />
      )}

      {/* Sidebar */}
      <div
        className={`
         w-full lg:w-1/4
          ${isMobile ? 'fixed inset-y-0 left-0 z-30 transition-transform duration-300 ease-in-out' : ''}
          ${isMobile && !showSidebar ? '-translate-x-full' : 'translate-x-0'}
          bg-white lg:bg-transparent
          lg:relative lg:flex
          shadow-xl lg:shadow-none
          border-r border-slate-200/80
        `}
      >
        <ChatSidebar
          q={q}
          setQ={setQ}
          chats={chats}
          setChats={setChats}
          openChat={openChat}
          me={me}
          otherOf={otherOf}
          active={active}
          loading={loadingChats}
          onCreateChat={createNewChat}
          onProfileUpdate={setMe}
          onClose={() => setShowSidebar(false)}
        />
      </div>

      {/* Main Chat Area */}
      <main className=" w-full flex flex-col bg-white lg:bg-transparent overflow-hidden">
        {active ? (
          <>
            {/* Chat Header */}
            <div className="flex-shrink-0 bg-white border-b border-slate-200/80 px-4 sm:px-6 py-4">
              <ChatHeader
                active={active}
                me={me}
                typingUsers={typingUsers}
                otherOf={otherOf}
                isMobile={isMobile}
                onBack={() => setShowSidebar(true)}
              />
            </div>

            {/* Messages Area */}
            <div
              ref={viewRef}
              className="flex-1 overflow-y-auto bg-gradient-to-b from-slate-50/50 to-white/50"
            >
              {loadingMessages ? (
                <div className="flex items-center justify-center h-full">
                  <div className="flex flex-col items-center gap-4">
                    <div className="w-10 h-10 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" />
                    <p className="text-sm font-medium text-slate-500">Loading messages...</p>
                  </div>
                </div>
              ) : (
                <Messages
                  msgs={msgs}
                  me={me}
                  typingUsers={typingUsers}
                  otherEmail={otherOf(active)?.email}
                  setReplyingTo={setReplyingTo}
                  onForward={setForwardingMsg}
                  isMobile={isMobile}
                />
              )}
            </div>

            {/* Message Input */}
            <div className="flex-shrink-0 bg-white border-t border-slate-200/80 px-4 sm:px-6 py-4">
              <MessageInput
                text={text}
                setText={setText}
                onPickFiles={onPickFiles}
                sendText={sendText}
                uploading={uploading}
                active={active}
                me={me}
                disabled={!active || uploading}
                replyingTo={replyingTo}
                setReplyingTo={setReplyingTo}
                onTyping={handleTyping}
                members={active?.members || []}
                chatType={active?.type || "direct"}
              />
            </div>
          </>
        ) : (
          // Empty State
          <div className="flex-1 flex items-center justify-center p-8">
            <div className="max-w-md w-full text-center">
              <div className="w-28 h-28 mx-auto mb-6 bg-gradient-to-br from-indigo-50 to-purple-50 rounded-full flex items-center justify-center">
                <svg
                  className="w-14 h-14 text-indigo-500"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.5}
                    d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                  />
                </svg>
              </div>
              <h2 className="text-2xl font-bold text-slate-800 mb-3">
                Welcome back, {me?.name?.split(' ')[0] || 'User'}!
              </h2>
              <p className="text-slate-500 mb-8">
                {loadingChats
                  ? "Loading your conversations..."
                  : chats.length === 0
                    ? "Start a new conversation by clicking the new chat button in the sidebar"
                    : "Select a conversation from the sidebar to start messaging"
                }
              </p>
              {!loadingChats && chats.length === 0 && (
                <button
                  onClick={() => document.querySelector('[data-new-chat-button]')?.click()}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-indigo-500 to-indigo-600 text-white font-medium rounded-xl shadow-lg shadow-indigo-200 hover:shadow-xl hover:scale-105 transition-all duration-200"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                  New Chat
                </button>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Forward Modal */}
      {forwardingMsg && (
        <ForwardModal
          message={forwardingMsg}
          chats={chats}
          me={me}
          onClose={() => setForwardingMsg(null)}
          onSend={handleForwardMessage}
        />
      )}
    </div>
  );
}