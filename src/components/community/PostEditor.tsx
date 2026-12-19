"use client";
// Write or edit a Community post (2026-12-19): type, the problem being solved (Site problem only), title,
// text with math, up to 4 photos and up to 3 field tags.

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ImagePlus, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import MathTextEditor from "@/components/community/MathTextEditor";
import BackToList from "@/components/community/BackToList";
import { resizeImage } from "@/lib/imageUtils";
import { FIELD_TAGS, LIMITS, POST_TYPES, IMAGE_TYPES, type LinkedProblem, type PostType } from "@/lib/communityShared";

export interface PostDraft {
    title: string;
    content: string;
    postType: PostType;
    tags: string[];
    problemId: string | null;
    images: { path: string; url: string }[];
}

const EMPTY: PostDraft = { title: "", content: "", postType: "discussion", tags: [], problemId: null, images: [] };

/** data:image/jpeg;base64,... -> Blob */
function dataUrlToBlob(dataUrl: string): Blob {
    const [head, b64] = dataUrl.split(",");
    const type = head.match(/data:([^;]+)/)?.[1] || "image/jpeg";
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type });
}

const readAsDataUrl = (file: File) => new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
});

export default function PostEditor({ postId, initial, linkedProblem }: {
    /** Set when editing */
    postId?: string;
    initial?: PostDraft;
    /** The problem the post already links (editing): kept in the list even if it is solved by now */
    linkedProblem?: LinkedProblem | null;
}) {
    const router = useRouter();
    const [draft, setDraft] = useState<PostDraft>(initial ?? EMPTY);
    const [problems, setProblems] = useState<LinkedProblem[] | null>(null);
    const [uploading, setUploading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [newUploads, setNewUploads] = useState<string[]>([]);
    const set = (patch: Partial<PostDraft>) => setDraft((d) => ({ ...d, ...patch }));

    useEffect(() => {
        fetch("/api/community/my-problems")
            .then((r) => (r.ok ? r.json() : { problems: [] }))
            .then((d) => {
                const list: LinkedProblem[] = d.problems || [];
                if (linkedProblem && !list.some((p) => p.id === linkedProblem.id)) list.unshift(linkedProblem);
                setProblems(list);
            })
            .catch(() => setProblems([]));
    }, [linkedProblem]);

    const addPhotos = async (files: FileList | null) => {
        if (!files?.length) return;
        setError(null);
        const room = LIMITS.images - draft.images.length;
        if (room <= 0) return setError(`Up to ${LIMITS.images} photos.`);
        setUploading(true);
        try {
            const added: { path: string; url: string }[] = [];
            for (const file of [...files].slice(0, room)) {
                if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) throw new Error("Use a JPG, PNG or WebP photo.");
                if (file.size > 20 * 1024 * 1024) throw new Error("That photo is too large.");
                // Shrink to 1600 px on the long side (also drops location data), then check the 5 MB limit
                const small = dataUrlToBlob(await resizeImage(await readAsDataUrl(file), LIMITS.imageSide, LIMITS.imageSide, 0.85));
                if (small.size > LIMITS.imageBytes) throw new Error("A photo can be at most 5 MB.");
                const form = new FormData();
                form.append("file", small, "photo.jpg");
                const res = await fetch("/api/community/upload", { method: "POST", body: form });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.error || "Upload failed.");
                added.push({ path: data.path, url: data.url });
            }
            setNewUploads((u) => [...u, ...added.map((a) => a.path)]);
            setDraft((d) => ({ ...d, images: [...d.images, ...added] }));
        } catch (e) {
            setError(e instanceof Error ? e.message : "Upload failed.");
        } finally {
            setUploading(false);
        }
    };

    const removePhoto = (path: string) => {
        set({ images: draft.images.filter((i) => i.path !== path) });
        // Photos uploaded in this session and not saved yet are deleted now; saved ones go when the post is saved
        if (newUploads.includes(path)) fetch(`/api/community/upload?path=${encodeURIComponent(path)}`, { method: "DELETE" }).catch(() => {});
    };

    const toggleTag = (key: string) => {
        if (draft.tags.includes(key)) set({ tags: draft.tags.filter((t) => t !== key) });
        else if (draft.tags.length < LIMITS.tags) set({ tags: [...draft.tags, key] });
    };

    const save = async () => {
        setError(null);
        if (!draft.title.trim()) return setError("Write a title.");
        if (!draft.content.trim()) return setError("Write the post.");
        if (draft.postType === "problem" && !draft.problemId) return setError("Choose the problem you are solving.");
        setSaving(true);
        try {
            const res = await fetch(postId ? `/api/community/posts/${postId}` : "/api/community/posts", {
                method: postId ? "PATCH" : "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...draft, problemId: draft.postType === "problem" ? draft.problemId : null, images: draft.images.map((i) => i.path) }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "Could not save the post.");
            router.push(`/dashboard/community/${postId ?? data.id}`);
        } catch (e) {
            setError(e instanceof Error ? e.message : "Could not save the post.");
            setSaving(false);
        }
    };

    return (
        <div className="mx-auto max-w-3xl px-4 py-6">
            {postId ? (
                <Link href={`/dashboard/community/${postId}`} className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900">
                    <ArrowLeft className="h-4 w-4" /> Back to the post
                </Link>
            ) : (
                <BackToList />
            )}
            <h1 className="mb-5 text-2xl font-bold text-slate-900">{postId ? "Edit post" : "New post"}</h1>

            <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-5">
                <fieldset>
                    <legend className="mb-2 text-sm font-medium text-slate-900">Type</legend>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {POST_TYPES.map((t) => (
                            <button key={t.key} type="button" onClick={() => set({ postType: t.key })} aria-pressed={draft.postType === t.key}
                                className={`rounded-lg border px-3 py-2 text-left ${draft.postType === t.key ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 hover:bg-slate-50"}`}>
                                <div className="text-sm font-medium">{t.label}</div>
                                <div className={`text-[11px] leading-snug ${draft.postType === t.key ? "text-slate-300" : "text-slate-500"}`}>{t.hint}</div>
                            </button>
                        ))}
                    </div>
                </fieldset>

                {draft.postType === "problem" && (
                    <div>
                        <label htmlFor="post-problem" className="mb-1 block text-sm font-medium text-slate-900">Problem you are solving</label>
                        {problems === null ? (
                            <div className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>
                        ) : problems.length === 0 ? (
                            <p className="rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-600">
                                No problem in progress. Open a problem on Home first; problems you have solved cannot be linked.
                            </p>
                        ) : (
                            <select id="post-problem" value={draft.problemId ?? ""} onChange={(e) => set({ problemId: e.target.value || null })}
                                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm">
                                <option value="">Choose a problem…</option>
                                {problems.map((p) => (
                                    <option key={p.id} value={p.id}>{p.title}{p.difficulty ? ` · D${p.difficulty}` : ""}</option>
                                ))}
                            </select>
                        )}
                        <p className="mt-1 text-xs text-slate-500">People who have not solved it yet see your post hidden until they choose to open it.</p>
                    </div>
                )}

                <div>
                    <label htmlFor="post-title" className="mb-1 block text-sm font-medium text-slate-900">Title</label>
                    <Input id="post-title" value={draft.title} maxLength={LIMITS.title} onChange={(e) => set({ title: e.target.value })}
                        placeholder={draft.postType === "external" ? "e.g. A functional equation from an old olympiad" : "What is your question or topic?"} />
                </div>

                <div>
                    <label htmlFor="post-content" className="mb-1 block text-sm font-medium text-slate-900">
                        {draft.postType === "external" ? "The problem and your question" : "Post"}
                    </label>
                    <MathTextEditor id="post-content" label="Post" value={draft.content} onChange={(v) => set({ content: v })} rows={10} maxLength={LIMITS.content}
                        placeholder={draft.postType === "external"
                            ? "Write the problem (use ∑ LaTeX for formulas) or add a photo of it, then what you tried."
                            : "Write your post. Use ∑ LaTeX for formulas, e.g. $x^2 + 1$."} />
                </div>

                <div>
                    <div className="mb-1 flex items-center justify-between">
                        <span className="text-sm font-medium text-slate-900">Photos <span className="font-normal text-slate-500">({draft.images.length}/{LIMITS.images})</span></span>
                        <label className={`inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-sm text-slate-700 hover:bg-slate-50 ${draft.images.length >= LIMITS.images || uploading ? "pointer-events-none opacity-50" : ""}`}>
                            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />} Add photo
                            <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e) => { addPhotos(e.target.files); e.target.value = ""; }} />
                        </label>
                    </div>
                    {draft.images.length > 0 ? (
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            {draft.images.map((img) => (
                                <div key={img.path} className="relative overflow-hidden rounded-md border border-slate-200 bg-slate-50">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={img.url} alt="Attached photo" className="h-28 w-full object-cover" />
                                    <button type="button" onClick={() => removePhoto(img.path)} aria-label="Remove photo"
                                        className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white hover:bg-black/80"><X className="h-3.5 w-3.5" /></button>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="text-xs text-slate-500">JPG, PNG or WebP, up to {LIMITS.images}. Photos are made smaller before upload, and location data is removed.</p>
                    )}
                </div>

                <fieldset>
                    <legend className="mb-2 text-sm font-medium text-slate-900">Fields <span className="font-normal text-slate-500">(up to {LIMITS.tags}, optional)</span></legend>
                    <div className="flex flex-wrap gap-1.5">
                        {FIELD_TAGS.map((t) => {
                            const on = draft.tags.includes(t.key);
                            return (
                                <button key={t.key} type="button" onClick={() => toggleTag(t.key)} aria-pressed={on}
                                    disabled={!on && draft.tags.length >= LIMITS.tags}
                                    className={`rounded-full border px-2.5 py-1 text-xs ${on ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40"}`}>
                                    {t.label}
                                </button>
                            );
                        })}
                    </div>
                </fieldset>

                {error && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

                <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={() => router.back()} disabled={saving}>Cancel</Button>
                    <Button type="button" onClick={save} disabled={saving || uploading}>
                        {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{postId ? "Save changes" : "Post"}
                    </Button>
                </div>
            </div>
        </div>
    );
}
