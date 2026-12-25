"use client";
// Community notifications in the top bar (2026-12-20): a bell with the number of unread messages
// ("someone commented on your post", "replied to you", "accepted your answer", "a moderator hid ...").
// The count is checked every minute while the page is in view; the list loads when the bell opens.

import { forgetShared, sharedJson } from "@/lib/sharedFetch";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Loader2 } from "lucide-react";
import { notificationText, timeAgo, type NotificationItem } from "@/lib/communityShared";

const POLL_MS = 60 * 1000;

export default function NotificationBell() {
  const router = useRouter();
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[] | null>(null);
  const [loading, setLoading] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  // The first count on a page reuses one loaded in the last 30 seconds (moving between app pages); the timer and
  // window focus always ask again (src/lib/sharedFetch.ts)
  const refreshCount = useCallback(async (fresh = true) => {
    if (document.visibilityState !== "visible") return;
    const data = await sharedJson<{ unread?: number }>("/api/community/notifications?count=1", { fresh });
    if (data) setUnread(data.unread ?? 0);
  }, []);

  useEffect(() => {
    refreshCount(false);
    const t = setInterval(refreshCount, POLL_MS);
    const onFocus = () => refreshCount();
    window.addEventListener("focus", onFocus);
    return () => { clearInterval(t); window.removeEventListener("focus", onFocus); };
  }, [refreshCount]);

  // Close on a click outside or Escape
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onClick); document.removeEventListener("keydown", onKey); };
  }, [open]);

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (!next) return;
    setLoading(true);
    try {
      const res = await fetch("/api/community/notifications");
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
        setUnread(data.unread ?? 0);
      }
    } finally {
      setLoading(false);
    }
  };

  const markRead = async (ids?: string[]) => {
    await fetch("/api/community/notifications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(ids ? { ids } : {}) }).catch(() => null);
    forgetShared("/api/community/notifications"); // the kept count is out of date now
    setItems((list) => (list || []).map((n) => (!ids || ids.includes(n.id) ? { ...n, read: true } : n)));
    setUnread((u) => (ids ? Math.max(0, u - ids.length) : 0));
  };

  const openOne = async (n: NotificationItem) => {
    setOpen(false);
    if (!n.read) await markRead([n.id]);
    if (n.postId) router.push(`/dashboard/community/${n.postId}${n.commentId && n.kind !== "hidden" ? `#comment-${n.commentId}` : ""}`);
  };

  return (
    <div className="relative" ref={box}>
      <button type="button" onClick={toggle} aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} aria-expanded={open}
        className="relative rounded-md p-2 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400">
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute right-1 top-1 min-w-4 rounded-full bg-red-500 px-1 text-center text-[10px] font-semibold leading-4 text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-md border border-slate-200 bg-white shadow-md">
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
            <span className="text-sm font-semibold text-slate-900">Notifications</span>
            {unread > 0 && <button type="button" onClick={() => markRead()} className="text-xs text-slate-500 hover:text-slate-900">Mark all as read</button>}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {loading && !items ? (
              <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>
            ) : !items || items.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-slate-500">No notifications yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {items.map((n) => (
                  <li key={n.id}>
                    <button type="button" onClick={() => openOne(n)} className={`flex w-full gap-2 px-3 py-2.5 text-left text-sm hover:bg-slate-50 ${n.read ? "text-slate-500" : "text-slate-900"}`}>
                      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-blue-500"}`} aria-hidden />
                      <span className="min-w-0">
                        <span className="line-clamp-2">{notificationText(n)}</span>
                        <span className="text-xs text-slate-400">{timeAgo(n.createdAt)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
