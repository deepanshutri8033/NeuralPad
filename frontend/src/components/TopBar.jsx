import React from "react";
import { useSelector } from "react-redux";
import { Folder, Code2, Eye, Sparkles } from "lucide-react";

function TopBar({ viewMode = "editor", setViewMode, onToggleAi, isAiOpen }) {
    const { currentProject } = useSelector((state) => state.project);

    return (
        <header className="flex h-12 w-full min-w-0 shrink-0 items-center justify-between border-b border-white/[0.08] bg-[#111113] px-4 text-white">
            {/* Left: Brand & Project Name */}
            <div className="flex min-w-0 items-center gap-3">
                <span className="text-base font-bold tracking-tight text-white select-none">
                    VertexAI
                </span>

                <div className="flex min-w-0 items-center gap-2 text-xs font-medium text-zinc-300">
                    <Folder size={15} className="shrink-0 text-amber-400 fill-amber-400/20" />
                    <span className="truncate max-w-[200px] sm:max-w-xs font-normal text-zinc-200">
                        {currentProject?.name || "food delivery website"}
                    </span>
                </div>
            </div>

            {/* Center / Right: Mode Switcher & Toggles */}
            <div className="flex items-center gap-3">
                {/* Segmented Pill: Editor / Preview */}
                <div className="flex items-center rounded-lg border border-white/10 bg-[#18181b] p-0.5 shadow-inner">
                    <button
                        type="button"
                        onClick={() => setViewMode("editor")}
                        className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition ${
                            viewMode === "editor"
                                ? "bg-[#27272a] text-white shadow"
                                : "text-zinc-400 hover:text-white"
                        }`}
                    >
                        <Code2 size={13} />
                        <span>Editor</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setViewMode("preview")}
                        className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition ${
                            viewMode === "preview"
                                ? "bg-[#27272a] text-white shadow"
                                : "text-zinc-400 hover:text-white"
                        }`}
                    >
                        <Eye size={13} />
                        <span>Preview</span>
                    </button>
                </div>

                {/* Right Action: AI Chat Toggle */}
                <button
                    type="button"
                    onClick={onToggleAi}
                    title="Toggle VertexAI Chat"
                    className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                        isAiOpen
                            ? "border-sky-500/50 bg-sky-500/10 text-sky-400"
                            : "border-white/10 text-zinc-400 hover:bg-white/[0.06] hover:text-white"
                    }`}
                >
                    <Code2 size={15} />
                </button>
            </div>
        </header>
    );
}

export default TopBar;