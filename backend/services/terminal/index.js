import express from "express";
import dotenv from "dotenv";
import { connectDb } from "./config/db.js";
import http from "http";
import { Server } from "socket.io";
import os from "os";
import path from "path";
import fsSync from "fs";
import fs from "fs/promises";
import pty from "node-pty";

dotenv.config();
const port = process.env.PORT || 8005;

const app = express();
app.use(express.json());

const fileServiceUrl = process.env.FILE_SERVICE_URL || "http://localhost:8003";
const WORKSPACE_ROOT = path.join(os.tmpdir(), "vertex-ai");
const SHELL = process.platform === "win32" ? "powershell.exe" : "bash";
const MAX_SYNC_FILE_BYTES = 512 * 1024;
const IGNORED_NAMES = new Set([
    "node_modules",
    ".git",
    ".next",
    "dist",
    "build",
    ".cache",
    ".turbo",
    ".DS_Store"
]);

const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: true,
        credentials: true
    }
});

const sessions = new Map();

const send = (socket, data) => {
    if (!socket.connected) {
        return;
    }
    socket.emit("terminal:data", String(data ?? ""));
};

const safeName = (name) => {
    if (!name || name === "." || name === ".." || name.includes("/") || name.includes("\\")) {
        throw new Error(`Invalid file or folder name: ${name}`);
    }
    return name;
};

const workspace = (projectId) => {
    return path.join(WORKSPACE_ROOT, safeName(String(projectId)));
};

const normaliseCols = (cols) => {
    const value = Number(cols);
    if (!Number.isFinite(value)) {
        return 80;
    }
    return Math.max(20, Math.min(Math.floor(value), 500));
};

const normaliseRows = (rows) => {
    const value = Number(rows);
    if (!Number.isFinite(value)) {
        return 30;
    }
    return Math.max(3, Math.min(Math.floor(value), 200));
};

const inferLanguage = (filename) => {
    const ext = path.extname(filename).toLowerCase();
    const map = {
        ".html": "html",
        ".htm": "html",
        ".css": "css",
        ".js": "javascript",
        ".mjs": "javascript",
        ".cjs": "javascript",
        ".jsx": "javascript",
        ".ts": "typescript",
        ".tsx": "typescript",
        ".json": "json",
        ".md": "markdown",
        ".py": "python"
    };
    return map[ext] || "plaintext";
};

const isIgnoredPath = (relPath) => {
    if (!relPath) return false;
    const parts = relPath.split(/[\\/]/);
    return parts.some((part) => IGNORED_NAMES.has(part));
};

const fileApiRequest = async (endpoint, userId, options = {}) => {
    let response;
    try {
        response = await fetch(`${fileServiceUrl}${endpoint}`, {
            ...options,
            headers: {
                "Content-Type": "application/json",
                "x-user-id": String(userId),
                ...(options.headers || {})
            }
        });
    } catch (err) {
        const code = err?.cause?.code || err.message;
        throw new Error(`Cannot reach File Service (${fileServiceUrl}): ${code}`);
    }

    const text = await response.text();
    let data = {};
    try {
        data = text ? JSON.parse(text) : {};
    } catch {
        data = { message: text };
    }

    if (!response.ok) {
        throw new Error(data?.message || `File service returned ${response.status}`);
    }
    return data;
};

const getTree = async (projectId, userId) => {
    const data = await fileApiRequest(`/tree/${projectId}`, userId);
    return Array.isArray(data) ? data : Array.isArray(data?.tree) ? data.tree : [];
};

const writeNodes = async (nodes, directory) => {
    if (!Array.isArray(nodes)) return;
    for (const node of nodes) {
        const name = safeName(node.name);
        const target = path.join(directory, name);
        if (node.type === "folder") {
            await fs.mkdir(target, { recursive: true });
            await writeNodes(node.children || [], target);
            continue;
        }
        if (node.type === "file") {
            await fs.mkdir(path.dirname(target), { recursive: true });
            await fs.writeFile(target, node.content || "", "utf8");
        }
    }
};

const removeStaleLocalNodes = async (dir, root, remotePaths) => {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
        if (IGNORED_NAMES.has(entry.name) || entry.isSymbolicLink()) continue;

        const fullPath = path.join(dir, entry.name);
        const relPath = path.relative(root, fullPath).replace(/\\/g, "/");

        if (!remotePaths.has(relPath)) {
            await fs.rm(fullPath, { recursive: true, force: true });
            continue;
        }

        if (entry.isDirectory()) {
            await removeStaleLocalNodes(fullPath, root, remotePaths);
        }
    }
};

const syncProject = async (projectId, userId) => {
    const tree = await getTree(projectId, userId);
    const root = workspace(projectId);
    await fs.mkdir(root, { recursive: true });
    const remoteMap = flattenRemoteTree(tree);
    if (remoteMap.size > 0) {
        await removeStaleLocalNodes(root, root, new Set(remoteMap.keys()));
    }
    await writeNodes(tree, root);
    return { tree, root };
};

