import { useEffect, useMemo, useState } from "react";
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

const buildHtmlPreview = (files, activeFile) => {
    const htmlFile =
        (activeFile?.name?.toLowerCase().endsWith(".html") ? files.find((f) => f._id === activeFile._id) || activeFile : null) ||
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

function Preview({ projectId, openTabs = [], activeFile = null, refreshKey = 0, content = "" }) {
    const [treeFiles, setTreeFiles] = useState([]);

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

    const srcDoc = useMemo(() => {
        if (mergedFiles.length > 0) {
            const bundled = buildHtmlPreview(mergedFiles, activeFile);
            if (bundled !== null) return bundled;
        }
        if (activeFile?.name?.toLowerCase().endsWith(".html")) {
            return activeFile.content || "";
        }
        return content || "";
    }, [mergedFiles, activeFile, content]);

    if (!srcDoc) {
        return (
            <div className="flex h-full min-h-[250px] flex-col items-center justify-center bg-[#0b0b0d] px-4 text-center text-zinc-400 sm:min-h-[350px]">
                <p className="text-sm font-medium text-zinc-300">No preview available</p>
                <p className="mt-1 text-xs text-zinc-500">
                    Create an <code className="text-sky-400">index.html</code> file to see a live preview.
                </p>
            </div>
        );
    }

    return (
        <div className="h-full min-h-[250px] overflow-auto bg-white text-slate-900 sm:min-h-[350px]">
            <iframe
                title="Project preview"
                srcDoc={srcDoc}
                sandbox="allow-scripts allow-forms allow-modals allow-popups"
                className="h-full min-h-[250px] w-full border-0 sm:min-h-[350px]"
            />
        </div>
    );
}

export default Preview;
