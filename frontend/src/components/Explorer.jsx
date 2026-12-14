import { useCallback, useEffect, useState } from "react";
import { ChevronDown, ChevronRight, Folder as FolderIcon, RefreshCw, FilePlus, FolderPlus, Trash2, AlertTriangle } from "lucide-react";
import { getTree, createFolder, createFile, deleteFile } from "../features/file";
import FileBadge from "./FileBadge";

function Explorer({ projectId, selectedFile, onSelectFile, onDeleteFile, onTreeChange, refreshKey = 0 }) {
    const [tree, setTree] = useState([]);
    const [loading, setLoading] = useState(false);
    const [expanded, setExpanded] = useState({});

    // Creation states: { parentId: null (for root) or folder._id, type: "file" | "folder" }
    const [creationState, setCreationState] = useState(null);
    const [newItemName, setNewItemName] = useState("");

    // Delete confirmation state: { id, name, type }
    const [itemToDelete, setItemToDelete] = useState(null);
    const [deleting, setDeleting] = useState(false);

    const loadTree = useCallback(async () => {
        if (!projectId) return;
        setLoading(true);
        try {
            const data = await getTree(projectId);
            if (Array.isArray(data)) {
                setTree(data);
            } else if (Array.isArray(data?.tree)) {
                setTree(data.tree);
            } else {
                setTree([]);
            }
        } catch (error) {
            console.error("Load tree error:", error);
        } finally {
            setLoading(false);
        }
    }, [projectId]);

    useEffect(() => {
        let cancelled = false;
        const fetchTree = async () => {
            if (!projectId) return;
            try {
                const data = await getTree(projectId);
                if (cancelled) return;
                if (Array.isArray(data)) {
                    setTree(data);
                } else if (Array.isArray(data?.tree)) {
                    setTree(data.tree);
                } else {
                    setTree([]);
                }
            } catch (error) {
                console.error("Load tree error:", error);
            }
        };
        fetchTree();
        return () => {
            cancelled = true;
        };
    }, [projectId, refreshKey]);

    const toggleFolder = (id) => {
        setExpanded((prev) => ({
            ...prev,
            [id]: !prev[id]
        }));
    };

    const handleCreateSubmit = async (e) => {
        e.preventDefault();
        const trimmed = newItemName.trim();
        if (!trimmed || !creationState) {
            setCreationState(null);
            setNewItemName("");
            return;
        }

        const { parentId, type } = creationState;

        try {
            if (type === "folder") {
                await createFolder({
                    projectId,
                    name: trimmed,
                    parentId
                });
                if (parentId) {
                    setExpanded((prev) => ({ ...prev, [parentId]: true }));
                }
            } else {
                const ext = trimmed.split(".").pop().toLowerCase();
                const langMap = {
                    html: "html",
                    htm: "html",
                    css: "css",
                    js: "javascript",
                    jsx: "javascript",
                    ts: "typescript",
                    tsx: "typescript",
                    json: "json"
                };

                let initialContent = "";
                if (ext === "html") {
                    initialContent = "<!DOCTYPE html>\n<html>\n<head>\n  <title>New Page</title>\n</head>\n<body>\n  <h1>Hello World</h1>\n</body>\n</html>";
                } else if (ext === "css") {
                    initialContent = "/* Stylesheet */\nbody {\n  margin: 0;\n}";
                } else if (ext === "js") {
                    initialContent = "// JavaScript file\nconsole.log('Hello');";
                }

                const newFile = await createFile({
                    projectId,
                    name: trimmed,
                    parentId,
                    language: langMap[ext] || "plaintext",
                    content: initialContent
                });

                if (newFile?._id) {
                    onSelectFile(newFile);
                }

                if (parentId) {
                    setExpanded((prev) => ({ ...prev, [parentId]: true }));
                }
            }
        } catch (err) {
            console.error("Create item error:", err);
        } finally {
            setCreationState(null);
            setNewItemName("");
            await loadTree();
            onTreeChange?.();
        }
    };

    const confirmDelete = async () => {
        if (!itemToDelete) return;
        setDeleting(true);

        try {
            await deleteFile(itemToDelete._id);
            if (onDeleteFile) {
                onDeleteFile(itemToDelete._id);
            }
            await loadTree();
            onTreeChange?.();
        } catch (error) {
            console.error("Delete error:", error);
        } finally {
            setDeleting(false);
            setItemToDelete(null);
        }
    };

    const renderNodes = (nodes, depth = 0) =>
        nodes.map((node) => {
            const isFolder = node.type === "folder";
            const isOpen = Boolean(expanded[node._id]);
            const isSelected = selectedFile?._id === node._id;

            return (
                <div key={node._id} className="select-none">
                    <div
                        style={{ paddingLeft: `${8 + depth * 14}px` }}
                        className={`group flex w-full min-w-0 items-center justify-between py-1.5 pr-2 transition ${
                            isSelected
                                ? "bg-sky-500/15 text-sky-300 font-medium"
                                : "text-zinc-300 hover:bg-white/[0.04] hover:text-white"
                        }`}
                    >
                        <button
                            type="button"
                            onClick={() => {
                                if (isFolder) {
                                    toggleFolder(node._id);
                                } else {
                                    onSelectFile(node);
                                }
                            }}
                            className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs"
                        >
                            {isFolder ? (
                                <>
                                    {isOpen ? (
                                        <ChevronDown size={14} className="shrink-0 text-zinc-500" />
                                    ) : (
                                        <ChevronRight size={14} className="shrink-0 text-zinc-500" />
                                    )}
                                    <FolderIcon size={14} className="shrink-0 text-sky-400 fill-sky-400/20" />
                                </>
                            ) : (
                                <>
                                    <span className="w-3.5 shrink-0" />
                                    <FileBadge fileName={node.name} size="sm" />
                                </>
                            )}

                            <span className="truncate">{node.name}</span>
                        </button>

                        {/* Action Buttons on hover */}
                        <div className="flex shrink-0 items-center gap-0.5 opacity-0 group-hover:opacity-100 transition">
                            {isFolder && (
                                <>
                                    <button
                                        type="button"
                                        title="New File Inside"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setExpanded((prev) => ({ ...prev, [node._id]: true }));
                                            setCreationState({ parentId: node._id, type: "file" });
                                            setNewItemName("");
                                        }}
                                        className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
                                    >
                                        <FilePlus size={12} />
                                    </button>
                                    <button
                                        type="button"
                                        title="New Folder Inside"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setExpanded((prev) => ({ ...prev, [node._id]: true }));
                                            setCreationState({ parentId: node._id, type: "folder" });
                                            setNewItemName("");
                                        }}
                                        className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
                                    >
                                        <FolderPlus size={12} />
                                    </button>
                                </>
                            )}

                            {/* Delete Option (For both file and folder) */}
                            <button
                                type="button"
                                title={isFolder ? "Delete Folder" : "Delete File"}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setItemToDelete(node);
                                }}
                                className="rounded p-1 text-zinc-500 hover:bg-red-500/10 hover:text-red-400 transition"
                            >
                                <Trash2 size={12} />
                            </button>
                        </div>
                    </div>

                    {/* Inline creation input inside this folder */}
                    {isFolder && isOpen && creationState?.parentId === node._id && (
                        <form
                            onSubmit={handleCreateSubmit}
                            style={{ paddingLeft: `${24 + depth * 14}px` }}
                            className="py-1 pr-3"
                        >
                            <input
                                autoFocus
                                value={newItemName}
                                onChange={(e) => setNewItemName(e.target.value)}
                                onBlur={() => setCreationState(null)}
                                onKeyDown={(e) => e.key === "Escape" && setCreationState(null)}
                                placeholder={
                                    creationState.type === "file"
                                        ? "file.js, style.css..."
                                        : "folder-name..."
                                }
                                className="w-full rounded border border-sky-500/60 bg-[#1e1e24] px-2 py-1 text-xs text-white outline-none"
                            />
                        </form>
                    )}

                    {isFolder && isOpen && node.children?.length > 0 && (
                        <div>{renderNodes(node.children, depth + 1)}</div>
                    )}
                </div>
            );
        });

    return (
        <aside className="relative flex h-full w-full min-w-0 flex-col bg-[#111113] border-r border-white/[0.08] select-none">
            {/* Header */}
            <div className="flex h-10 shrink-0 items-center justify-between border-b border-white/[0.06] px-3">
                <span className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
                    EXPLORER
                </span>

                <div className="flex items-center gap-1">
                    <button
                        type="button"
                        title="New Root File"
                        onClick={() => {
                            setCreationState({ parentId: null, type: "file" });
                            setNewItemName("");
                        }}
                        className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white transition"
                    >
                        <FilePlus size={13} />
                    </button>

                    <button
                        type="button"
                        title="New Root Folder"
                        onClick={() => {
                            setCreationState({ parentId: null, type: "folder" });
                            setNewItemName("");
                        }}
                        className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white transition"
                    >
                        <FolderPlus size={13} />
                    </button>

                    <button
                        type="button"
                        title="Refresh"
                        onClick={loadTree}
                        className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white transition"
                    >
                        <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
                    </button>
                </div>
            </div>

            {/* Tree Container */}
            <div className="min-h-0 flex-1 overflow-auto py-1">
                {/* Inline Root Creation Input */}
                {creationState && creationState.parentId === null && (
                    <form onSubmit={handleCreateSubmit} className="px-3 py-1">
                        <input
                            autoFocus
                            value={newItemName}
                            onChange={(e) => setNewItemName(e.target.value)}
                            onBlur={() => setCreationState(null)}
                            onKeyDown={(e) => e.key === "Escape" && setCreationState(null)}
                            placeholder={
                                creationState.type === "file"
                                    ? "file.html, script.js..."
                                    : "folder-name..."
                            }
                            className="w-full rounded border border-sky-500/60 bg-[#1e1e24] px-2 py-1 text-xs text-white outline-none"
                        />
                    </form>
                )}

                {loading && tree.length === 0 ? (
                    <p className="px-3 py-3 text-xs text-zinc-500">Loading files...</p>
                ) : tree.length > 0 ? (
                    renderNodes(tree)
                ) : (
                    <p className="px-3 py-3 text-xs text-zinc-500">No files yet. Click + to create one.</p>
                )}
            </div>

            {/* Delete Confirmation Modal */}
            {itemToDelete && (
                <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-xs">
                    <div className="w-full rounded-xl border border-white/10 bg-[#18181d] p-3.5 shadow-2xl">
                        <div className="flex items-center gap-2 text-red-400 mb-2">
                            <AlertTriangle size={15} />
                            <span className="text-xs font-semibold">
                                Delete {itemToDelete.type === "folder" ? "Folder" : "File"}?
                            </span>
                        </div>

                        <p className="text-[11px] text-zinc-400 mb-3 break-all">
                            Are you sure you want to delete <span className="text-white font-medium">"{itemToDelete.name}"</span>?
                            {itemToDelete.type === "folder" && " All contents inside will also be deleted."}
                        </p>

                        <div className="flex items-center justify-end gap-2">
                            <button
                                type="button"
                                disabled={deleting}
                                onClick={() => setItemToDelete(null)}
                                className="rounded-md px-2.5 py-1 text-xs text-zinc-400 hover:bg-white/10 hover:text-white transition"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={deleting}
                                onClick={confirmDelete}
                                className="rounded-md bg-red-600 hover:bg-red-500 px-2.5 py-1 text-xs font-medium text-white transition disabled:opacity-50"
                            >
                                {deleting ? "Deleting..." : "Delete"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </aside>
    );
}

export default Explorer;