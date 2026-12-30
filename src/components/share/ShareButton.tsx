"use client";

// "Share" for one problem (2026-12-30). On a phone it opens the phone's own share sheet with the problem picture
// and the link; on a computer a small menu: X, Facebook, Reddit, WhatsApp, copy link, save image.
// The link goes to the public problem page (/problems/<number>), which shows the statement and asks visitors
// to sign up when they want to check an answer. Never shares the answer.
import { useEffect, useRef, useState } from "react";
import { Check, Download, Link2, Share2 } from "lucide-react";
import { channelHref, sharedProblemUrl, shareText, trackShare, type ShareChannel } from "@/lib/shareLinks";

const MENU: { channel: "x" | "facebook" | "reddit" | "whatsapp"; label: string }[] = [
    { channel: "x", label: "X" },
    { channel: "facebook", label: "Facebook" },
    { channel: "reddit", label: "Reddit" },
    { channel: "whatsapp", label: "WhatsApp" },
];

function usesShareSheet(): boolean {
    return typeof navigator !== "undefined" && typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches;
}

export default function ShareButton({ problemId, no, title, solved = false, label = "Share", className }: {
    problemId: string;
    no: number;
    title: string;
    solved?: boolean;
    label?: string;
    className?: string;
}) {
    const [open, setOpen] = useState(false);
    const [copied, setCopied] = useState(false);
    const box = useRef<HTMLDivElement>(null);
    const text = shareText(title, solved);
    const url = (channel: ShareChannel) => sharedProblemUrl(window.location.origin, no, channel);
    const imagePath = `/problems/${no}/card/tall`;

    useEffect(() => {
        if (!open) return;
        const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
        document.addEventListener("mousedown", onDown);
        document.addEventListener("keydown", onKey);
        return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
    }, [open]);

    const shareSheet = async () => {
        const link = url("native");
        try {
            // With the picture when the phone can share files (most apps then keep the text, so the link is in it)
            const blob = await fetch(imagePath).then((r) => (r.ok ? r.blob() : null)).catch(() => null);
            const file = blob ? new File([blob], `math-quest-${no}.png`, { type: "image/png" }) : null;
            if (file && navigator.canShare?.({ files: [file] })) {
                await navigator.share({ files: [file], text: `${text} ${link}` });
            } else {
                await navigator.share({ title, text, url: link });
            }
            trackShare({ kind: "share", problemId, channel: "native" });
        } catch (e) {
            if ((e as Error)?.name !== "AbortError") setOpen(true); // share sheet failed: offer the menu instead
        }
    };

    const onClick = () => {
        if (usesShareSheet()) void shareSheet();
        else setOpen((o) => !o);
    };

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(url("copy"));
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
            trackShare({ kind: "share", problemId, channel: "copy" });
        } catch {
            window.prompt("Copy this link:", url("copy"));
        }
    };

    const item = "flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-100 focus:bg-slate-100 focus:outline-none";

    return (
        <div ref={box} className="relative inline-block">
            <button
                type="button"
                onClick={onClick}
                aria-haspopup="menu"
                aria-expanded={open}
                className={className ?? "inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"}
            >
                <Share2 className="h-4 w-4" aria-hidden />
                {label}
            </button>
            {open && (
                <div role="menu" className="absolute right-0 z-50 mt-1 w-52 rounded-md border border-slate-200 bg-white p-1 shadow-lg">
                    {MENU.map((m) => (
                        <a
                            key={m.channel}
                            role="menuitem"
                            href={channelHref(m.channel, url(m.channel), text)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={item}
                            onClick={() => { trackShare({ kind: "share", problemId, channel: m.channel }); setOpen(false); }}
                        >
                            {m.label}
                        </a>
                    ))}
                    <div className="my-1 border-t border-slate-100" />
                    <button type="button" role="menuitem" className={item} onClick={copy}>
                        {copied ? <Check className="h-4 w-4 text-emerald-600" aria-hidden /> : <Link2 className="h-4 w-4" aria-hidden />}
                        {copied ? "Link copied" : "Copy link"}
                    </button>
                    <a
                        role="menuitem"
                        href={imagePath}
                        download={`math-quest-${no}.png`}
                        className={item}
                        onClick={() => { trackShare({ kind: "share", problemId, channel: "download" }); setOpen(false); }}
                    >
                        <Download className="h-4 w-4" aria-hidden />
                        Save image
                    </a>
                </div>
            )}
        </div>
    );
}
