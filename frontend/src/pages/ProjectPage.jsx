import { useCallback, useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import { Save, X } from "lucide-react";

import TopBar from "../components/TopBar";
import ActivityBar from "../components/ActivityBar";
import Explorer from "../components/Explorer";
import Editor from "../components/Editor";
import Preview from "../components/Preview";
import BottomPanel from "../components/BottomPanel";
import AiChat from "../components/AiChat";
import FileBadge from "../components/FileBadge";

import { getProjectById } from "../features/project";
import { getFile, updateFile, getTree } from "../features/file";
import { setCurrentProject } from "../redux/projectSlice";

function ProjectPage() {
    const { id } = useParams();
    const dispatch = useDispatch();

    const { currentProject } = useSelector((state) => state.project);
    const userData = useSelector((state) => state.user?.userData);

    const [loading, setLoading] = useState(false);
    const [activePanel, setActivePanel] = useState("explorer");
    const [viewMode, setViewMode] = useState("editor"); // 'editor' | 'preview'
    const [showTerminal, setShowTerminal] = useState(false);
    const [showAi, setShowAi] = useState(false);

    // Multi-tab system
    const [openTabs, setOpenTabs] = useState([]);
    const [activeTabId, setActiveTabId] = useState(null);

    const [saving, setSaving] = useState(false);
    const [saveStatus, setSaveStatus] = useState("");
    const [treeRefreshKey, setTreeRefreshKey] = useState(0);
    const [terminalSyncKey, setTerminalSyncKey] = useState(0);
    const seededProjectRef = useRef(null);
    const openTabsRef = useRef([]);

    // Current active file object
    const activeFile = openTabs.find((tab) => tab._id === activeTabId) || null;

    useEffect(() => {
        openTabsRef.current = openTabs;
    }, [openTabs]);

    const handleSelectFile = useCallback(async (file) => {
        setSaveStatus("");

        // Check if tab already opened
        const existing = openTabsRef.current.find((tab) => tab._id === file._id);
        if (existing) {
            setActiveTabId(file._id);
            return;
        }

        // Fetch full content
        const data = await getFile(file._id);
        const selected = data?.file || data || file;

        setOpenTabs((prev) => {
            if (prev.some((tab) => tab._id === selected._id)) return prev;
            return [...prev, selected];
        });
        setActiveTabId(selected._id);
    }, []);

    // Load Project details
    useEffect(() => {
        let cancelled = false;

        const fetchProject = async () => {
            if (currentProject?._id === id) return;
            setLoading(true);

            try {
                const data = await getProjectById(id);
                if (cancelled) return;

                if (data?.project) {
                    dispatch(setCurrentProject(data.project));
                } else if (data?._id) {
                    dispatch(setCurrentProject(data));
                }
            } catch (error) {
                console.error("Fetch project error:", error);
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        fetchProject();

        return () => {
            cancelled = true;
        };
    }, [id, currentProject?._id, dispatch]);

    // Load existing first file if project already has files (keep newly created projects empty)
    useEffect(() => {
        if (!id || seededProjectRef.current === id) return;
        let cancelled = false;

        const loadInitialFile = async () => {
            const data = await getTree(id);
            if (cancelled || !data) return;

            seededProjectRef.current = id;
            const tree = Array.isArray(data) ? data : data?.tree || [];
            if (tree.length === 0) return;

            const findFirstFile = (nodes) => {
                for (const n of nodes) {
                    if (n.type === "file") return n;
                    if (n.children?.length) {
                        const found = findFirstFile(n.children);
                        if (found) return found;
                    }
                }
                return null;
            };

            const firstFile = findFirstFile(tree);
            if (firstFile && !cancelled) {
                handleSelectFile(firstFile);
            }
        };

        loadInitialFile();

        return () => {
            cancelled = true;
        };
    }, [id, handleSelectFile]);

    const handleCloseTab = (e, tabId) => {
        e?.stopPropagation();
        const nextTabs = openTabs.filter((tab) => tab._id !== tabId);
        setOpenTabs(nextTabs);

        if (activeTabId === tabId) {
            if (nextTabs.length > 0) {
                setActiveTabId(nextTabs[nextTabs.length - 1]._id);
            } else {
                setActiveTabId(null);
            }
        }
    };

    const handleContentChange = (newContent) => {
        setOpenTabs((prev) =>
            prev.map((tab) =>
                tab._id === activeTabId ? { ...tab, content: newContent } : tab
            )
        );
    };

    const handleSave = async () => {
        if (!activeFile?._id) return;

        setSaving(true);
        setSaveStatus("");

        try {
            const updated = await updateFile(activeFile._id, {
                name: activeFile.name,
                content: activeFile.content || ""
            });
            if (!updated) {
                throw new Error("Save failed");
            }
            setSaveStatus("Saved");
            setTerminalSyncKey((prev) => prev + 1);
            setTimeout(() => setSaveStatus(""), 2000);
        } catch (error) {
            console.error("Save file error:", error);
            setSaveStatus("Save failed");
        } finally {
            setSaving(false);
        }
    };

    const handleAiFileMutation = ({ event, file, folder }) => {
        console.log(`[Workspace] AI mutation (${event}):`, file || folder);
        setTreeRefreshKey((prev) => prev + 1);
        setTerminalSyncKey((prev) => prev + 1);

        if (event === "file_created" && file?._id) {
            setOpenTabs((prev) => {
                if (prev.some((tab) => tab._id === file._id)) return prev;
                return [...prev, file];
            });
            if (!activeTabId || file.name === "index.html") {
                setActiveTabId(file._id);
            }
        } else if (event === "file_updated" && file?._id) {
            setOpenTabs((prev) =>
                prev.map((tab) =>
                    tab._id === file._id
                        ? { ...tab, name: file.name || tab.name, content: file.content ?? tab.content }
                        : tab
                )
            );
        } else if (event === "file_deleted" && file?._id) {
            handleCloseTab(null, file._id);
        }
    };

    if (loading && currentProject?._id !== id) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-[#07070c] text-sm text-zinc-400">
                Loading project workspace...
            </div>
        );
    }

    return (
        <div className="flex h-screen w-full flex-col overflow-hidden bg-[#0a0a0c] text-white select-none">
            {/* Top Bar */}
            <TopBar
                viewMode={viewMode}
                setViewMode={setViewMode}
                onToggleAi={() => setShowAi(!showAi)}
                isAiOpen={showAi}
            />

            {/* Main Workspace Area */}
            <div className="flex min-h-0 flex-1 overflow-hidden">
                {/* 1. Left Activity Bar */}
                <ActivityBar
                    activePanel={activePanel}
                    setActivePanel={setActivePanel}
                    showTerminal={showTerminal}
                    setShowTerminal={setShowTerminal}
                    showAi={showAi}
                    setShowAi={setShowAi}
                />

                {/* 2. File Explorer Panel */}
                {activePanel === "explorer" && (
                    <div className="w-56 lg:w-64 shrink-0 overflow-hidden">
                        <Explorer
                            projectId={id}
                            selectedFile={activeFile}
                            onSelectFile={handleSelectFile}
                            onDeleteFile={(deletedId) => handleCloseTab(null, deletedId)}
                            onTreeChange={() => setTerminalSyncKey((prev) => prev + 1)}
                            refreshKey={treeRefreshKey}
                        />
                    </div>
                )}

                {/* 3. Central Editor / Preview Area */}
                <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[#0c0c0e]">
                    {/* A. Open Tabs Bar */}
                    <div className="flex h-9 shrink-0 items-center overflow-x-auto border-b border-white/[0.08] bg-[#111113] no-scrollbar">
                        {openTabs.map((tab) => {
                            const isActive = tab._id === activeTabId;
                            return (
                                <button
                                    key={tab._id}
                                    type="button"
                                    onClick={() => setActiveTabId(tab._id)}
                                    className={`group relative flex h-full items-center gap-2 border-r border-white/[0.08] px-3.5 text-xs transition ${
                                        isActive
                                            ? "bg-[#1e1e24] text-white"
                                            : "bg-[#111113] text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
                                    }`}
                                >
                                    <FileBadge fileName={tab.name} size="sm" />
                                    <span className="truncate max-w-[120px]">
                                        {tab.name}
                                    </span>

                                    <span
                                        role="button"
                                        tabIndex={0}
                                        onClick={(e) => handleCloseTab(e, tab._id)}
                                        className="ml-1 rounded-sm p-0.5 text-zinc-500 opacity-60 hover:bg-white/10 hover:text-white group-hover:opacity-100 transition"
                                    >
                                        <X size={12} />
                                    </span>

                                    {/* Active Tab Purple Bottom Underline (Matches screenshot) */}
                                    {isActive && (
                                        <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#8b5cf6]" />
                                    )}
                                </button>
                            );
                        })}
                    </div>

                    {/* B. Action Bar (Directly Above Monaco Editor) */}
                    <div className="flex h-10 shrink-0 items-center justify-between border-b border-white/[0.08] bg-[#141417] px-3">
                        <div className="flex items-center gap-2">
                            {activeFile && (
                                <>
                                    <FileBadge fileName={activeFile.name} size="sm" />
                                    <span className="text-xs font-medium text-zinc-200">
                                        {activeFile.name}
                                    </span>
                                </>
                            )}
                        </div>

                        <div className="flex items-center gap-2">
                            {saveStatus && (
                                <span className="text-[11px] text-zinc-400 animate-pulse">
                                    {saveStatus}
                                </span>
                            )}

                            {/* Cyan/Sky Blue Save Button (Matches screenshot) */}
                            <button
                                type="button"
                                onClick={handleSave}
                                disabled={!activeFile || saving}
                                className="flex items-center gap-1.5 rounded-md bg-[#0284c7] hover:bg-[#0369a1] px-3 py-1 text-xs font-medium text-white shadow-sm transition disabled:opacity-50"
                            >
                                <Save size={13} />
                                <span>{saving ? "Saving..." : "Save"}</span>
                            </button>
                        </div>
                    </div>

                    {/* C. Monaco Editor or Sandboxed Preview */}
                    <div className="min-h-0 flex-1 overflow-hidden">
                        {viewMode === "preview" ? (
                            <Preview
                                projectId={id}
                                openTabs={openTabs}
                                activeFile={activeFile}
                                refreshKey={treeRefreshKey}
                                content={activeFile?.content || ""}
                            />
                        ) : (
                            <Editor
                                file={activeFile}
                                onChange={handleContentChange}
                            />
                        )}
                    </div>

                    {/* D. Bottom Terminal Panel */}
                    {showTerminal && (
                        <BottomPanel
                            projectId={id}
                            userId={userData?._id}
                            syncSignal={terminalSyncKey}
                            onFsChange={() => setTreeRefreshKey((prev) => prev + 1)}
                            onClose={() => setShowTerminal(false)}
                        />
                    )}
                </main>

                {/* 4. Right VertexAI Chat Panel */}
                {showAi && (
                    <AiChat
                        onClose={() => setShowAi(false)}
                        projectId={id}
                        onFileMutation={handleAiFileMutation}
                    />
                )}
            </div>
        </div>
    );
}

export default ProjectPage;