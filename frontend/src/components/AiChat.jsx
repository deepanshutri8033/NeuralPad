import React, { useState, useRef, useEffect } from "react";
import { Sparkles, Send, X, Bot, User } from "lucide-react";

function AiChat({ onClose, projectId }) {
    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState("");
    const [thinking, setThinking] = useState(false);
    const messagesEndRef = useRef(null);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, thinking]);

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
                let msg = "AI request failed";
                try {
                    const data = await response.json();
                    msg = data?.message || msg;
                } catch { }
                throw new Error(msg);
            }
            return response;
        } catch (error) {
            console.log(error);
            return null;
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

        // Build history from current messages for the API
        const history = messages.map((m) => ({
            role: m.role,
            content: m.text
        }));

        const response = await streamChat({
            projectId,
            message: text,
            history
        });

        if (!response || !response.body) {
            // Fallback if AI service is not running
            setMessages((prev) => [
                ...prev,
                { role: "assistant", text: "AI service is not available. Please check the AI service is running on port 8004." }
            ]);
            setThinking(false);
            return;
        }

        // Parse SSE stream
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let assistantText = "";

        try {
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                const chunk = decoder.decode(value, { stream: true });
                const lines = chunk.split("\n");

                for (const line of lines) {
                    if (line.startsWith("data: ")) {
                        try {
                            const data = JSON.parse(line.slice(6));
                            if (data.content) {
                                assistantText = data.content;
                            }
                            if (data.message && !data.content) {
                                assistantText = assistantText || data.message;
                            }
                        } catch { }
                    }
                }
            }
        } catch (err) {
            console.error("SSE read error:", err);
        }

        if (assistantText) {
            setMessages((prev) => [
                ...prev,
                { role: "assistant", text: assistantText }
            ]);
        } else {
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
                    <div className="flex h-full flex-col items-center justify-center text-center px-4">
                        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/[0.04] text-zinc-400 shadow-inner">
                            <Sparkles size={24} className="text-zinc-300" />
                        </div>

                        <h3 className="text-sm font-semibold text-white">
                            What do you want to build?
                        </h3>

                        <p className="mt-1.5 text-xs text-zinc-500 leading-relaxed max-w-[200px]">
                            Ask me to create or modify files.
                        </p>
                    </div>
                ) : (
                    <div className="space-y-3">
                        {messages.map((msg, index) => (
                            <div
                                key={index}
                                className={`flex items-start gap-2.5 ${msg.role === "user" ? "flex-row-reverse" : ""
                                    }`}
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
                                    className={`rounded-xl px-3 py-2 text-xs leading-relaxed max-w-[85%] ${msg.role === "user"
                                        ? "bg-sky-600/30 border border-sky-500/30 text-white"
                                        : "bg-white/[0.04] border border-white/10 text-zinc-200"
                                        }`}
                                >
                                    {msg.text}
                                </div>
                            </div>
                        ))}

                        {thinking && (
                            <div className="flex items-center gap-2 text-xs text-zinc-500">
                                <Sparkles size={13} className="animate-spin text-sky-400" />
                                <span>VertexAI is thinking...</span>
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
                        disabled={!input.trim()}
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