const flattenRemoteTree = (nodes, parentRelPath = "", map = new Map()) => {
    if (!Array.isArray(nodes)) return map;
    for (const node of nodes) {
        const relPath = parentRelPath ? `${parentRelPath}/${node.name}` : node.name;
        map.set(relPath, {
            _id: node._id,
            name: node.name,
            type: node.type,
            content: node.content || "",
            parentRelPath
        });
        if (node.type === "folder" && node.children?.length) {
            flattenRemoteTree(node.children, relPath, map);
        }
    }
    return map;
};

const walkLocalWorkspace = async (dir, root, dirs = [], files = []) => {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
        if (IGNORED_NAMES.has(entry.name) || entry.isSymbolicLink()) continue;

        const fullPath = path.join(dir, entry.name);
        const relPath = path.relative(root, fullPath).replace(/\\/g, "/");
        const parentRelPath = path.dirname(relPath) === "." ? "" : path.dirname(relPath).replace(/\\/g, "/");

        if (entry.isDirectory()) {
            dirs.push({ relPath, name: entry.name, parentRelPath });
            await walkLocalWorkspace(fullPath, root, dirs, files);
        } else if (entry.isFile()) {
            const stat = await fs.stat(fullPath);
            if (stat.size > MAX_SYNC_FILE_BYTES) continue;
            const content = await fs.readFile(fullPath, "utf8");
            files.push({ relPath, name: entry.name, parentRelPath, content });
        }
    }
    return { dirs, files };
};

const syncLocalToFileService = async (projectId, userId, root) => {
    const tree = await getTree(projectId, userId);
    const remoteMap = flattenRemoteTree(tree);
    const { dirs, files } = await walkLocalWorkspace(root, root);

    const localPaths = new Set([
        ...dirs.map((d) => d.relPath),
        ...files.map((f) => f.relPath)
    ]);

    let mutated = false;

    // 1. Create missing folders (parent-first order guaranteed by walkLocalWorkspace)
    for (const dir of dirs) {
        const existing = remoteMap.get(dir.relPath);
        if (!existing) {
            try {
                const parentId = dir.parentRelPath ? remoteMap.get(dir.parentRelPath)?._id || null : null;
                const created = await fileApiRequest("/create-folder", userId, {
                    method: "POST",
                    body: JSON.stringify({ projectId, parentId, name: dir.name })
                });
                remoteMap.set(dir.relPath, {
                    _id: created._id,
                    name: dir.name,
                    type: "folder",
                    content: "",
                    parentRelPath: dir.parentRelPath
                });
                mutated = true;
            } catch (err) {
                console.warn(`Sync folder skipped (${dir.relPath}):`, err.message);
            }
        }
    }

    // 2. Create missing files or update modified files
    for (const file of files) {
        const existing = remoteMap.get(file.relPath);
        if (!existing) {
            try {
                const parentId = file.parentRelPath ? remoteMap.get(file.parentRelPath)?._id || null : null;
                const created = await fileApiRequest("/create-file", userId, {
                    method: "POST",
                    body: JSON.stringify({
                        projectId,
                        parentId,
                        name: file.name,
                        content: file.content,
                        language: inferLanguage(file.name)
                    })
                });
                remoteMap.set(file.relPath, {
                    _id: created._id,
                    name: file.name,
                    type: "file",
                    content: file.content,
                    parentRelPath: file.parentRelPath
                });
                mutated = true;
            } catch (err) {
                console.warn(`Sync file create skipped (${file.relPath}):`, err.message);
            }
        } else if (existing.type === "file" && existing.content !== file.content) {
            try {
                await fileApiRequest(`/update/${existing._id}`, userId, {
                    method: "POST",
                    body: JSON.stringify({ content: file.content })
                });
                mutated = true;
            } catch (err) {
                console.warn(`Sync file update skipped (${file.relPath}):`, err.message);
            }
        }
    }

    // 3. Delete remote nodes removed on disk (top-most first so cascade handles children)
    const deletedPrefixes = [];
    const sortedRemote = [...remoteMap.entries()].sort((a, b) => a[0].length - b[0].length);
    for (const [relPath, node] of sortedRemote) {
        if (localPaths.has(relPath) || isIgnoredPath(relPath)) continue;
        if (deletedPrefixes.some((prefix) => relPath.startsWith(`${prefix}/`))) continue;

        try {
            await fileApiRequest(`/${node._id}`, userId, { method: "DELETE" });
            deletedPrefixes.push(relPath);
            mutated = true;
        } catch (err) {
            console.warn(`Sync delete skipped (${relPath}):`, err.message);
        }
    }

    return mutated;
};

const cleanupSession = (socketId) => {
    const session = sessions.get(socketId);
    if (!session) return;

    if (session.syncTimer) {
        clearTimeout(session.syncTimer);
    }
    if (session.watcher) {
        try {
            session.watcher.close();
        } catch { }
    }
    try {
        session.ptyProcess.kill();
    } catch { }
    sessions.delete(socketId);
};

