import { useState } from "react";
import { FiX, FiCheck, FiSend } from "react-icons/fi";
import Avatar from "./Avatar";

const ForwardModal = ({ message, chats, me, onClose, onSend }) => {
    const [selectedChats, setSelectedChats] = useState([]);
    const [sending, setSending] = useState(false);

    const handleToggleChat = (chatId) => {
        setSelectedChats(prev =>
            prev.includes(chatId)
                ? prev.filter(id => id !== chatId)
                : [...prev, chatId]
        );
    };

    const handleSend = async () => {
        if (selectedChats.length === 0) return;
        setSending(true);
        await onSend(selectedChats);
        setSending(false); // Component might unmount before this
        onClose();
    };

    return (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fade-in">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[80vh]">
                {/* Header */}
                <div className="p-4 border-b flex justify-between items-center bg-gray-50">
                    <h3 className="font-semibold text-gray-800">Forward Message to...</h3>
                    <button onClick={onClose} className="p-1 hover:bg-gray-200 rounded-full transition-colors">
                        <FiX size={20} />
                    </button>
                </div>

                {/* Chat List */}
                <div className="flex-1 overflow-y-auto p-2 scrollbar-hide">
                    {chats.length === 0 ? (
                        <div className="text-center py-8 text-gray-500">No conversations found</div>
                    ) : (
                        chats.map(chat => {
                            const other = chat.members?.find(m => m.email !== me.email) || chat.members?.[0];
                            const name = chat.type === "group" ? chat.name : other?.name || "Unknown";
                            const avatar = chat.type === "group" ? chat.avatarUrl : other?.avatarUrl;

                            const isSelected = selectedChats.includes(chat._id);

                            return (
                                <div
                                    key={chat._id}
                                    onClick={() => handleToggleChat(chat._id)}
                                    className={`flex items-center gap-3 p-3 rounded-lg cursor-pointer transition-colors mb-1 ${isSelected ? 'bg-blue-50 border border-blue-200' : 'hover:bg-gray-100 border border-transparent'}`}
                                >
                                    <div className="relative">
                                        <Avatar name={name} src={avatar} size="sm" isGroup={chat.type === "group"} />
                                        {isSelected && (
                                            <div className="absolute -bottom-1 -right-1 bg-blue-500 text-white rounded-full p-0.5 border-2 border-white animate-scale-in">
                                                <FiCheck size={10} />
                                            </div>
                                        )}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="font-medium truncate text-gray-800">{name}</div>
                                        {chat.type === "group" && <div className="text-xs text-blue-500 font-medium bg-blue-50 inline-block px-1.5 rounded">Group</div>}
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>

                {/* Footer */}
                <div className="p-4 border-t bg-gray-50 flex justify-end">
                    <button
                        onClick={handleSend}
                        disabled={selectedChats.length === 0 || sending}
                        className="bg-blue-600 text-white px-6 py-2 rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 transition-all shadow-lg shadow-blue-200 active:scale-95"
                    >
                        {sending ? (
                            <>
                                <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
                                Sending...
                            </>
                        ) : (
                            <>
                                Forward <FiSend size={14} />
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ForwardModal;
