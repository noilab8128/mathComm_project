"use client";
// Comments on a Community post (rewritten 2026-12-19). Two levels: comments and their replies. Answering a reply
// adds it to the same thread with "@name". More than 3 replies fold. Likes, edit and delete; math in the text.
// Round 2 (2026-12-20): the asker accepts one answer (its thread comes first), report, hidden comments, admin hide/show,
// and a link like #comment-<id> (from a notification) scrolls to that comment.

import { useCallback, useEffect, useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Heart, Loader2, Reply, Pencil, Trash2, CheckCircle2, ShieldAlert } from "lucide-react";
import MathPreview from "@/components/MathPreview";
import MathTextEditor from "@/components/community/MathTextEditor";
import ReportButton from "@/components/community/ReportButton";
import { LIMITS, mathTextToHtml, timeAgo, type CommentItem } from "@/lib/communityShared";

const FOLD_AFTER = 3;

function Composer({ initial = "", placeholder, submitLabel, onSubmit, onCancel }: {
  initial?: string; placeholder: string; submitLabel: string;
  onSubmit: (text: string) => Promise<boolean>; onCancel?: () => void;
}) {
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  return (
    <div className="space-y-2">
      <MathTextEditor compact value={text} onChange={setText} rows={3} maxLength={LIMITS.comment} placeholder={placeholder} label={placeholder} />
      <div className="flex justify-end gap-2">
        {onCancel && <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={busy}>Cancel</Button>}
        <Button type="button" size="sm" disabled={busy || !text.trim()} onClick={async () => {
          setBusy(true);
          const ok = await onSubmit(text.trim());
          setBusy(false);
          if (ok && !initial) setText("");
        }}>
          {busy && <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />}{submitLabel}
        </Button>
      </div>
    </div>
  );
}

