import React from "react";

export function getFileMeta(fileName = "") {
    const ext = fileName.split(".").pop().toLowerCase();
    switch (ext) {
        case "html":
        case "htm":
            return {
                bg: "bg-[#e34f26]",
                text: "text-white",
                badge: "5",
                name: "HTML",
                language: "html"
            };
        case "css":
        case "scss":
        case "less":
            return {
                bg: "bg-[#7952b3]",
                text: "text-white",
                badge: "#",
                name: "CSS",
                language: "css"
            };
        case "js":
        case "jsx":
        case "mjs":
            return {
                bg: "bg-[#f7df1e]",
                text: "text-black",
                badge: "JS",
                name: "JavaScript",
                language: "javascript"
            };
        case "ts":
        case "tsx":
            return {
                bg: "bg-[#3178c6]",
                text: "text-white",
                badge: "TS",
                name: "TypeScript",
                language: "typescript"
            };
        case "json":
            return {
                bg: "bg-[#0ea5e9]",
                text: "text-black",
                badge: "{}",
                name: "JSON",
                language: "json"
            };
        default:
            return {
                bg: "bg-zinc-700",
                text: "text-zinc-200",
                badge: "•",
                name: "Plain Text",
                language: "plaintext"
            };
    }
}

export default function FileBadge({ fileName = "", size = "md" }) {
    const meta = getFileMeta(fileName);

    const sizeClasses = {
        sm: "h-3.5 w-3.5 text-[9px]",
        md: "h-4 w-4 text-[10px]",
        lg: "h-5 w-5 text-xs"
    }[size] || "h-4 w-4 text-[10px]";

    return (
        <span
            className={`inline-flex shrink-0 items-center justify-center rounded font-bold uppercase leading-none shadow-sm ${meta.bg} ${meta.text} ${sizeClasses}`}
        >
            {meta.badge}
        </span>
    );
}
