import {
  FiSearch,
  FiPlus,
  FiEdit2,
  FiCheck,
  FiCheckCircle,
  FiSettings,
  FiStar,
  FiUsers,
  FiMessageCircle,
  FiChevronDown,
  FiChevronRight,
  FiFlag,
  FiMoreVertical,
} from "react-icons/fi";
import { BsDot, BsThreeDotsVertical } from "react-icons/bs";
import { IoClose, IoPersonAdd, IoPeople } from "react-icons/io5";
import Avatar from "./Avatar";
import ProfileSettings from "./ProfileSettings";
import { useState, useEffect, useRef } from "react";
import API from "../api";
import socket from "../socket";

const ChatSidebar = ({
  q,
  setQ,
  chats,
  openChat,
  me,
  otherOf,
  active,
  setChats,
  loading = false,
  onCreateChat,
  onProfileUpdate,
  onClose,
}) => {
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isAddChatModalOpen, setIsAddChatModalOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const [onlineUsers, setOnlineUsers] = useState(new Set());
  const [showPinnedOnly, setShowPinnedOnly] = useState(false);
  const [chatMenuOpen, setChatMenuOpen] = useState(null);
  const menuRef = useRef(null);

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  // Listen for online status updates
  useEffect(() => {
    const handleUserStatus = ({ email, online }) => {
      setOnlineUsers((prev) => {
        const updated = new Set(prev);
        if (online) updated.add(email);
        else updated.delete(email);
        return updated;
      });
    };

    socket.on("userStatus", handleUserStatus);
    return () => socket.off("userStatus", handleUserStatus);
  }, []);

  // Close chat menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setChatMenuOpen(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Search for users
  const handleSearchUsers = async (searchTerm) => {
    if (!searchTerm.trim()) {
      setSearchResults([]);
      return;
    }

    setSearching(true);
    try {
      const response = await API.get(
        `/users/search?q=${encodeURIComponent(searchTerm)}&exclude=${me.email}`
      );
      setSearchResults(
        response.data.filter(
          (user) =>
            !chats.some((chat) =>
              chat.type === "private" &&
              chat.members?.some((member) => member.email === user.email)
            )
        )
      );
    } catch (err) {
      console.error("Search failed:", err);
    } finally {
      setSearching(false);
    }
  };

  /* New Group State */
  const [isGroupMode, setIsGroupMode] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [selectedUsers, setSelectedUsers] = useState([]);
  const [groupAvatar, setGroupAvatar] = useState(null);
  const fileInputRef = useRef(null);

  const handleCreateGroup = async () => {
    if (!groupName.trim()) return setError("Group name is required");
    if (selectedUsers.length === 0) return setError("Select at least one member");

    try {
      const res = await API.post("/chats", {
        type: "group",
        name: groupName,
        members: selectedUsers.map(u => u.email),
        adminEmail: me.email,
        avatarUrl: groupAvatar
      });

      setChats((prev) => [res.data, ...prev]);
      openChat(res.data);
      setIsAddChatModalOpen(false);
      resetModal();
    } catch (err) {
      console.error("Group creation failed:", err);
      setError("Failed to create group");
    }
  };

  const handleAddChat = async (userEmail = email) => {
    if (isGroupMode) return;

    if (!emailRegex.test(userEmail)) return setError("Enter a valid email");
    if (userEmail === me.email) return setError("Cannot chat with yourself");

    try {
      const res = await API.post("/chats", {
        myEmail: me.email,
        otherEmail: userEmail,
      });

      setChats((prev) => [res.data, ...prev.filter((x) => x._id !== res.data._id)]);
      openChat(res.data);
      setIsAddChatModalOpen(false);
      resetModal();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to create chat");
    }
  };

  const resetModal = () => {
    setEmail("");
    setError("");
    setSearchResults([]);
    setIsGroupMode(false);
    setGroupName("");
    setSelectedUsers([]);
    setGroupAvatar(null);
  };

  const togglePinChat = async (e, chat) => {
    e.stopPropagation();
    try {
      const res = await API.put(`/chats/${chat._id}/pin`);
      setChats(prev => {
        const updated = prev.map(c => c._id === chat._id ? res.data : c);
        return updated.sort((a, b) => {
          const aPinned = a.pinnedBy?.some(p => p.user === me._id);
          const bPinned = b.pinnedBy?.some(p => p.user === me._id);
          if (aPinned && !bPinned) return -1;
          if (!aPinned && bPinned) return 1;
          return new Date(b.updatedAt) - new Date(a.updatedAt);
        });
      });
      setChatMenuOpen(null);
    } catch (err) {
      console.error("Failed to pin chat", err);
    }
  };

  const deleteChat = async (e, chatId) => {
    e.stopPropagation();
    if (!confirm("Are you sure you want to delete this conversation?")) return;

    try {
      await API.delete(`/chats/${chatId}`);
      setChats(prev => prev.filter(c => c._id !== chatId));
      if (active?._id === chatId) {
        // Handle active chat clearing
      }
      setChatMenuOpen(null);
    } catch (err) {
      console.error("Failed to delete chat", err);
    }
  };

  const markAsRead = async (e, chatId) => {
    e.stopPropagation();
    try {
      await API.put(`/chats/${chatId}/read`);
      setChats(prev => prev.map(c =>
        c._id === chatId ? { ...c, unreadCount: 0 } : c
      ));
      setChatMenuOpen(null);
    } catch (err) {
      console.error("Failed to mark as read", err);
    }
  };

  // Format last message
  const formatLastMessage = (chat) => {
    if (!chat.lastMessage) return "No messages yet";

    const lastMsg = chat.lastMessage;
    if (lastMsg.media?.length > 0) {
      const fileCount = lastMsg.media.length;
      return lastMsg.sender?.email === me.email
        ? `📤 You sent ${fileCount} file${fileCount > 1 ? "s" : ""}`
        : `📎 ${fileCount} attachment${fileCount > 1 ? "s" : ""}`;
    }

    if (lastMsg.text) {
      const text = lastMsg.text;
      const senderPrefix = lastMsg.sender?.email === me.email ? "You: " : "";
      return senderPrefix + (text.length > 30 ? text.substring(0, 30) + "..." : text);
    }

    return "No messages yet";
  };

  // Format timestamp
  const formatTimestamp = (timestamp) => {
    if (!timestamp) return "";
    const date = new Date(timestamp);
    const now = new Date();
    const diffInDays = Math.floor((now - date) / (1000 * 60 * 60 * 24));

    if (diffInDays === 0) {
      return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    } else if (diffInDays === 1) {
      return "Yesterday";
    } else if (diffInDays < 7) {
      return date.toLocaleDateString([], { weekday: "short" });
    } else {
      return date.toLocaleDateString([], { month: "short", day: "numeric" });
    }
  };

  const pinnedChats = chats.filter(chat =>
    chat.pinnedBy?.some(p => p.user === me._id)
  );
  const otherChats = chats.filter(chat =>
    !chat.pinnedBy?.some(p => p.user === me._id)
  );

  return (
    <div className=" w-full flex flex-col h-full bg-white shadow-2xl lg:shadow-none">
      {/* Header */}
      <div className="bg-gradient-to-r from-indigo-600 to-indigo-700 px-4 py-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div
              className="relative cursor-pointer group"
              onClick={() => setIsProfileOpen(true)}
            >
              <Avatar
                name={me.name}
                src={me.avatarUrl}
                size="lg"
                className="ring-4 ring-white/30 group-hover:ring-white/50 transition-all"
              />
              <div className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-emerald-500 border-3 border-indigo-600 rounded-full"></div>
            </div>
            <div className="min-w-0">
              <h2 className="font-bold text-white truncate text-lg">
                {me.name?.split(' ')[0] || 'User'}
              </h2>
              <p className="text-xs text-indigo-100 flex items-center gap-1">
                <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse"></span>
                Online
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsAddChatModalOpen(true)}
            className="p-2.5 bg-white/10 hover:bg-white/20 rounded-xl transition-all backdrop-blur-sm"
            title="New Chat"
          >
            <FiPlus size={22} className="text-white" />
          </button>
        </div>

        {/* Search Bar */}
        <div className="relative group">
          <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-white/50 group-focus-within:text-white transition-colors" size={16} />
          <input
            type="text"
            placeholder="Search messages or people..."
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              if (isAddChatModalOpen) handleSearchUsers(e.target.value);
            }}
            className="w-full bg-white/10 backdrop-blur-sm border border-white/20 rounded-xl py-3 pl-10 pr-4 text-sm text-white placeholder-white/50 focus:bg-white/20 focus:outline-none focus:ring-2 focus:ring-white/30 transition-all"
          />
        </div>
      </div>

      {/* Chat Filters */}
      <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-100">
        <button
          onClick={() => setShowPinnedOnly(false)}
          className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${!showPinnedOnly
            ? 'bg-indigo-50 text-indigo-700 shadow-sm'
            : 'text-slate-500 hover:bg-slate-50'
            }`}
        >
          All Chats
        </button>
        <button
          onClick={() => setShowPinnedOnly(true)}
          className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${showPinnedOnly
            ? 'bg-indigo-50 text-indigo-700 shadow-sm'
            : 'text-slate-500 hover:bg-slate-50'
            }`}
        >
          <FiFlag size={12} />
          Pinned
          {pinnedChats.length > 0 && (
            <span className="ml-1 text-[10px] bg-slate-200 px-1.5 py-0.5 rounded-full">
              {pinnedChats.length}
            </span>
          )}
        </button>
      </div>

      {/* Chat List */}
      <div className="flex-1 overflow-y-auto custom-scrollbar">
        {loading ? (
          <div className="flex flex-col items-center justify-center h-full py-12 px-4">
            <div className="relative">
              <div className="w-16 h-16 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin"></div>
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-8 h-8 bg-indigo-100 rounded-full animate-pulse"></div>
              </div>
            </div>
            <p className="text-sm text-slate-500 font-medium mt-6">Loading conversations...</p>
          </div>
        ) : chats.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full py-12 px-6 text-center">
            <div className="w-24 h-24 bg-gradient-to-br from-indigo-50 to-purple-50 rounded-full flex items-center justify-center mb-4">
              <FiMessageCircle className="w-10 h-10 text-indigo-400" />
            </div>
            <h3 className="text-lg font-bold text-slate-800 mb-2">No conversations yet</h3>
            <p className="text-sm text-slate-500 mb-6">
              Start chatting by creating a new conversation
            </p>
            <button
              onClick={() => setIsAddChatModalOpen(true)}
              className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-indigo-600 to-indigo-700 text-white rounded-xl font-bold text-sm shadow-lg shadow-indigo-200 hover:shadow-xl hover:scale-105 transition-all"
            >
              <FiPlus size={16} />
              Start New Chat
            </button>
          </div>
        ) : (
          <div className="py-2">
            {(showPinnedOnly ? pinnedChats : chats).map((chat) => {
              const other = otherOf(chat);
              const isOnline = onlineUsers.has(other?.email);
              const isActive = active?._id === chat._id;
              const unreadCount = chat.unreadCount || 0;
              const lastMsgText = formatLastMessage(chat);
              const isPinned = chat.pinnedBy?.some(p => p.user === me._id);

              return (
                <div
                  key={chat._id}
                  className="relative px-4 py-3 hover:bg-slate-50 transition-colors cursor-pointer group"
                  onClick={() => openChat(chat)}
                >
                  {/* Active indicator */}
                  {isActive && (
                    <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-10 bg-indigo-600 rounded-r-full"></div>
                  )}

                  <div className="flex items-start gap-3">
                    {/* Avatar */}
                    <div className="relative flex-shrink-0">
                      <Avatar
                        name={chat.type === "group" ? chat.name : other?.name}
                        src={chat.type === "group" ? chat.avatarUrl : other?.avatarUrl}
                        size="lg"
                        isGroup={chat.type === "group"}
                      />
                      {isOnline && chat.type !== "group" && (
                        <div className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-emerald-500 border-2 border-white rounded-full shadow-lg"></div>
                      )}
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-0.5">
                        <h3 className={`text-sm font-bold truncate pr-2 ${isActive ? 'text-indigo-700' : 'text-slate-900'
                          }`}>
                          {chat.type === "group" ? chat.name : other?.name || other?.email}
                        </h3>
                        <span className="text-[10px] text-slate-400 font-medium flex-shrink-0">
                          {formatTimestamp(chat.lastMessage?.createdAt || chat.updatedAt)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <p className={`text-xs truncate ${unreadCount > 0
                          ? 'text-slate-900 font-semibold'
                          : 'text-slate-500'
                          }`}>
                          {lastMsgText}
                        </p>

                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          {isPinned && (
                            <FiFlag size={10} className="text-slate-400" />
                          )}
                          {unreadCount > 0 && (
                            <span className="bg-gradient-to-r from-indigo-600 to-indigo-700 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[20px] text-center shadow-sm">
                              {unreadCount > 99 ? "99+" : unreadCount}
                            </span>
                          )}

                          {/* Chat Menu */}
                          <div className="relative opacity-0 group-hover:opacity-100 transition-opacity">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setChatMenuOpen(chatMenuOpen === chat._id ? null : chat._id);
                              }}
                              className="p-1 hover:bg-slate-200 rounded-lg transition-colors"
                            >
                              <BsThreeDotsVertical size={14} className="text-slate-400" />
                            </button>

                            {chatMenuOpen === chat._id && (
                              <div
                                ref={menuRef}
                                className="absolute right-0 top-full mt-1 w-48 bg-white rounded-xl shadow-xl border border-slate-100 py-1 z-50 animate-scaleIn"
                              >
                                <button
                                  onClick={(e) => togglePinChat(e, chat)}
                                  className="w-full px-4 py-2.5 text-xs text-left hover:bg-slate-50 flex items-center gap-2 transition-colors"
                                >
                                  <FiFlag size={12} className={isPinned ? 'text-amber-500 rotate-45' : 'text-slate-500'} />
                                  <span>{isPinned ? 'Unpin chat' : 'Pin chat'}</span>
                                </button>
                                {unreadCount > 0 && (
                                  <button
                                    onClick={(e) => markAsRead(e, chat._id)}
                                    className="w-full px-4 py-2.5 text-xs text-left hover:bg-slate-50 flex items-center gap-2 transition-colors"
                                  >
                                    <FiCheck size={12} className="text-slate-500" />
                                    <span>Mark as read</span>
                                  </button>
                                )}
                                <div className="border-t border-slate-100 my-1"></div>
                                <button
                                  onClick={(e) => deleteChat(e, chat._id)}
                                  className="w-full px-4 py-2.5 text-xs text-left hover:bg-rose-50 text-rose-600 flex items-center gap-2 transition-colors"
                                >
                                  <IoClose size={12} />
                                  <span>Delete chat</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

            {showPinnedOnly && pinnedChats.length === 0 && (
              <div className="text-center py-12 px-6">
                <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-3">
                  <FiFlag className="text-slate-400" size={20} />
                </div>
                <p className="text-sm text-slate-500 font-medium">No pinned chats</p>
                <p className="text-xs text-slate-400 mt-1">Pin important conversations to find them quickly</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Profile Footer */}
      <div className="p-4 border-t border-slate-100 bg-white">
        <button
          onClick={() => setIsProfileOpen(true)}
          className="flex items-center gap-3 w-full p-2 rounded-xl hover:bg-slate-50 transition-all group"
        >
          <div className="relative">
            <Avatar name={me.name} src={me.avatarUrl} size="md" />
            <div className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-500 border-2 border-white rounded-full"></div>
          </div>
          <div className="flex-1 text-left min-w-0">
            <p className="text-sm font-bold text-slate-800 truncate group-hover:text-indigo-600 transition-colors">
              {me.name}
            </p>
            <p className="text-[10px] text-slate-500 truncate">@{me.email?.split('@')[0]}</p>
          </div>
          <FiSettings className="text-slate-400 group-hover:rotate-90 group-hover:text-indigo-600 transition-all duration-300" size={16} />
        </button>
      </div>

      {/* New Chat/Group Modal */}
      {isAddChatModalOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fadeIn"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsAddChatModalOpen(false);
              resetModal();
            }
          }}
        >
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-hidden animate-slideUp">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-indigo-600 to-indigo-700 px-6 py-4">
              <div className="flex items-center justify-between">
                <div className="flex gap-6">
                  <button
                    onClick={() => setIsGroupMode(false)}
                    className={`text-sm font-bold transition-all pb-2 border-b-2 ${!isGroupMode
                      ? 'text-white border-white'
                      : 'text-indigo-200 border-transparent hover:text-white'
                      }`}
                  >
                    <span className="flex items-center gap-2">
                      <FiMessageCircle size={16} />
                      New Chat
                    </span>
                  </button>
                  <button
                    onClick={() => setIsGroupMode(true)}
                    className={`text-sm font-bold transition-all pb-2 border-b-2 ${isGroupMode
                      ? 'text-white border-white'
                      : 'text-indigo-200 border-transparent hover:text-white'
                      }`}
                  >
                    <span className="flex items-center gap-2">
                      <IoPeople size={16} />
                      New Group
                    </span>
                  </button>
                </div>
                <button
                  onClick={() => {
                    setIsAddChatModalOpen(false);
                    resetModal();
                  }}
                  className="p-2 hover:bg-white/10 rounded-xl transition-colors"
                >
                  <IoClose size={20} className="text-white" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto max-h-[calc(90vh-80px)]">
              {isGroupMode && (
                <div className="mb-6 space-y-4">
                  {/* Group Avatar Upload */}
                  <div className="flex items-center gap-4">
                    <div className="relative group/avatar">
                      <div className="w-20 h-20 bg-gradient-to-br from-indigo-50 to-purple-50 rounded-full flex items-center justify-center">
                        {groupAvatar ? (
                          <img src={groupAvatar} alt="Group" className="w-full h-full rounded-full object-cover" />
                        ) : (
                          <IoPeople className="w-8 h-8 text-indigo-400" />
                        )}
                      </div>
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        className="absolute bottom-0 right-0 p-1.5 bg-indigo-600 text-white rounded-full shadow-lg opacity-0 group-hover/avatar:opacity-100 transition-opacity"
                      >
                        <FiEdit2 size={14} />
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            setGroupAvatar(URL.createObjectURL(file));
                          }
                        }}
                      />
                    </div>
                    <div className="flex-1">
                      <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
                        Group Name
                      </label>
                      <input
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                        placeholder="e.g., Engineering Team"
                        value={groupName}
                        onChange={(e) => setGroupName(e.target.value)}
                        autoFocus
                      />
                    </div>
                  </div>

                  {/* Selected Members */}
                  {selectedUsers.length > 0 && (
                    <div>
                      <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                        Selected Members ({selectedUsers.length})
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {selectedUsers.map(u => (
                          <span
                            key={u.email}
                            className="bg-indigo-50 text-indigo-700 text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 animate-scaleIn"
                          >
                            <Avatar name={u.name} src={u.avatarUrl} size="xs" />
                            <span>{u.name}</span>
                            <IoClose
                              className="cursor-pointer hover:text-indigo-900 ml-1"
                              size={14}
                              onClick={() => setSelectedUsers(prev => prev.filter(x => x.email !== u.email))}
                            />
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Email/User Search */}
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                    {isGroupMode ? "Add Members" : "Recipient Email"}
                  </label>
                  <div className="relative">
                    <input
                      type="email"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                      placeholder="name@example.com"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        handleSearchUsers(e.target.value);
                      }}
                    />
                  </div>
                </div>

                {searching && (
                  <div className="flex justify-center py-4">
                    <div className="w-6 h-6 border-2 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
                  </div>
                )}

                {/* Search Results */}
                {searchResults.length > 0 && (
                  <div>
                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                      Search Results
                    </label>
                    <div className="bg-slate-50 rounded-xl border border-slate-100 divide-y divide-slate-100 max-h-60 overflow-y-auto">
                      {searchResults.map((user) => (
                        <div
                          key={user.email}
                          onClick={() => {
                            if (isGroupMode) {
                              if (!selectedUsers.some(u => u.email === user.email)) {
                                setSelectedUsers([...selectedUsers, user]);
                                setEmail("");
                                setSearchResults([]);
                              }
                            } else {
                              handleAddChat(user.email);
                            }
                          }}
                          className="flex items-center gap-3 p-3 hover:bg-white cursor-pointer transition-colors"
                        >
                          <Avatar name={user.name} src={user.avatarUrl} size="md" />
                          <div className="flex-1 min-w-0">
                            <div className="font-bold text-sm text-slate-800">{user.name}</div>
                            <div className="text-xs text-slate-500 truncate">{user.email}</div>
                          </div>
                          {isGroupMode && selectedUsers.some(u => u.email === user.email) && (
                            <FiCheck className="text-indigo-600" size={16} />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {error && (
                  <div className="bg-rose-50 text-rose-600 rounded-xl p-3 text-xs font-semibold flex items-center gap-2">
                    <span className="w-1.5 h-1.5 bg-rose-600 rounded-full"></span>
                    {error}
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-6 border-t border-slate-100 bg-slate-50">
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => {
                    setIsAddChatModalOpen(false);
                    resetModal();
                  }}
                  className="px-6 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-200 rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={isGroupMode ? handleCreateGroup : () => handleAddChat()}
                  disabled={isGroupMode ? (!groupName || selectedUsers.length === 0) : !emailRegex.test(email)}
                  className="px-8 py-2.5 bg-gradient-to-r from-indigo-600 to-indigo-700 text-white rounded-xl text-sm font-bold hover:from-indigo-700 hover:to-indigo-800 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-indigo-200 transition-all active:scale-95"
                >
                  {isGroupMode ? "Create Group" : "Start Chat"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Profile Settings Modal */}
      {isProfileOpen && (
        <ProfileSettings
          me={me}
          onClose={() => setIsProfileOpen(false)}
          onUpdate={onProfileUpdate}
        />
      )}
    </div>
  );
};

export default ChatSidebar;