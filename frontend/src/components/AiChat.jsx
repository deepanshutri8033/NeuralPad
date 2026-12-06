import { useState, useRef, useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
    Sparkles,
    Send,
    X,
    Bot,
    User,
    FilePlus2,
    FilePen,
    FileMinus,
    FolderPlus
} from "lucide-react";

const TOOL_META = {
    file_created: { icon: FilePlus2, color: "text-emerald-400", label: "Created file" },
    file_updated: { icon: FilePen, color: "text-amber-400", label: "Updated file" },
    file_deleted: { icon: FileMinus, color: "text-red-400", label: "Deleted file" },
    folder_created: { icon: FolderPlus, color: "text-sky-400", label: "Created folder" }
};

const MUTATION_EVENTS = new Set(Object.keys(TOOL_META));

function ToolBadge({ toolType, detail }) {
    const meta = TOOL_META[toolType];
    if (!meta) return null;
    const Icon = meta.icon;

    return (
        <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-zinc-300"
        >
            <Icon size={13} className={`shrink-0 ${meta.color}`} />
            <span className="shrink-0 text-zinc-400">{meta.label}</span>
            {detail && (
                <span className="truncate font-mono text-zinc-100">{detail}</span>
            )}
        </motion.div>
    );
}

function AiChat({ onClose, projectId, onFileMutation }) {
    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState("");
    const [thinking, setThinking] = useState(false);
    const [statusText, setStatusText] = useState("VertexAI is thinking...");
    const messagesEndRef = useRef(null);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, thinking, statusText]);

    const onEvent = (toolType, data) => {
        if (MUTATION_EVENTS.has(toolType)) {
            const detail = data?.file?.name || data?.folder?.name || data?.file?._id || "";
            setMessages((prev) => [...prev, { role: "tool", toolType, detail }]);
            onFileMutation?.({ event: toolType, ...data });
            return;
        }

        if (toolType === "message") {
            const content = data?.content;
            if (!content) return;
            setMessages((prev) => {
                const copy = [...prev];
                const last = copy[copy.length - 1];
                if (last?.role === "assistant") {
                    copy[copy.length - 1] = { ...last, text: content };
                } else {
                    copy.push({ role: "assistant", text: content });
                }
                return copy;
            });
        }
    };

    const streamChat = async ({ projectId, message, history = [] }) => {
        try {
            const response = await fetch(`${import.meta.env.VITE_SERVER_URL}/api/ai/chat`, {
                method: "POST",
                credentials: "include",
                headers: {
                    "Content-Type": "application/json",
                    Accept: "text/event-stream"
                },
                body: JSON.stringify({
                    projectId,
                    message,
                    history
                })
            });
            if (!response.ok) {
                let msg = `AI request failed (${response.status})`;
                try {
                    const data = await response.json();
                    msg = data?.message || msg;
                } catch {
                    // Ignore non-JSON error body
                }
                return { response: null, error: msg };
            }
            return { response, error: null };
        } catch (error) {
            console.error("AI stream connection error:", error);
            return {
                response: null,
                error: "AI service is not available. Please check the AI service is running on port 8004."
            };
        }
    };

    const handleSend = async (e) => {
        e?.preventDefault();
        const text = input.trim();
        if (!text || thinking) return;

        const userMsg = { role: "user", text };
        setMessages((prev) => [...prev, userMsg]);
        setInput("");
        setThinking(true);
        setStatusText("VertexAI is thinking...");

        // Build chat history excluding inline tool badges
        const history = messages
            .filter((m) => (m.role === "user" || m.role === "assistant") && m.text)
            .map((m) => ({
                role: m.role,
                content: m.text
            }));

        const { response, error } = await streamChat({
            projectId,
            message: text,
            history
        });

        if (!response || !response.body) {
            setMessages((prev) => [
                ...prev,
                { role: "assistant", text: error || "AI request failed." }
            ]);
            setThinking(false);
            return;
        }

        // Parse SSE stream with line buffering across chunks
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let currentEvent = "message";
        let assistantText = "";
        let streamError = "";

        const processLine = (rawLine) => {
            const line = rawLine.replace(/\r$/, "");
            if (line === "") {
                currentEvent = "message";
                return;
            }
            if (line.startsWith("event:")) {
                currentEvent = line.slice(6).trim();
                return;
            }
            if (!line.startsWith("data:")) {
                return;
            }

            const payloadStr = line.slice(5).trim();
            if (!payloadStr) return;

            try {
                const data = JSON.parse(payloadStr);

                if (currentEvent === "start") {
                    console.log("[AiChat SSE] start:", data);
                    setStatusText("VertexAI is analyzing your project...");
                } else if (currentEvent === "tool_start") {
                    console.log("[AiChat SSE] tool_start:", data);
                    setStatusText(`Running ${data.tool || "tool"}...`);
                } else if (MUTATION_EVENTS.has(currentEvent)) {
                    console.log(`[AiChat SSE] ${currentEvent}:`, data);
                    onEvent(currentEvent, data);
                } else if (currentEvent === "tool_result") {
                    console.log("[AiChat SSE] tool_result:", data);
                } else if (currentEvent === "message" && data.content) {
                    console.log("[AiChat SSE] message:", data);
                    assistantText = data.content;
                    onEvent("message", data);
                } else if (currentEvent === "done") {
                    console.log("[AiChat SSE] done:", data);
                    if (!assistantText && data.message) {
                        assistantText = data.message;
                        onEvent("message", { content: data.message });
                    }
                } else if (currentEvent === "error") {
                    console.error("[AiChat SSE] error:", data);
                    streamError = data.message || "AI request failed";
                }
            } catch (err) {
                console.error("Failed to parse SSE payload:", err);
            }
        };

        try {
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split("\n");
                buffer = lines.pop() ?? "";

                for (const line of lines) {
                    processLine(line);
                }
            }

            if (buffer.trim()) {
                processLine(buffer);
            }
        } catch (err) {
            console.error("SSE read error:", err);
            streamError = streamError || "Connection lost while streaming AI response.";
        }

        if (streamError && !assistantText) {
            setMessages((prev) => [
                ...prev,
                { role: "assistant", text: `Error: ${streamError}` }
            ]);
        } else if (!assistantText) {
            setMessages((prev) => [
                ...prev,
                { role: "assistant", text: "Done." }
            ]);
        }

        setThinking(false);
    };

    return (
        <aside className="flex h-full w-72 lg:w-80 shrink-0 flex-col border-l border-white/[0.08] bg-[#0c0c0e] text-white select-none">
            {/* Header */}
            <div className="flex h-10 shrink-0 items-center justify-between border-b border-white/[0.08] bg-[#111113] px-3">
                <span className="text-xs font-semibold text-white">
                    VertexAI Chat
                </span>

                <button
                    type="button"
                    onClick={onClose}
                    title="Close Chat"
                    className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white transition"
                >
                    <X size={13} />
                </button>
            </div>

            {/* Chat Content */}
            <div className="min-h-0 flex-1 overflow-auto p-4">
                {messages.length === 0 ? (
                    <div className="mt-10 text-center px-4">
                        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.06] bg-white/[0.02] text-zinc-400">
                            <Sparkles size={22} className="text-zinc-600" />
                        </div>

                        <p className="text-sm font-medium text-zinc-400">
                            What do you want to build?
                        </p>

                        <p className="mt-1.5 text-xs text-zinc-600">
                            Ask me to create or modify files.
                        </p>
                    </div>
                ) : (
                    <div className="space-y-3">
                        <AnimatePresence initial={false}>
                            {messages.map((msg, index) => {
                                if (msg.role === "tool") {
                                    return (
                                        <ToolBadge
                                            key={index}
                                            toolType={msg.toolType}
                                            detail={msg.detail}
                                        />
                                    );
                                }

                                return (
                                    <div
                                        key={index}
                                        className={`flex items-start gap-2.5 ${msg.role === "user" ? "flex-row-reverse" : ""}`}
                                    >
                                        <div
                                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${msg.role === "user"
                                                ? "bg-sky-600 text-white"
                                                : "bg-white/10 text-zinc-300"
                                                }`}
                                        >
                                            {msg.role === "user" ? <User size={13} /> : <Bot size={13} />}
                                        </div>

                                        <div
                                            className={`rounded-xl px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap break-words max-w-[85%] ${msg.role === "user"
                                                ? "bg-sky-600/30 border border-sky-500/30 text-white"
                                                : "bg-white/[0.04] border border-white/10 text-zinc-200"
                                                }`}
                                        >
                                            {msg.text}
                                        </div>
                                    </div>
                                );
                            })}
                        </AnimatePresence>

                        {thinking && (
                            <div className="flex items-center gap-2 text-xs text-zinc-500">
                                <Sparkles size={13} className="animate-spin text-sky-400" />
                                <span>{statusText}</span>
                            </div>
                        )}
                        <div ref={messagesEndRef} />
                    </div>
                )}
            </div>

            {/* Bottom Input */}
            <form onSubmit={handleSend} className="p-3 border-t border-white/[0.08] bg-[#111113]">
                <div className="relative flex items-center">
                    <input
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder="Ask AI to build something..."
                        className="w-full rounded-xl border border-white/10 bg-[#19191d] py-2.5 pl-3.5 pr-9 text-xs text-white placeholder-zinc-500 outline-none focus:border-sky-500/60"
                    />
                    <button
                        type="submit"
                        disabled={!input.trim() || thinking}
                        className="absolute right-2 rounded-lg p-1 text-zinc-400 hover:text-white disabled:opacity-40 transition"
                    >
                        <Send size={13} />
                    </button>
                </div>
            </form>
        </aside>
    );
}

export default AiChat;
