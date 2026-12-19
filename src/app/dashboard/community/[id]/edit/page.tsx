"use client";

import { use, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import PostEditor, { type PostDraft } from "@/components/community/PostEditor";
import type { LinkedProblem, PostDetail } from "@/lib/communityShared";

export default function EditPostPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    const [state, setState] = useState<{ draft: PostDraft; problem: LinkedProblem | null } | "error" | null>(null);

    useEffect(() => {
        fetch(`/api/community/posts/${id}`)
            .then((r) => (r.ok ? r.json() : Promise.reject()))
            .then(({ post }: { post: PostDetail }) => {
                if (!post.isMine || post.deleted) return setState("error");
                setState({
                    draft: { title: post.title, content: post.content, postType: post.postType, tags: post.tags, problemId: post.problem?.id ?? null, images: post.images },
                    problem: post.problem,
                });
            })
            .catch(() => setState("error"));
    }, [id]);

    return (
        <div className="min-h-screen bg-slate-50">
            {state === null && <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>}
            {state === "error" && <p className="py-20 text-center text-sm text-slate-500">This post cannot be edited.</p>}
            {state && state !== "error" && <PostEditor postId={id} initial={state.draft} linkedProblem={state.problem} />}
        </div>
    );
}
