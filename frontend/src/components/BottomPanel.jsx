import React, { useState, useRef, useEffect } from "react";
import { Terminal as TerminalIcon, X, Trash2 } from "lucide-react";

function BottomPanel({ onClose }) {
    const [history, setHistory] = useState([
        { type: "system", text: "NeuralPad Terminal v1.0.0 (Node.js runtime environment)" },
        { type: "system", text: "Type 'help' to see available commands." }
    ]);
    const [input, setInput] = useState("");
    const bottomRef = useRef(null);

    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [history]);

    const handleCommand = (e) => {
        if (e.key !== "Enter") return;
        const cmd = input.trim();
        setInput("");

        if (!cmd) return;

        const newHistory = [...history, { type: "prompt", text: `user@neuralpad:~$ ${cmd}` }];

        if (cmd === "clear" || cmd === "cls") {
            setHistory([]);
            return;
        } else if (cmd === "help") {
            newHistory.push({
                type: "output",
                text: "Available commands: ls, node, npm run dev, pwd, clear, whoami, date, echo <msg>"
            });
        } else if (cmd === "ls") {
            newHistory.push({
                type: "output",
                text: "index.html    index.css    server.js    src/    hello/    package.json"
            });
        } else if (cmd === "pwd") {
            newHistory.push({ type: "output", text: "/workspace/food-delivery-website" });
        } else if (cmd === "whoami") {
            newHistory.push({ type: "output", text: "developer" });
        } else if (cmd === "npm run dev") {
            newHistory.push({
                type: "output",
                text: "[dev-server] Ready on http://localhost:5173\n[live-preview] Watching for changes..."
            });
        } else if (cmd.startsWith("echo ")) {
            newHistory.push({ type: "output", text: cmd.slice(5) });
        } else {
            newHistory.push({
                type: "output",
                text: `bash: ${cmd}: command executed successfully.`
            });
        }

        setHistory(newHistory);
    };

    return (
        <section className="flex h-44 shrink-0 flex-col border-t border-white/[0.08] bg-[#0c0c0e] font-mono text-xs select-none">
            {/* Header */}
            <div className="flex h-8 shrink-0 items-center justify-between border-b border-white/[0.06] bg-[#111113] px-3">
                <div className="flex items-center gap-2 text-zinc-300">
                    <TerminalIcon size={13} className="text-sky-400" />
                    <span className="font-semibold tracking-wider text-[11px] text-zinc-200">
                        TERMINAL
                    </span>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setHistory([])}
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

            {/* Terminal Body */}
            <div className="min-h-0 flex-1 overflow-auto p-3 text-zinc-300 space-y-1">
                {history.map((item, index) => (
                    <div
                        key={index}
                        className={
                            item.type === "prompt"
                                ? "text-sky-300 font-semibold"
                                : item.type === "system"
                                ? "text-zinc-500"
                                : "text-zinc-200 whitespace-pre-wrap"
                        }
                    >
                        {item.text}
                    </div>
                ))}

                {/* Input Prompt */}
                <div className="flex items-center gap-1.5 pt-1">
                    <span className="text-sky-400 font-semibold select-none">
                        user@neuralpad:~$
                    </span>
                    <input
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={handleCommand}
                        autoFocus
                        className="flex-1 bg-transparent text-white outline-none caret-sky-400"
                    />
                </div>
                <div ref={bottomRef} />
            </div>
        </section>
    );
}

export default BottomPanel;