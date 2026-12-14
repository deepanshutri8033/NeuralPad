import { useEffect, useRef } from "react";
import { Terminal as XTerminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import { io } from "socket.io-client";

const TERMINAL_URL = import.meta.env.VITE_TERMINAL_SERVICE_URL || "http://localhost:8005";

function Terminal({ projectId, userId, clearSignal = 0, copySignal = 0, syncSignal = 0, onStatusChange, onFsChange }) {
    const containerRef = useRef(null);
    const terminalRef = useRef(null);
    const socketRef = useRef(null);
    const onStatusChangeRef = useRef(onStatusChange);
    const onFsChangeRef = useRef(onFsChange);

    useEffect(() => {
        onStatusChangeRef.current = onStatusChange;
    }, [onStatusChange]);

    useEffect(() => {
        onFsChangeRef.current = onFsChange;
    }, [onFsChange]);

    useEffect(() => {
        if (clearSignal > 0 && terminalRef.current) {
            terminalRef.current.clear();
        }
    }, [clearSignal]);

    useEffect(() => {
        if (copySignal <= 0 || !terminalRef.current) return;
        const term = terminalRef.current;
        let text = term.getSelection();
        if (!text) {
            const buffer = term.buffer.active;
            const lines = [];
            for (let i = 0; i < buffer.length; i++) {
                const line = buffer.getLine(i);
                if (line) lines.push(line.translateToString(true));
            }
            text = lines.join("\n").trimEnd();
        }
        if (text) {
            navigator.clipboard?.writeText(text).catch(() => {});
        }
    }, [copySignal]);

    useEffect(() => {
        if (syncSignal > 0 && socketRef.current?.connected) {
            socketRef.current.emit("terminal:sync");
        }
    }, [syncSignal]);

    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        if (!projectId || !userId) {
            onStatusChangeRef.current?.("waiting");
            return;
        }

        onStatusChangeRef.current?.("connecting");

        const terminal = new XTerminal({
            cursorBlink: true,
            cursorStyle: "block",
            fontSize: 13,
            fontFamily: "Menlo, Monaco, Consolas, 'Courier New', monospace",
            scrollback: 5000,
            theme: {
                background: "#0c0c0e",
                foreground: "#e4e4e7",
                cursor: "#38bdf8",
                cursorAccent: "#0c0c0e",
                selectionBackground: "rgba(56, 189, 248, 0.25)",
                black: "#18181b",
                red: "#f87171",
                green: "#4ade80",
                yellow: "#facc15",
                blue: "#60a5fa",
                magenta: "#c084fc",
                cyan: "#22d3ee",
                white: "#e4e4e7"
            }
        });

        const fitAddon = new FitAddon();
        terminal.loadAddon(fitAddon);
        terminal.open(container);
        fitAddon.fit();
        terminalRef.current = terminal;

        terminal.attachCustomKeyEventHandler((event) => {
            if (event.type !== "keydown") return true;
            const isCopy =
                (event.ctrlKey || event.metaKey) &&
                event.key.toLowerCase() === "c" &&
                (event.shiftKey || terminal.hasSelection());

            if (isCopy) {
                const selected = terminal.getSelection();
                if (selected) {
                    navigator.clipboard?.writeText(selected).catch(() => {});
                    terminal.clearSelection();
                }
                return false;
            }

            if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === "v") {
                navigator.clipboard?.readText().then((text) => {
                    if (text) terminal.paste(text);
                }).catch(() => {});
                return false;
            }

            return true;
        });

        const handleContextMenu = (e) => {
            if (terminal.hasSelection()) {
                e.preventDefault();
                navigator.clipboard?.writeText(terminal.getSelection()).catch(() => {});
                terminal.clearSelection();
            }
        };
        container.addEventListener("contextmenu", handleContextMenu);

        const socket = io(TERMINAL_URL, {
            withCredentials: true,
            transports: ["websocket", "polling"]
        });
        socketRef.current = socket;

        const handleResize = () => {
            try {
                fitAddon.fit();
                if (socket.connected) {
                    socket.emit("terminal:resize", {
                        cols: terminal.cols,
                        rows: terminal.rows
                    });
                }
            } catch {
                // Ignore resize errors when container is hidden or unmounting
            }
        };

        const resizeObserver = new ResizeObserver(() => {
            handleResize();
        });
        resizeObserver.observe(container);
        window.addEventListener("resize", handleResize);

        const dataDisposable = terminal.onData((data) => {
            if (socket.connected) {
                socket.emit("terminal:write", data);
            }
        });

        socket.on("connect", () => {
            socket.emit("terminal:init", {
                projectId,
                userId,
                cols: terminal.cols,
                rows: terminal.rows
            });
        });

        socket.on("terminal:ready", () => {
            onStatusChangeRef.current?.("connected");
            handleResize();
            terminal.focus();
        });

        socket.on("terminal:data", (data) => {
            terminal.write(data);
        });

        socket.on("terminal:error", () => {
            onStatusChangeRef.current?.("error");
        });

        socket.on("terminal:fs_changed", () => {
            onFsChangeRef.current?.();
        });

        socket.on("connect_error", (err) => {
            onStatusChangeRef.current?.("error");
            terminal.writeln(`\r\n\x1b[31m[Terminal connection error: ${err.message}]\x1b[0m`);
        });

        socket.on("disconnect", () => {
            onStatusChangeRef.current?.("disconnected");
        });

        return () => {
            container.removeEventListener("contextmenu", handleContextMenu);
            resizeObserver.disconnect();
            window.removeEventListener("resize", handleResize);
            dataDisposable.dispose();
            socket.disconnect();
            socketRef.current = null;
            terminal.dispose();
            terminalRef.current = null;
        };
    }, [projectId, userId]);

    return (
        <div
            ref={containerRef}
            className="h-full w-full overflow-hidden bg-[#0c0c0e] p-2"
        />
    );
}

export default Terminal;
