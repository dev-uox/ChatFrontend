import { useState, useRef } from "react";
import { FiCamera, FiX, FiCheck, FiUser, FiActivity } from "react-icons/fi";
import { usersAPI, mediaAPI } from "../api-utils";
import Avatar from "./Avatar";

const BACKEND_URL = "https://chatbackend-ruwj.onrender.com";

const ProfileSettings = ({ me, onClose, onUpdate }) => {
    const [name, setName] = useState(me?.name || "");
    const [status, setStatus] = useState(me?.status || "Available");
    const [avatarUrl, setAvatarUrl] = useState(me?.avatarUrl || "");
    const [uploading, setUploading] = useState(false);
    const [saving, setSaving] = useState(false);

    const fileInputRef = useRef(null);

    const handleFileChange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setUploading(true);
        try {
            // Create temporary preview
            const previewUrl = URL.createObjectURL(file);
            // setAvatarUrl(previewUrl); // Don't set yet, wait for upload? 
            // Actually we should upload immediately or upon save? 
            // Let's upload immediately to get the URL.

            const response = await mediaAPI.uploadFiles([file], me.email);
            // response is array of media objects
            if (response && response.length > 0) {
                const uploadedFile = response[0];
                setAvatarUrl(uploadedFile.path); // path is usually relative like /uploads/...
            }
        } catch (error) {
            console.error("Failed to upload avatar:", error);
            alert("Failed to upload image");
        } finally {
            setUploading(false);
        }
    };

    const handleSave = async () => {
        if (!name.trim()) return alert("Name is required");

        setSaving(true);
        try {
            const updatedUser = await usersAPI.updateProfile(name, status, avatarUrl);
            onUpdate(updatedUser); // Update parent state
            onClose();
        } catch (error) {
            console.error("Failed to update profile:", error);
            alert("Failed to update profile");
        } finally {
            setSaving(false);
        }
    };

    // Helper to resolve full URL for display
    const getDisplayAvatarUrl = (url) => {
        if (!url) return null;
        if (url.startsWith("http")) return url;
        if (url.startsWith("blob:")) return url; // local preview
        return `${BACKEND_URL}${url}`;
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-md p-4 animate-fadeIn">
            <div className="glass-panel w-full max-w-md overflow-hidden animate-scaleIn shadow-2xl bg-white/90">
                {/* Header */}
                <div className="bg-gradient-to-br from-indigo-600 to-indigo-700 p-8 text-white relative overflow-hidden">
                    <div className="relative z-10 flex justify-between items-center">
                        <h2 className="text-2xl font-black uppercase tracking-widest">Profile</h2>
                        <button
                            onClick={onClose}
                            className="w-10 h-10 flex items-center justify-center hover:bg-white/20 rounded-2xl transition-all active:scale-90"
                        >
                            <FiX size={24} />
                        </button>
                    </div>
                    {/* Abstract background shape */}
                    <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -mr-16 -mt-16 blur-2xl"></div>
                </div>

                <div className="p-8">
                    {/* Avatar Section */}
                    <div className="flex flex-col items-center mb-10">
                        <div className="relative group">
                            <div className="w-32 h-32 rounded-[2.5rem] ring-4 ring-white shadow-2xl overflow-hidden bg-slate-100 group-hover:scale-105 transition-transform duration-500">
                                {avatarUrl ? (
                                    <img
                                        src={getDisplayAvatarUrl(avatarUrl)}
                                        alt="Profile"
                                        className="w-full h-full object-cover"
                                    />
                                ) : (
                                    <div className="w-full h-full flex items-center justify-center bg-indigo-50 text-indigo-500 text-4xl font-black">
                                        {name.charAt(0).toUpperCase()}
                                    </div>
                                )}
                            </div>

                            {/* Camera Overlay */}
                            <button
                                onClick={() => fileInputRef.current?.click()}
                                disabled={uploading}
                                className="absolute -bottom-2 -right-2 bg-indigo-600 text-white w-10 h-10 rounded-2xl shadow-xl hover:bg-indigo-700 transition-all hover:rotate-12 active:scale-90 flex items-center justify-center border-4 border-white"
                                title="Change Photo"
                            >
                                {uploading ? (
                                    <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
                                ) : (
                                    <FiCamera size={18} />
                                )}
                            </button>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/*"
                                onChange={handleFileChange}
                                className="hidden"
                            />
                        </div>
                    </div>

                    {/* Form Fields */}
                    <div className="space-y-6">
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-[.2em] ml-1">Display Name</label>
                            <div className="relative group">
                                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400 group-focus-within:text-indigo-500 transition-colors">
                                    <FiUser size={18} />
                                </div>
                                <input
                                    type="text"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    className="w-full pl-12 pr-4 py-4 bg-slate-100/50 hover:bg-slate-100 focus:bg-white border-2 border-transparent focus:border-indigo-100 rounded-2xl text-sm font-bold transition-all focus:outline-none shadow-inner"
                                    placeholder="Your Name"
                                />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-[.2em] ml-1">Status Message</label>
                            <div className="relative group">
                                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400 group-focus-within:text-indigo-500 transition-colors">
                                    <FiActivity size={18} />
                                </div>
                                <input
                                    type="text"
                                    value={status}
                                    onChange={(e) => setStatus(e.target.value)}
                                    className="w-full pl-12 pr-4 py-4 bg-slate-100/50 hover:bg-slate-100 focus:bg-white border-2 border-transparent focus:border-indigo-100 rounded-2xl text-sm font-bold transition-all focus:outline-none shadow-inner"
                                    placeholder="Available, Busy, etc."
                                />
                            </div>
                        </div>
                    </div>

                    {/* Actions */}
                    <div className="mt-10 flex gap-4">
                        <button
                            onClick={onClose}
                            className="flex-1 py-4 text-xs font-black uppercase tracking-widest text-slate-500 hover:bg-slate-50 rounded-2xl transition-all active:scale-95"
                        >
                            Cancel
                        </button>
                        <button
                            onClick={handleSave}
                            disabled={saving || uploading || !name.trim()}
                            className="flex-2 py-4 px-8 bg-gradient-to-br from-indigo-500 to-indigo-700 text-white text-xs font-black uppercase tracking-widest rounded-2xl hover:shadow-xl hover:shadow-indigo-200 active:scale-95 transition-all disabled:opacity-50 flex items-center justify-center gap-3 shadow-lg shadow-indigo-100"
                        >
                            {saving ? (
                                <>
                                    <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
                                    Saving
                                </>
                            ) : (
                                <>
                                    <FiCheck size={18} />
                                    Save Profile
                                </>
                            )}
                        </button>
                    </div>

                </div>
            </div>
        </div>
    );
};

export default ProfileSettings;
