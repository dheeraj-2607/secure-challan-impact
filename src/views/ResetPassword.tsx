
import { useState } from "react";
import { updatePassword } from "../lib/auth";

interface Props {
  onComplete: () => void;
}

export default function ResetPassword({ onComplete }: Props) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      await updatePassword(password);
      onComplete();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update password."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-full bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        <h1 className="text-lg font-bold text-slate-900 mb-2">
          Create a new password
        </h1>

        <p className="text-sm text-slate-500 mb-6">
          Choose a new password for your SecureChallan account.
        </p>

        <form onSubmit={submit} className="space-y-4">
          <input
            required
            minLength={8}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="New password"
            className="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm"
          />

          <input
            required
            minLength={8}
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Confirm new password"
            className="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm"
          />

          {error && (
            <p className="text-red-600 text-xs bg-red-50 p-3 rounded-lg">
              {error}
            </p>
          )}

          <button
            disabled={loading}
            className="w-full py-3 rounded-xl bg-[#1e3a5f] text-white font-semibold disabled:opacity-60"
          >
            {loading ? "Updating..." : "Update Password"}
          </button>
        </form>
      </div>
    </div>
  );
}
