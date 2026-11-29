
import { useState } from "react";
import {
  signIn,
  signUp,
  sendPasswordReset,
} from "../lib/auth";
import type { User } from "../lib/store";

interface Props {
  onLogin: (user: User) => void;
}

type Mode = "login" | "signup" | "forgot";

export default function Login({ onLogin }: Props) {
  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const changeMode = (next: Mode) => {
    setMode(next);
    setError("");
    setMessage("");
    setPassword("");
    setConfirmPassword("");
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();

    setError("");
    setMessage("");
    setLoading(true);

    try {
      if (mode === "signup") {
        if (password !== confirmPassword) {
          throw new Error("Passwords do not match.");
        }

        const result = await signUp(name, email, password);

        if (result.confirmationRequired) {
          setMessage(
            "Account created. Please check your email and confirm your address before signing in."
          );
          setMode("login");
          setPassword("");
          setConfirmPassword("");
          return;
        }

        if (result.user) {
          onLogin(result.user);
        }

        return;
      }

      if (mode === "forgot") {
        await sendPasswordReset(email);

        setMessage(
          "If an account exists for this email, a password reset link will be sent."
        );

        setMode("login");
        setPassword("");
        setConfirmPassword("");
        return;
      }

      const user = await signIn(email, password);
      onLogin(user);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    "w-full px-4 py-3 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1e3a5f] focus:border-transparent";

  return (
    <div className="min-h-full bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-7">
          <div className="inline-flex items-center gap-2.5">
            <div className="w-10 h-10 bg-[#1e3a5f] rounded-xl flex items-center justify-center shadow-sm">
              <svg
                className="w-5 h-5 text-white"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-11.622 9-11.622z"
                />
              </svg>
            </div>

            <span className="text-xl font-bold text-slate-800 font-display tracking-tight">
              SecureChallan
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-6">
            <h1 className="text-lg font-bold text-slate-900 font-display mb-1">
              {mode === "signup"
                ? "Create your account"
                : mode === "forgot"
                  ? "Reset password"
                  : "Welcome back"}
            </h1>

            <p className="text-sm text-slate-500 mb-6">
              {mode === "signup"
                ? "One account works for every dispute."
                : mode === "forgot"
                  ? "We will send a secure password reset link to your email."
                  : "Sign in to access your SecureChallan dashboard."}
            </p>

            <form onSubmit={submit} className="space-y-4">
              {mode === "signup" && (
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">
                    Full Name
                  </label>

                  <input
                    required
                    autoFocus
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="First and last name"
                    className={inputClass}
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">
                  Email Address
                </label>

                <input
                  required
                  autoFocus={mode !== "signup"}
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@email.com"
                  className={inputClass}
                />
              </div>

              {mode !== "forgot" && (
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">
                    Password
                  </label>

                  <input
                    required
                    minLength={8}
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className={inputClass}
                  />
                </div>
              )}

              {mode === "signup" && (
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">
                    Confirm Password
                  </label>

                  <input
                    required
                    minLength={8}
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Enter password again"
                    className={inputClass}
                  />
                </div>
              )}

              {error && (
                <p className="text-red-600 text-xs bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {error}
                </p>
              )}

              {message && (
                <p className="text-emerald-700 text-xs bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                  {message}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-[#1e3a5f] hover:bg-[#152d4a] disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors"
              >
                {loading
                  ? "Please wait..."
                  : mode === "signup"
                    ? "Create Account"
                    : mode === "forgot"
                      ? "Send Reset Link"
                      : "Sign In"}
              </button>
            </form>

            <div className="mt-5 text-center space-y-2">
              {mode === "login" && (
                <button
                  type="button"
                  onClick={() => changeMode("forgot")}
                  className="block w-full text-xs text-slate-500 hover:text-[#1e3a5f]"
                >
                  Forgot password?
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  changeMode(mode === "signup" ? "login" : "signup")
                }
                className="text-sm text-[#1e3a5f] hover:underline font-medium"
              >
                {mode === "signup"
                  ? "Already have an account? Sign in"
                  : "New to SecureChallan? Create an account"}
              </button>
            </div>
          </div>
        </div>

        <p className="text-center text-xs text-slate-400 mt-4">
          Secure account authentication powered by Supabase.
        </p>
      </div>
    </div>
  );
}
