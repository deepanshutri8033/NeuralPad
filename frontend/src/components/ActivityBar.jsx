import React from "react";
import { Files, Bot, Terminal, Settings } from "lucide-react";

function ActivityBar({ activePanel, setActivePanel, showTerminal, setShowTerminal, showAi, setShowAi }) {
    return (
        <aside className="flex w-12 shrink-0 flex-col items-center justify-between border-r border-white/[0.08] bg-[#111113] py-3 select-none">
            {/* Top Icons */}
            <div className="flex w-full flex-col items-center gap-3">
                {/* 1. Explorer Toggle */}
                <button
                    type="button"
                    title="Explorer"
                    aria-label="Explorer"
                    onClick={() => setActivePanel(activePanel === "explorer" ? null : "explorer")}
                    className={`relative flex h-9 w-9 items-center justify-center rounded-lg transition ${
                        activePanel === "explorer"
                            ? "bg-sky-500/10 text-sky-400 ring-1 ring-sky-500/50"
                            : "text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-300"
                    }`}
                >
                    <Files size={19} />
                    {activePanel === "explorer" && (
                        <span className="absolute -left-1.5 top-1/2 h-4 w-1 -translate-y-1/2 rounded-r-full bg-sky-400" />
                    )}
                </button>

                {/* 2. AI Chatbot Toggle */}
                <button
                    type="button"
                    title="VertexAI Chat"
                    aria-label="VertexAI Chat"
                    onClick={() => setShowAi(!showAi)}
                    className={`relative flex h-9 w-9 items-center justify-center rounded-lg transition ${
                        showAi
                            ? "bg-sky-500/10 text-sky-400 ring-1 ring-sky-500/50"
                            : "text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-300"
                    }`}
                >
                    <Bot size={19} />
                    {showAi && (
                        <span className="absolute -left-1.5 top-1/2 h-4 w-1 -translate-y-1/2 rounded-r-full bg-sky-400" />
                    )}
                </button>

                {/* 3. Terminal Toggle */}
                <button
                    type="button"
                    title="Terminal"
                    aria-label="Terminal"
                    onClick={() => setShowTerminal(!showTerminal)}
                    className={`relative flex h-9 w-9 items-center justify-center rounded-lg transition ${
                        showTerminal
                            ? "bg-sky-500/10 text-sky-400 ring-1 ring-sky-500/50"
                            : "text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-300"
                    }`}
                >
                    <Terminal size={19} />
                    {showTerminal && (
                        <span className="absolute -left-1.5 top-1/2 h-4 w-1 -translate-y-1/2 rounded-r-full bg-sky-400" />
                    )}
                </button>
            </div>

            {/* Bottom: Settings */}
            <div className="flex w-full flex-col items-center">
                <button
                    type="button"
                    title="Settings"
                    aria-label="Settings"
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-white/[0.05] hover:text-zinc-300"
                >
                    <Settings size={18} />
                </button>
            </div>
        </aside>
    );
}

export default ActivityBar;