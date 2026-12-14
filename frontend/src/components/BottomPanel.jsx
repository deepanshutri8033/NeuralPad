import { useEffect, useRef, useState } from "react";
import { Terminal as TerminalIcon, X, Trash2, Copy, Check } from "lucide-react";
import Terminal from "./Terminal";

const STATUS_META = {
    connecting: { label: "Connecting...", dotClass: "bg-amber-400 animate-pulse" },
    connected: { label: "Connected", dotClass: "bg-emerald-400" },
    disconnected: { label: "Disconnected", dotClass: "bg-zinc-500" },
    error: { label: "Offline", dotClass: "bg-rose-400" },
    waiting: { label: "Waiting for session", dotClass: "bg-zinc-500" }
};

const MIN_HEIGHT = 120;
const MAX_HEIGHT = 600;
const DEFAULT_HEIGHT = 240;

function BottomPanel({ projectId, userId, syncSignal = 0, onFsChange, onClose }) {
    const [status, setStatus] = useState("connecting");
    const [clearSignal, setClearSignal] = useState(0);
    const [copySignal, setCopySignal] = useState(0);
    const [copied, setCopied] = useState(false);
    const [height, setHeight] = useState(DEFAULT_HEIGHT);
    const [isResizing, setIsResizing] = useState(false);
    const dragStartRef = useRef({ startY: 0, startHeight: DEFAULT_HEIGHT });

    const statusInfo = STATUS_META[status] || STATUS_META.connecting;

    useEffect(() => {
        if (!isResizing) return;

        const handleMouseMove = (e) => {
            const deltaY = dragStartRef.current.startY - e.clientY;
            const nextHeight = Math.max(
                MIN_HEIGHT,
                Math.min(MAX_HEIGHT, dragStartRef.current.startHeight + deltaY)
            );
            setHeight(nextHeight);
        };

        const handleMouseUp = () => {
            setIsResizing(false);
        };

        window.addEventListener("mousemove", handleMouseMove);
        window.addEventListener("mouseup", handleMouseUp);
        document.body.style.cursor = "row-resize";
        document.body.style.userSelect = "none";

        return () => {
            window.removeEventListener("mousemove", handleMouseMove);
            window.removeEventListener("mouseup", handleMouseUp);
            document.body.style.cursor = "";
            document.body.style.userSelect = "";
        };
    }, [isResizing]);

    const startResize = (e) => {
        e.preventDefault();
        dragStartRef.current = { startY: e.clientY, startHeight: height };
        setIsResizing(true);
    };

    return (
        <section
            style={{ height: `${height}px` }}
            className="relative flex shrink-0 flex-col border-t border-white/[0.08] bg-[#0c0c0e]"
        >
            {/* Top Drag Resize Handle */}
            <div
                onMouseDown={startResize}
                title="Drag to resize terminal"
                className={`group absolute -top-1 left-0 right-0 z-20 flex h-2 cursor-row-resize items-center justify-center ${
                    isResizing ? "bg-sky-500/40" : "hover:bg-sky-500/30"
                } transition-colors`}
            >
                <span className="h-0.5 w-10 rounded-full bg-zinc-600 opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>

            {/* Header */}
            <div className="flex h-8 shrink-0 items-center justify-between border-b border-white/[0.06] bg-[#111113] px-3 select-none">
                <div className="flex items-center gap-2 text-zinc-300">
                    <TerminalIcon size={13} className="text-sky-400" />
                    <span className="font-mono font-semibold tracking-wider text-[11px] text-zinc-200">
                        TERMINAL
                    </span>
                    <span className="flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[10px] text-zinc-400">
                        <span className={`h-1.5 w-1.5 rounded-full ${statusInfo.dotClass}`} />
                        {statusInfo.label}
                    </span>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => {
                            setCopySignal((prev) => prev + 1);
                            setCopied(true);
                            setTimeout(() => setCopied(false), 1500);
                        }}
                        title="Copy selection or terminal logs"
                        className="flex items-center gap-1 rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white transition"
                    >
                        {copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                    </button>

                    <button
                        type="button"
                        onClick={() => setClearSignal((prev) => prev + 1)}
                        title="Clear Terminal"
                        className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white transition"
                    >
                        <Trash2 size={12} />
                    </button>

                    <button
                        type="button"
                        onClick={onClose}
                        title="Close Panel"
                        className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white transition"
                    >
                        <X size={13} />
                    </button>
                </div>
            </div>

            {/* XTerm Body */}
            <div className="min-h-0 flex-1 overflow-hidden">
                <Terminal
                    projectId={projectId}
                    userId={userId}
                    clearSignal={clearSignal}
                    copySignal={copySignal}
                    syncSignal={syncSignal}
                    onStatusChange={setStatus}
                    onFsChange={onFsChange}
                />
            </div>
        </section>
    );
}

export default BottomPanel;
