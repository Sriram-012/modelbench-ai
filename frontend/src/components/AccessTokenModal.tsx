"use client";

import { AlertTriangle, CheckCircle2, KeyRound, Loader2, Lock, Unlock, X } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/api";

interface AccessTokenModalProps {
  open: boolean;
  isAuthenticated: boolean;
  onClose: () => void;
  onConnected: (token: string) => void;
  onDisconnected: () => void;
}

export function AccessTokenModal({
  open,
  isAuthenticated,
  onClose,
  onConnected,
  onDisconnected,
}: AccessTokenModalProps) {
  const [inputToken, setInputToken] = useState("");
  const [validating, setValidating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputToken.trim();
    if (!trimmed) {
      setError("Enter an access token to connect.");
      return;
    }
    setError(null);
    setValidating(true);
    try {
      await api.verifyAccessToken(trimmed);
      onConnected(trimmed);
      setInputToken("");
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Invalid access token. Please try again."
      );
    } finally {
      setValidating(false);
    }
  };

  const handleDisconnect = () => {
    setError(null);
    setInputToken("");
    onDisconnected();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="access-modal-title"
    >
      <div className="w-full max-w-md rounded-lg border border-zinc-800 bg-[#111114] shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-4 w-4 text-indigo-400" />
            <h2 id="access-modal-title" className="text-sm font-semibold text-zinc-100">
              Execution Access
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleConnect} className="space-y-4 p-5">
          <div className="flex items-center justify-between rounded-md border border-zinc-800 bg-[#09090b] px-3.5 py-2.5 text-xs">
            <span className="text-zinc-400">Current Mode</span>
            {isAuthenticated ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-400">
                <Unlock className="h-3.5 w-3.5" />
                Live Mode (Verified)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-medium text-amber-400">
                <Lock className="h-3.5 w-3.5" />
                Demo Mode (Read-Only)
              </span>
            )}
          </div>

          <p className="text-xs leading-relaxed text-zinc-400">
            Enter your backend <span className="font-mono text-zinc-300">X-Access-Token</span> to
            unlock live multi-model benchmarking. The token is validated against the API and stored
            only in <span className="font-mono text-zinc-300">sessionStorage</span> for this
            browser tab.
          </p>

          <div>
            <label
              htmlFor="access-token-input"
              className="block text-xs font-medium text-zinc-300"
            >
              Access Token
            </label>
            <input
              id="access-token-input"
              type="password"
              autoComplete="off"
              value={inputToken}
              onChange={(e) => {
                setInputToken(e.target.value);
                if (error) setError(null);
              }}
              placeholder={
                isAuthenticated
                  ? "Enter a new token to replace current session"
                  : "Enter X-Access-Token"
              }
              className="mt-1.5 w-full rounded-md border border-zinc-700 bg-[#09090b] px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-md border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {isAuthenticated && !error && (
            <div className="flex items-center gap-2 text-xs text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>Live benchmarking and manual evaluation are unlocked.</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 border-t border-zinc-800 pt-4">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={handleDisconnect}
                className="rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300 transition-colors hover:bg-rose-500/20"
              >
                Disconnect
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
              >
                Stay in Demo Mode
              </button>
            )}

            <button
              type="submit"
              disabled={validating || !inputToken.trim()}
              className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {validating ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Verifying...
                </>
              ) : (
                "Connect"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
