// src/api-utils.js
// Comprehensive API utility functions based on documented API routes
import API from "./api";

/**
 * AUTHENTICATION APIs
 */
export const authAPI = {
  register: async (name, email, password) => {
    const response = await API.post("/auth/register", {
      name,
      email,
      password,
    });
    return response.data;
  },

  login: async (email, password) => {
    const response = await API.post("/auth/login", { email, password });
    return response.data;
  },

  getCurrentUser: async () => {
    const response = await API.get("/auth/me");
    return response.data;
  },
};

/**
 * USERS APIs
 */
export const usersAPI = {
  updateProfile: async (name, status, avatarUrl) => {
    const response = await API.put("/users", {
      name,
      status,
      avatarUrl,
    });
    return response.data;
  },

  getOnlineUsers: async () => {
    const response = await API.get("/users/online");
    return response.data;
  },

  updateTypingStatus: async (typingIn) => {
    const response = await API.post("/users/status/update", {
      typingIn,
    });
    return response.data;
  },

  searchUsers: async (query) => {
    const response = await API.get(`/users/search?q=${encodeURIComponent(query)}`);
    return response.data;
  },
};

/**
 * CHATS APIs
 */
export const chatsAPI = {
  getAllChats: async (email) => {
    const response = await API.get(`/chats?email=${encodeURIComponent(email)}`);
    return response.data;
  },

  createPrivateChat: async (myEmail, otherEmail) => {
    const response = await API.post("/chats", {
      myEmail,
      otherEmail,
    });
    return response.data;
  },

  createGroupChat: async (name, members, adminEmail) => {
    const response = await API.post("/chats", {
      type: "group",
      name,
      members,
      adminEmail
    });
    return response.data;
  },

  pinChat: async (chatId) => {
    const response = await API.put(`/chats/${chatId}/pin`);
    return response.data;
  },

  getMessages: async (chatId, email) => {
    const response = await API.get(`/chats/${chatId}/messages?email=${encodeURIComponent(email)}`);
    return response.data;
  },

  sendMessage: async (chatId, senderEmail, text = "", mediaIds = [], isForwarded = false) => {
    const response = await API.post(`/chats/${chatId}/messages`, {
      senderEmail,
      text,
      mediaIds,
      isForwarded,
    });
    return response.data;
  },

  markAsRead: async (chatId, email) => {
    const response = await API.post(`/chats/${chatId}/read`, {
      email,
    });
    return response.data;
  },
};

/**
 * MESSAGES APIs
 */
export const messagesAPI = {
  deleteMessage: async (messageId) => {
    const response = await API.delete(`/messages/${messageId}`);
    return response.data;
  },

  updateMessageStatus: async (messageId, status) => {
    const response = await API.put(`/messages/${messageId}/status`, {
      status,
    });
    return response.data;
  },

  reactToMessage: async (messageId, emoji) => {
    const response = await API.put(`/messages/${messageId}/react`, { emoji });
    return response.data;
  },

  editMessage: async (messageId, text) => {
    const response = await API.put(`/messages/${messageId}/edit`, {
      text,
    });
    return response.data;
  },

  starMessage: async (messageId) => {
    const response = await API.post(`/messages/${messageId}/star`);
    return response.data;
  },

  getUnreadCount: async (chatId) => {
    const response = await API.get(`/chats/${chatId}/messages/unread`);
    return response.data;
  },
};

/**
 * CALLS APIs
 */
export const callsAPI = {
  initiateCall: async (chatId, type = "audio", receiverIds = []) => {
    const response = await API.post("/calls/initiate", {
      chatId,
      type,
      receiverIds,
    });
    return response.data;
  },

  acceptCall: async (callId) => {
    const response = await API.post(`/calls/${callId}/accept`);
    return response.data;
  },

  rejectCall: async (callId, reason = "user-declined") => {
    const response = await API.post(`/calls/${callId}/reject`, {
      reason,
    });
    return response.data;
  },

  endCall: async (callId) => {
    const response = await API.post(`/calls/${callId}/end`);
    return response.data;
  },

  getCallHistory: async (chatId) => {
    const response = await API.get(`/calls/chat/${chatId}`);
    return response.data;
  },

  getCallDetails: async (callId) => {
    const response = await API.get(`/calls/${callId}`);
    return response.data;
  },

  deleteCallHistory: async (callId) => {
    const response = await API.delete(`/calls/${callId}`);
    return response.data;
  },
};

/**
 * MEDIA APIs
 */
export const mediaAPI = {
  uploadFiles: async (files, senderEmail) => {
    const formData = new FormData();
    formData.append("senderEmail", senderEmail);
    files.forEach((file) => {
      formData.append("files", file);
    });

    const response = await API.post("/media/upload", formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    });
    return response.data;
  },

  getMediaFile: (filename) => {
    return `/media/${filename}`;
  },
};

/**
 * NOTIFICATIONS APIs
 */
export const notificationsAPI = {
  sendNotification: async (userId, title = "New Message", body = "", meta = {}) => {
    const response = await API.post("/notifications/send", {
      userId,
      title,
      body,
      meta,
    });
    return response.data;
  },

  getAllNotifications: async () => {
    const response = await API.get("/notifications");
    return response.data;
  },
};

/**
 * CONTACTS APIs
 */
export const contactsAPI = {
  searchContacts: async (emails) => {
    const emailString = emails.join(",");
    const response = await API.get(`/contacts?emails=${encodeURIComponent(emailString)}`);
    return response.data;
  },
};

export default {
  auth: authAPI,
  users: usersAPI,
  chats: chatsAPI,
  messages: messagesAPI,
  calls: callsAPI,
  media: mediaAPI,
  notifications: notificationsAPI,
  contacts: contactsAPI,
};