io.on("connection", (socket) => {
    console.log("Terminal Connected:", socket.id);

    socket.on("terminal:init", async (payload, userIdArg, colsArg = 80, rowsArg = 30) => {
        try {
            const isObjectPayload = payload !== null && typeof payload === "object";
            const rawProjectId = isObjectPayload ? payload.projectId : payload;
            const rawUserId = isObjectPayload ? payload.userId : userIdArg;
            const rawCols = isObjectPayload ? payload.cols : colsArg;
            const rawRows = isObjectPayload ? payload.rows : rowsArg;

            if (!rawProjectId || !rawUserId) {
                throw new Error("projectId and userId are required");
            }

            const projectId = String(rawProjectId);
            const userId = String(rawUserId);

            cleanupSession(socket.id);

            const cols = normaliseCols(rawCols);
            const rows = normaliseRows(rawRows);

            const { root } = await syncProject(projectId, userId);

            const ptyProcess = pty.spawn(SHELL, [], {
                name: "xterm-256color",
                cols,
                rows,
                cwd: root,
                env: {
                    ...process.env,
                    FORCE_COLOR: "1"
                }
            });

            const session = {
                projectId,
                userId,
                cwd: root,
                ptyProcess,
                watcher: null,
                syncTimer: null,
                syncing: false,
                resyncPending: false,
                suppressWatch: false
            };

            const runSync = async () => {
                if (session.suppressWatch) return;
                if (session.syncing) {
                    session.resyncPending = true;
                    return;
                }
                session.syncing = true;
                try {
                    const mutated = await syncLocalToFileService(projectId, userId, root);
                    if (mutated && socket.connected) {
                        socket.emit("terminal:fs_changed");
                    }
                } catch (err) {
                    console.error("Terminal workspace sync error:", err.message);
                } finally {
                    session.syncing = false;
                    if (session.resyncPending) {
                        session.resyncPending = false;
                        runSync();
                    }
                }
            };

            try {
                session.watcher = fsSync.watch(root, { recursive: true }, (_eventType, filename) => {
                    if (session.suppressWatch) return;
                    if (filename && isIgnoredPath(String(filename))) return;
                    if (session.syncTimer) {
                        clearTimeout(session.syncTimer);
                    }
                    session.syncTimer = setTimeout(runSync, 350);
                });
            } catch (watchErr) {
                console.warn("Recursive fs.watch unavailable:", watchErr.message);
            }

            ptyProcess.onData((data) => {
                send(socket, data);
            });

            ptyProcess.onExit(({ exitCode }) => {
                send(socket, `\r\n\x1b[90m[shell exited: ${exitCode}]\x1b[0m\r\n`);
                const current = sessions.get(socket.id);
                if (current?.ptyProcess === ptyProcess) {
                    cleanupSession(socket.id);
                }
            });

            sessions.set(socket.id, session);
            socket.emit("terminal:ready", { cols, rows, cwd: root });
        } catch (error) {
            console.error("Terminal init error:", error);
            send(socket, `\r\n\x1b[31m${error.message}\x1b[0m\r\n`);
            socket.emit("terminal:error", { message: error.message });
        }
    });

    socket.on("terminal:sync", async () => {
        const session = sessions.get(socket.id);
        if (!session) return;
        session.suppressWatch = true;
        if (session.syncTimer) {
            clearTimeout(session.syncTimer);
            session.syncTimer = null;
        }
        try {
            await syncProject(session.projectId, session.userId);
        } catch (err) {
            console.error("Terminal pull sync error:", err.message);
        } finally {
            setTimeout(() => {
                session.suppressWatch = false;
            }, 250);
        }
    });

    socket.on("terminal:write", (data) => {
        const session = sessions.get(socket.id);
        if (!session) return;
        session.ptyProcess.write(String(data ?? ""));
    });

    socket.on("terminal:resize", (payload = {}) => {
        const session = sessions.get(socket.id);
        if (!session) return;
        const rawCols = Number(payload?.cols);
        const rawRows = Number(payload?.rows);

        if (!Number.isFinite(rawCols) || !Number.isFinite(rawRows)) {
            return;
        }

        const cols = normaliseCols(rawCols);
        const rows = normaliseRows(rawRows);
        session.ptyProcess.resize(cols, rows);
    });

    socket.on("disconnect", () => {
        console.log("Terminal Disconnected:", socket.id);
        cleanupSession(socket.id);
    });
});

app.get("/health", (req, res) => {
    return res.json({
        success: true,
        service: "terminal"
    });
});

const startServer = async () => {
    try {
        if (process.env.MONGODB_URI) {
            await connectDb();
        }

        server.listen(port, () => {
            console.log(`Terminal Service started at ${port}`);
        });
    } catch (error) {
        console.error("Terminal Service failed to start:", error);
        process.exit(1);
    }
};

startServer();