export default function CommentSection({ postId, closed = false, acceptedCommentId = null, canAccept = false, canModerate = false, onAcceptedChange }: {
  postId: string; closed?: boolean; acceptedCommentId?: string | null; canAccept?: boolean; canModerate?: boolean;
  onAcceptedChange?: (commentId: string | null) => void;
}) {
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState<"oldest" | "top">("oldest");
  const [replyTo, setReplyTo] = useState<{ thread: string; target: CommentItem } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [unfolded, setUnfolded] = useState<Set<string>>(new Set());
  const [target, setTarget] = useState<string | null>(null);
  const [hash, setHash] = useState("");
  useEffect(() => {
    const read = () => setHash(window.location.hash);
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/community/posts/${postId}/comments`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not load comments.");
      setComments(data.comments || []);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load comments.");
    } finally {
      setLoading(false);
    }
  }, [postId]);
  useEffect(() => { load(); }, [load]);

  // A link to one comment (#comment-<id>, e.g. from a notification): open its thread, scroll there, mark it briefly
  useEffect(() => {
    if (loading) return;
    const m = hash.match(/^#comment-([0-9a-f-]{36})$/);
    if (!m) return;
    const c = comments.find((x) => x.id === m[1]);
    if (!c) return;
    if (c.parentId) setUnfolded((u) => new Set(u).add(c.parentId!));
    setTarget(c.id);
    const t = setTimeout(() => document.getElementById(`comment-${c.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 100);
    const clear = setTimeout(() => setTarget(null), 3000);
    return () => { clearTimeout(t); clearTimeout(clear); };
  }, [loading, comments, hash]);

  const send = async (url: string, method: string, body?: object) => {
    const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { alert(data.error || "Something went wrong."); return null; }
    return data;
  };

  const post = async (text: string, parentId: string | null) => {
    const ok = await send(`/api/community/posts/${postId}/comments`, "POST", { content: text, parentId });
    if (ok) {
      if (parentId) setUnfolded((u) => new Set(u).add(replyTo?.thread ?? parentId));
      setReplyTo(null);
      await load();
    }
    return !!ok;
  };
  const save = async (id: string, text: string) => {
    const ok = await send(`/api/community/comments/${id}`, "PATCH", { content: text });
    if (ok) { setEditing(null); await load(); }
    return !!ok;
  };
  const remove = async (c: CommentItem) => {
    if (!confirm("Delete this comment?")) return;
    if (await send(`/api/community/comments/${c.id}`, "DELETE")) await load();
  };
  const accept = async (c: CommentItem | null) => {
    const data = await send(`/api/community/posts/${postId}/accept`, "POST", { commentId: c?.id ?? null });
    if (data) onAcceptedChange?.(data.acceptedCommentId ?? null);
  };
  const moderate = async (c: CommentItem, action: "hide" | "unhide") => {
    if (action === "hide" && !confirm("Hide this comment from everyone but its author and admins?")) return;
    if (await send("/api/admin/community", "POST", { action, postId, commentId: c.id })) await load();
  };
  const like = async (c: CommentItem) => {
    const data = await send(`/api/community/comments/${c.id}/like`, "POST");
    if (data) setComments((cs) => cs.map((x) => (x.id === c.id ? { ...x, isLiked: data.liked, likesCount: data.likesCount } : x)));
  };

  const roots = comments.filter((c) => !c.parentId);
  if (sort === "top") roots.sort((a, b) => b.likesCount - a.likesCount || a.createdAt.localeCompare(b.createdAt));
  // The thread with the accepted answer comes first
  const accepted = acceptedCommentId ? comments.find((c) => c.id === acceptedCommentId) : undefined;
  const acceptedThread = accepted ? accepted.parentId || accepted.id : null;
  if (acceptedThread) roots.sort((a, b) => Number(b.id === acceptedThread) - Number(a.id === acceptedThread));
  const repliesOf = (id: string) => comments.filter((c) => c.parentId === id);
  const count = comments.filter((c) => !c.deleted && !c.hidden).length;

  const renderOne = (c: CommentItem, thread: string, isReply: boolean) => {
    const isAccepted = c.id === acceptedCommentId;
    const placeholder = c.deleted ? "This comment was deleted." : c.hidden && !c.content ? "This comment was hidden by a moderator." : null;
    return (
    <div key={c.id} id={`comment-${c.id}`} className={`flex scroll-mt-24 gap-3 rounded-lg transition-colors ${isReply ? "mt-3" : ""} ${target === c.id ? "bg-amber-50 ring-2 ring-amber-200" : ""}`}>
      <Avatar className={isReply ? "h-7 w-7" : "h-8 w-8"}>
        <AvatarImage src={c.authorImage || undefined} />
        <AvatarFallback className="bg-slate-200 text-xs text-slate-600">{placeholder ? "–" : c.authorName.charAt(0)}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        {placeholder ? (
          <>
            <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm italic text-slate-500">{placeholder}</p>
            {canModerate && c.hidden && (
              <div className="mt-1 pl-1 text-xs text-slate-500">
                <button type="button" onClick={() => moderate(c, "unhide")} className="flex items-center gap-1 hover:text-slate-900"><ShieldAlert className="h-3.5 w-3.5" />Show again</button>
              </div>
            )}
          </>
        ) : editing === c.id ? (
          <Composer initial={c.content} placeholder="Edit your comment" submitLabel="Save" onSubmit={(t) => save(c.id, t)} onCancel={() => setEditing(null)} />
        ) : (
          <>
            <div className={`rounded-lg border px-3 py-2 shadow-sm ${isAccepted ? "border-emerald-300 bg-emerald-50/40" : "border-slate-100 bg-white"}`}>
              <div className="mb-1 flex flex-wrap items-baseline gap-x-2 text-xs">
                <span className="font-semibold text-slate-900">{c.authorName}</span>
                <span className="text-slate-500">{timeAgo(c.createdAt)}{c.editedAt ? " · edited" : ""}</span>
                {isAccepted && <span className="flex items-center gap-1 font-medium text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" />Accepted answer</span>}
                {c.hidden && <span className="font-medium text-amber-700">Hidden from others</span>}
              </div>
              <div className="text-sm leading-relaxed text-slate-800">
                {c.replyToName && <span className="mr-1 font-medium text-blue-700">@{c.replyToName}</span>}
                <MathPreview html={mathTextToHtml(c.content)} className="inline" />
              </div>
            </div>
            <div className="mt-1 flex items-center gap-3 pl-1 text-xs text-slate-500">
              <button type="button" onClick={() => like(c)} aria-pressed={c.isLiked} className={`flex items-center gap-1 ${c.isLiked ? "text-red-500" : "hover:text-slate-900"}`}>
                <Heart className={`h-3.5 w-3.5 ${c.isLiked ? "fill-current" : ""}`} />{c.likesCount > 0 ? c.likesCount : "Like"}
              </button>
              {!closed && (
                <button type="button" onClick={() => setReplyTo({ thread, target: c })} className="flex items-center gap-1 hover:text-slate-900"><Reply className="h-3.5 w-3.5" />Reply</button>
              )}
              {c.isMine && <button type="button" onClick={() => setEditing(c.id)} className="flex items-center gap-1 hover:text-slate-900"><Pencil className="h-3.5 w-3.5" />Edit</button>}
              {canAccept && !c.isMine && !c.hidden && (
                isAccepted
                  ? <button type="button" onClick={() => accept(null)} className="flex items-center gap-1 text-emerald-700 hover:text-emerald-900"><CheckCircle2 className="h-3.5 w-3.5" />Undo accept</button>
                  : <button type="button" onClick={() => accept(c)} className="flex items-center gap-1 hover:text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" />Accept answer</button>
              )}
              {c.canDelete && <button type="button" onClick={() => remove(c)} className="flex items-center gap-1 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" />Delete</button>}
              {c.canReport && <ReportButton compact postId={postId} commentId={c.id} />}
              {canModerate && (
                <button type="button" onClick={() => moderate(c, c.hidden ? "unhide" : "hide")} className="flex items-center gap-1 hover:text-slate-900">
                  <ShieldAlert className="h-3.5 w-3.5" />{c.hidden ? "Show again" : "Hide"}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
    );
  };

  return (
    <section aria-label="Comments" className="space-y-5">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-slate-900">Comments ({count})</h3>
        {roots.length > 1 && (
          <div className="flex rounded-md border border-slate-200 bg-white p-0.5 text-xs" role="group" aria-label="Sort comments">
            {(["oldest", "top"] as const).map((s) => (
              <button key={s} type="button" onClick={() => setSort(s)} aria-pressed={sort === s}
                className={`rounded px-2 py-0.5 ${sort === s ? "bg-slate-900 text-white" : "text-slate-600"}`}>{s === "oldest" ? "Oldest" : "Most liked"}</button>
            ))}
          </div>
        )}
      </div>

      {closed ? (
        <p className="text-sm text-slate-500">Comments are closed.</p>
      ) : (
        <Composer placeholder="Write a comment… (∑ LaTeX for formulas)" submitLabel="Comment" onSubmit={(t) => post(t, null)} />
      )}

      {loading ? (
        <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>
      ) : error ? (
        <p className="text-sm text-red-600">{error}</p>
      ) : roots.length === 0 ? (
        <p className="py-4 text-center text-sm text-slate-500">No comments yet.</p>
      ) : (
        <div className="space-y-5">
          {roots.map((root) => {
            const replies = repliesOf(root.id);
            const open = unfolded.has(root.id);
            const shown = open ? replies : replies.slice(0, FOLD_AFTER);
            return (
              <div key={root.id}>
                {renderOne(root, root.id, false)}
                {(replies.length > 0 || replyTo?.thread === root.id) && (
                  <div className="ml-11 border-l-2 border-slate-100 pl-3">
                    {shown.map((r) => renderOne(r, root.id, true))}
                    {!open && replies.length > FOLD_AFTER && (
                      <button type="button" onClick={() => setUnfolded((u) => new Set(u).add(root.id))} className="mt-2 text-xs font-medium text-slate-600 hover:text-slate-900">
                        Show {replies.length - FOLD_AFTER} more {replies.length - FOLD_AFTER === 1 ? "reply" : "replies"}
                      </button>
                    )}
                    {replyTo?.thread === root.id && (
                      <div className="mt-3">
                        <p className="mb-1 text-xs text-slate-500">Replying to <span className="font-medium text-slate-700">@{replyTo.target.authorName}</span></p>
                        <Composer placeholder="Write a reply…" submitLabel="Reply" onSubmit={(t) => post(t, replyTo.target.id)} onCancel={() => setReplyTo(null)} />
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
