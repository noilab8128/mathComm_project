"use client";
// One Community post (rewritten 2026-12-19): linked problem card, hidden until revealed for readers who have not
// solved that problem, text with math, photos, like, edit and delete, then the comments.
// Round 2 (2026-12-20): report, accepted answer ("Solved"), hidden posts (author and admins only), admin hide/show.

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Heart, Eye, Loader2, Trash2, Pencil, EyeOff, ExternalLink, X, CheckCircle2, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import MathPreview from "@/components/MathPreview";
import CommentSection from "@/components/community/CommentSection";
import ReportButton from "@/components/community/ReportButton";
import { mathTextToHtml, postTypeLabel, tagLabel, type PostDetail } from "@/lib/communityShared";

export default function PostDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [post, setPost] = useState<PostDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [liking, setLiking] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch(`/api/community/posts/${id}`)
      .then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error || "Could not load the post.");
        setPost(data.post);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load the post."));
  }, [id]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!photo) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setPhoto(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [photo]);

  const toggleLike = async () => {
    if (!post || liking) return;
    setLiking(true);
    try {
      const res = await fetch(`/api/community/posts/${id}/like`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (res.ok) setPost({ ...post, isLiked: data.liked, likesCount: data.likesCount });
    } finally {
      setLiking(false);
    }
  };

  const remove = async () => {
    if (!post || !confirm("Delete this post? Its photos are deleted too.")) return;
    const res = await fetch(`/api/community/posts/${id}`, { method: "DELETE" });
    if (res.ok) router.push("/dashboard?page=community");
    else alert((await res.json().catch(() => ({}))).error || "Could not delete the post.");
  };

  const moderate = async (action: "hide" | "unhide") => {
    if (!post) return;
    if (action === "hide" && !confirm("Hide this post from everyone but its author and admins?")) return;
    const res = await fetch("/api/admin/community", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, postId: post.id }) });
    if (res.ok) load();
    else alert((await res.json().catch(() => ({}))).error || "Could not change the post.");
  };

  if (error) return <div className="py-20 text-center text-sm text-slate-500">{error} <Link href="/dashboard?page=community" className="underline">Back to Community</Link></div>;
  if (!post) return <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-slate-400" /></div>;

  const hidden = post.spoiler && !revealed;

  return (
    <div className="mx-auto max-w-4xl px-4 py-6">
      <Link href="/dashboard?page=community" className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" /> Back to Community
      </Link>

      <article className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="p-6 sm:p-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="secondary" className="font-normal">{postTypeLabel(post.postType)}</Badge>
              {post.solved && <Badge className="gap-1 bg-emerald-600 font-normal hover:bg-emerald-600"><CheckCircle2 className="h-3 w-3" /> Solved</Badge>}
              {post.tags.map((t) => <Badge key={t} variant="outline" className="font-normal">{tagLabel(t)}</Badge>)}
            </div>
            <div className="flex items-center gap-1">
              {post.isMine && !post.deleted && (
                <Button asChild variant="ghost" size="sm"><Link href={`/dashboard/community/${id}/edit`}><Pencil className="mr-1 h-4 w-4" /> Edit</Link></Button>
              )}
              {post.canReport && <ReportButton postId={post.id} />}
              {post.canModerate && !post.deleted && (
                <Button variant="ghost" size="sm" onClick={() => moderate(post.hidden ? "unhide" : "hide")} className="text-slate-500">
                  <ShieldAlert className="mr-1 h-4 w-4" /> {post.hidden ? "Show again" : "Hide"}
                </Button>
              )}
              {post.canDelete && (
                <Button variant="ghost" size="sm" onClick={remove} className="text-red-500 hover:bg-red-50 hover:text-red-600"><Trash2 className="mr-1 h-4 w-4" /> Delete</Button>
              )}
            </div>
          </div>

          {post.hidden && (
            <p className="mb-4 flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              {post.isMine && !post.canModerate
                ? "This post is hidden from other people. A moderator hid it, or it was reported; an admin checks it."
                : "Hidden: only its author and admins can see this post."}
            </p>
          )}

          <h1 className="mb-4 text-2xl font-bold leading-tight text-slate-900 sm:text-3xl">{post.title}</h1>

          <div className="mb-6 flex items-center gap-3">
            <Avatar className="h-9 w-9 border border-slate-200">
              <AvatarImage src={post.authorImage || undefined} />
              <AvatarFallback className="bg-slate-100 text-slate-600">{post.authorName.charAt(0)}</AvatarFallback>
            </Avatar>
            <div>
              <div className="text-sm font-medium text-slate-900">{post.authorName}</div>
              <div className="text-xs text-slate-500">
                {new Date(post.createdAt).toLocaleString()}{post.editedAt && <span title={new Date(post.editedAt).toLocaleString()}> · edited</span>}
              </div>
            </div>
          </div>

          {post.problem && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
              <div className="min-w-0">
                <div className="text-[11px] uppercase tracking-wide text-slate-500">Problem</div>
                <div className="truncate font-medium text-slate-900">{post.problem.title}</div>
                <div className="text-xs text-slate-500">{post.problem.difficulty ? `Difficulty ${post.problem.difficulty}` : ""}{post.problem.category ? ` · ${post.problem.category}` : ""}</div>
              </div>
              <Button asChild variant="outline" size="sm"><Link href={`/dashboard?problem=${post.problem.id}`}><ExternalLink className="mr-1 h-4 w-4" /> Open problem</Link></Button>
            </div>
          )}

          {post.deleted ? (
            <p className="rounded-md bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">This post was deleted. Its comments stay below.</p>
          ) : hidden ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center">
              <EyeOff className="mx-auto mb-2 h-6 w-6 text-slate-400" />
              <p className="font-medium text-slate-900">Hidden so it does not spoil the problem</p>
              <p className="mb-4 text-sm text-slate-500">You have not solved this problem yet. The post and its comments may show the answer.</p>
              <Button variant="outline" onClick={() => setRevealed(true)}>Show anyway</Button>
            </div>
          ) : (
            <>
              <div className="text-[15px] leading-relaxed text-slate-800">
                <MathPreview html={mathTextToHtml(post.content)} />
              </div>
              {post.images.length > 0 && (
                <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {post.images.map((img) => (
                    <button key={img.path} type="button" onClick={() => setPhoto(img.url)} className="overflow-hidden rounded-md border border-slate-200 bg-slate-50">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={img.url} alt="Photo in the post" className="h-40 w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </>
          )}

          <div className="mt-6 flex items-center gap-5 border-t border-slate-100 pt-4 text-sm">
            <button type="button" onClick={toggleLike} disabled={liking || post.deleted} aria-pressed={post.isLiked}
              className={`flex items-center gap-1.5 ${post.isLiked ? "font-medium text-red-500" : "text-slate-500 hover:text-slate-900"}`}>
              <Heart className={`h-5 w-5 ${post.isLiked ? "fill-current" : ""}`} /> {post.likesCount} {post.likesCount === 1 ? "like" : "likes"}
            </button>
            <span className="flex items-center gap-1.5 text-slate-500"><Eye className="h-5 w-5" /> {post.views} {post.views === 1 ? "view" : "views"}</span>
          </div>
        </div>

        {!hidden && (
          <div className="border-t border-slate-100 bg-slate-50/50 px-6 py-6 sm:px-8">
            {post.acceptedCommentId && (
              <a href={`#comment-${post.acceptedCommentId}`} className="mb-4 flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 hover:bg-emerald-100">
                <CheckCircle2 className="h-4 w-4" /> Solved — go to the accepted answer
              </a>
            )}
            <CommentSection
              postId={post.id}
              closed={post.deleted || post.hidden}
              acceptedCommentId={post.acceptedCommentId}
              canAccept={post.canAccept}
              canModerate={post.canModerate}
              onAcceptedChange={(cid) => setPost({ ...post, acceptedCommentId: cid, solved: !!cid })}
            />
          </div>
        )}
      </article>

      {photo && (
        <div role="dialog" aria-label="Photo" className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setPhoto(null)}>
          <button type="button" aria-label="Close" className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"><X className="h-5 w-5" /></button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="Photo in the post" className="max-h-full max-w-full rounded" />
        </div>
      )}
    </div>
  );
}
