import { useState } from "react";
import API from "../api";

export default function Auth({ onAuth }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);

      const url = mode === "login" ? "/auth/login" : "/auth/register";

      const payload =
        mode === "login"
          ? { email: form.email, password: form.password }
          : { name: form.name, email: form.email, password: form.password };

      const r = await API.post(url, payload);

      const { token, user } = r.data;

      // ✅ store token
      localStorage.setItem("token", token);

      // (optional) keep email if you still need it
      localStorage.setItem("chatEmail", user.email);

      // ✅ attach token to API
      API.defaults.headers.common.Authorization = `Bearer ${token}`;

      // ✅ notify app that auth is done
      onAuth(user);
    } catch (err) {
      alert(err?.response?.data?.error || "Auth failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-900 px-4">
      <div className="w-full max-w-sm bg-[#111b21] border border-[#2a3942] rounded-xl shadow-lg p-6">
        <h2 className="text-xl font-semibold text-white mb-4 text-center">
          {mode === "login" ? "Login" : "Create Account"}
        </h2>

        <form onSubmit={submit} className="grid gap-3">
          {mode === "register" && (
            <input
              type="text"
              placeholder="Name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="px-3 py-2 rounded-md bg-gray-800 border border-gray-700 text-white"
              required
            />
          )}

          <input
            type="email"
            placeholder="Email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="px-3 py-2 rounded-md bg-gray-800 border border-gray-700 text-white"
            required
          />

          <input
            type="password"
            placeholder="Password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            className="px-3 py-2 rounded-md bg-gray-800 border border-gray-700 text-white"
            required
          />

          <button
            type="submit"
            disabled={loading}
            className="mt-2 py-2 rounded-md bg-green-500 text-white font-bold hover:bg-green-600 disabled:opacity-50"
          >
            {loading ? "Please wait..." : "Continue"}
          </button>
        </form>

        <div className="mt-4 text-sm text-gray-400 text-center">
          {mode === "login" ? "New here?" : "Already have an account?"}{" "}
          <button
            type="button"
            onClick={() => setMode(mode === "login" ? "register" : "login")}
            className="text-blue-400 hover:underline"
          >
            {mode === "login" ? "Create account" : "Login"}
          </button>
        </div>
      </div>
    </div>
  );
}
