"use client";

import {
  Activity,
  BarChart3,
  Clock,
  Layers,
  Lock,
  Menu,
  Server,
  Unlock,
  X,
} from "lucide-react";
import { useState } from "react";

export type NavTab = "overview" | "benchmark" | "history" | "providers";

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  liveProtected: boolean;
  isAuthenticated: boolean;
  onOpenAuthModal: () => void;
  dailyUsed?: number;
  dailyLimit?: number;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof BarChart3 }[] = [
  { id: "overview", label: "Overview", icon: BarChart3 },
  { id: "benchmark", label: "Benchmark Workspace", icon: Layers },
  { id: "history", label: "Benchmark History", icon: Clock },
  { id: "providers", label: "Provider Health", icon: Server },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  liveProtected,
  isAuthenticated,
  onOpenAuthModal,
  dailyUsed,
  dailyLimit,
}: SidebarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-center gap-3 border-b border-zinc-800/80 px-5 py-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-md border border-indigo-500/30 bg-indigo-500/10 text-indigo-400">
            <Activity className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-semibold tracking-tight text-zinc-100">
              ModelBench AI
            </div>
            <div className="text-[11px] text-zinc-500">
              Evaluation &amp; Benchmarking
            </div>
          </div>
        </div>

        <nav className="space-y-1 px-3 py-4" aria-label="Primary Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  setMobileOpen(false);
                }}
                className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm transition-colors ${
                  active
                    ? "bg-zinc-800/90 font-medium text-zinc-100"
                    : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? "text-indigo-400" : "text-zinc-500"}`} />
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 border-t border-zinc-800/80 p-4 text-xs">
        <button
          type="button"
          onClick={() => {
            if (liveProtected) {
              onOpenAuthModal();
              setMobileOpen(false);
            }
          }}
          disabled={!liveProtected}
          className={`w-full rounded-md border border-zinc-800 bg-[#111114] p-3 text-left transition-colors ${
            liveProtected ? "cursor-pointer hover:border-zinc-700 hover:bg-zinc-900" : "cursor-default"
          }`}
        >
          <div className="flex items-center justify-between text-zinc-400">
            <span>Execution Access</span>
            {liveProtected ? (
              isAuthenticated ? (
                <span className="inline-flex items-center gap-1 text-emerald-400">
                  <Unlock className="h-3 w-3" /> Live Mode
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-amber-400">
                  <Lock className="h-3 w-3" /> Demo Mode
                </span>
              )
            ) : (
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <Unlock className="h-3 w-3" /> Live Mode
              </span>
            )}
          </div>
          {liveProtected && (
            <div className="mt-1 text-[11px] text-zinc-500">
              {isAuthenticated ? "Click to manage or disconnect" : "Click to enter access token"}
            </div>
          )}
          {typeof dailyUsed === "number" && typeof dailyLimit === "number" && (
            <div className="mt-2.5">
              <div className="flex justify-between text-[11px] text-zinc-500">
                <span>Daily Provider Calls</span>
                <span className="font-mono tabular-nums text-zinc-300">
                  {dailyUsed}/{dailyLimit}
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full bg-indigo-500 transition-all"
                  style={{
                    width: `${Math.min(100, Math.round((dailyUsed / Math.max(1, dailyLimit)) * 100))}%`,
                  }}
                />
              </div>
            </div>
          )}
        </button>
        <div className="text-[11px] leading-relaxed text-zinc-500">
          Free-tier Cloudflare Workers AI + Gemini multimodal evaluation. Paid providers disabled.
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Header */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-zinc-800 bg-[#09090b]/95 px-4 py-3 backdrop-blur md:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded border border-indigo-500/30 bg-indigo-500/10 text-indigo-400">
            <Activity className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold text-zinc-100">ModelBench AI</span>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(!mobileOpen)}
          className="rounded-md border border-zinc-800 p-1.5 text-zinc-400 hover:text-zinc-100"
          aria-label="Toggle Navigation"
        >
          {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div className="w-64 border-r border-zinc-800 bg-[#09090b]">{navContent}</div>
          <button
            type="button"
            aria-label="Close Navigation"
            onClick={() => setMobileOpen(false)}
            className="flex-1 bg-black/60"
          />
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-zinc-800/80 bg-[#09090b] md:block">
        <div className="sticky top-0 h-screen">{navContent}</div>
      </aside>
    </>
  );
}
