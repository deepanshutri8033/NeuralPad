import { useEffect, useMemo, useState } from "react";
import { RefreshCw, ExternalLink, Globe, FileCode2 } from "lucide-react";
import { getTree } from "../features/file";

const flattenTree = (nodes = [], parentPath = "") => {
    const files = [];
    for (const node of nodes) {
        const currentPath = parentPath ? `${parentPath}/${node.name}` : node.name;
        if (node.type === "file") {
            files.push({ ...node, path: currentPath });
        }
        if (Array.isArray(node.children) && node.children.length > 0) {
            files.push(...flattenTree(node.children, currentPath));
        }
    }
    return files;
};

const normalizeRef = (ref = "") =>
    ref
        .split("?")[0]
        .split("#")[0]
        .replace(/^\.?\//, "")
        .trim()
        .toLowerCase();

const findMatchingFile = (ref, files) => {
    const clean = normalizeRef(ref);
    if (!clean) return null;

    return (
        files.find((f) => f.path.toLowerCase() === clean) ||
        files.find((f) => f.name.toLowerCase() === clean) ||
        files.find((f) => f.path.toLowerCase().endsWith(`/${clean}`)) ||
        null
    );
};

const isModuleProject = (files) =>
    files.some(
        (f) =>
            f.name === "package.json" ||
            f.name?.toLowerCase().endsWith(".jsx") ||
            f.name?.toLowerCase().endsWith(".tsx")
    );

const buildHtmlPreview = (files, activeFile) => {
    const htmlFile =
        (activeFile?.name?.toLowerCase().endsWith(".html")
            ? files.find((f) => f._id === activeFile._id) || activeFile
            : null) ||
        files.find((f) => f.path.toLowerCase() === "index.html") ||
        files.find((f) => f.name.toLowerCase() === "index.html") ||
        files.find((f) => f.name?.toLowerCase().endsWith(".html"));

    if (!htmlFile) return null;

    let html = htmlFile.content || "";

    // Inline matching <link rel="stylesheet" href="..."> tags
    html = html.replace(
        /<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi,
        (tag) => {
            const hrefMatch = tag.match(/href=["']([^"']+)["']/i);
            if (!hrefMatch) return tag;
            const cssFile = findMatchingFile(hrefMatch[1], files);
            if (!cssFile) return tag;
            return `<style>\n/* ${cssFile.path} */\n${cssFile.content || ""}\n</style>`;
        }
    );

    // Handle <link href="..." rel="stylesheet"> attribute ordering too
    html = html.replace(
        /<link\b[^>]*href=["']([^"']+)["'][^>]*>/gi,
        (tag, href) => {
            if (!/rel=["']stylesheet["']/i.test(tag)) return tag;
            const cssFile = findMatchingFile(href, files);
            if (!cssFile) return tag;
            return `<style>\n/* ${cssFile.path} */\n${cssFile.content || ""}\n</style>`;
        }
    );

    // Inline matching <script src="..."></script> tags
    html = html.replace(
        /<script\b([^>]*)src=["']([^"']+)["']([^>]*)>\s*<\/script>/gi,
        (tag, before, src, after) => {
            const jsFile = findMatchingFile(src, files);
            if (!jsFile) return tag;
            const safeJs = (jsFile.content || "").replace(/<\/script>/gi, "<\\/script>");
            const attrs = `${before} ${after}`.replace(/\btype=["']module["']/gi, "").trim();
            return `<script ${attrs}>\n/* ${jsFile.path} */\n${safeJs}\n</script>`;
        }
    );

    return html;
};

function Preview({ projectId, openTabs = [], activeFile = null, refreshKey = 0 }) {
    const [treeFiles, setTreeFiles] = useState([]);
    const [mode, setMode] = useState("static"); // "static" | "server"
    const [serverUrl, setServerUrl] = useState("http://localhost:5174");
    const [activeServerUrl, setActiveServerUrl] = useState("http://localhost:5174");
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        if (!projectId) return;
        let cancelled = false;

        const loadFiles = async () => {
            const data = await getTree(projectId);
            if (cancelled || !data) return;
            const tree = Array.isArray(data) ? data : data?.tree || [];
            setTreeFiles(flattenTree(tree));
        };

        loadFiles();

        return () => {
            cancelled = true;
        };
    }, [projectId, refreshKey]);

    const mergedFiles = useMemo(() => {
        const byId = new Map();
        for (const f of treeFiles) {
            byId.set(f._id, f);
        }
        for (const tab of openTabs) {
            if (!tab?._id) continue;
            const existing = byId.get(tab._id);
            byId.set(tab._id, {
                ...(existing || {}),
                ...tab,
                path: existing?.path || tab.name
            });
        }
        return Array.from(byId.values());
    }, [treeFiles, openTabs]);

    const hasBundlerProject = useMemo(() => isModuleProject(mergedFiles), [mergedFiles]);

    const srcDoc = useMemo(() => {
        if (mergedFiles.length > 0) {
            const bundled = buildHtmlPreview(mergedFiles, activeFile);
            if (bundled !== null) return bundled;
        }
        if (activeFile?.name?.toLowerCase().endsWith(".html")) {
            return activeFile.content || "";
        }
        return "";
    }, [mergedFiles, activeFile]);

    const handleServerSubmit = (e) => {
        e.preventDefault();
        const trimmed = serverUrl.trim();
        if (!trimmed) return;
        const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
        setServerUrl(normalized);
        setActiveServerUrl(normalized);
        setReloadKey((k) => k + 1);
    };

    return (
        <div className="flex h-full flex-col bg-[#0b0b0d]">
            {/* Preview Toolbar */}
            <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-white/[0.08] bg-[#111113] px-3 text-xs">
                <div className="flex items-center gap-1 rounded-md bg-white/[0.04] p-0.5">
                    <button
                        type="button"
                        onClick={() => setMode("static")}
                        className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition ${mode === "static"
                                ? "bg-sky-500/20 text-sky-300"
                                : "text-zinc-400 hover:text-zinc-200"
                            }`}
                    >
                        <FileCode2 size={12} />
                        <span>Static</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setMode("server")}
                        className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition ${mode === "server"
                                ? "bg-sky-500/20 text-sky-300"
                                : "text-zinc-400 hover:text-zinc-200"
                            }`}
                    >
                        <Globe size={12} />
                        <span>Dev Server</span>
                    </button>
                </div>

                {mode === "server" ? (
                    <form onSubmit={handleServerSubmit} className="flex flex-1 items-center gap-1.5 max-w-md">
                        <input
                            type="text"
                            value={serverUrl}
                            onChange={(e) => setServerUrl(e.target.value)}
                            placeholder="http://localhost:5174"
                            className="h-6 flex-1 rounded border border-white/[0.1] bg-[#0c0c0e] px-2 font-mono text-[11px] text-zinc-200 outline-none focus:border-sky-500/60"
                        />
                        <button
                            type="submit"
                            title="Load URL"
                            className="rounded bg-white/[0.06] px-2 py-1 text-[11px] text-zinc-200 hover:bg-white/[0.12] transition"
                        >
                            Go
                        </button>
                        <button
                            type="button"
                            onClick={() => setReloadKey((k) => k + 1)}
                            title="Refresh Preview"
                            className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white transition"
                        >
                            <RefreshCw size={12} />
                        </button>
                        <a
                            href={activeServerUrl}
                            target="_blank"
                            rel="noreferrer"
                            title="Open in browser tab"
                            className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white transition"
                        >
                            <ExternalLink size={12} />
                        </a>
                    </form>
                ) : (
                    <button
                        type="button"
                        onClick={() => setReloadKey((k) => k + 1)}
                        title="Refresh Static Preview"
                        className="flex items-center gap-1 rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white transition"
                    >
                        <RefreshCw size={12} />
                    </button>
                )}
            </div>

            {/* Info banner when viewing a React/Vite project in Static mode */}
            {mode === "static" && hasBundlerProject && (
                <div className="flex items-center justify-between gap-2 border-b border-amber-500/20 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-200">
                    <span>
                        React/Vite projects need a dev server (<code className="text-amber-100">npm run dev</code> in Terminal) to compile JSX & imports.
                    </span>
                    <button
                        type="button"
                        onClick={() => setMode("server")}
                        className="shrink-0 rounded bg-amber-500/20 px-2 py-0.5 font-medium text-amber-100 hover:bg-amber-500/30 transition"
                    >
                        Switch to Dev Server
                    </button>
                </div>
            )}

            {/* Preview Body */}
            <div className="min-h-0 flex-1 overflow-auto bg-white text-slate-900">
                {mode === "server" ? (
                    <iframe
                        key={`${activeServerUrl}-${reloadKey}`}
                        title="Dev server preview"
                        src={activeServerUrl}
                        sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-popups"
                        className="h-full w-full border-0"
                    />
                ) : !srcDoc ? (
                    <div className="flex h-full flex-col items-center justify-center bg-[#0b0b0d] px-4 text-center text-zinc-400">
                        <p className="text-sm font-medium text-zinc-300">No static preview available</p>
                        <p className="mt-1 text-xs text-zinc-500">
                            Create an <code className="text-sky-400">index.html</code> file for static preview, or switch to{" "}
                            <button
                                type="button"
                                onClick={() => setMode("server")}
                                className="text-sky-400 underline hover:text-sky-300"
                            >
                                Dev Server
                            </button>{" "}
                            mode for React/Vite projects.
                        </p>
                    </div>
                ) : (
                    <iframe
                        key={`static-${reloadKey}`}
                        title="Project preview"
                        srcDoc={srcDoc}
                        sandbox="allow-scripts allow-forms allow-modals allow-popups"
                        className="h-full w-full border-0"
                    />
                )}
            </div>
        </div>
    );
}

export default Preview;
