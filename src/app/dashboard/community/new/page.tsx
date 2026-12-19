"use client";

import { useEffect, useState } from "react";
import PostEditor, { type PostDraft } from "@/components/community/PostEditor";
import { isPostType } from "@/lib/communityShared";

export default function NewPostPage() {
    // ?type=external etc. comes from the tab the list was on
    const [initial, setInitial] = useState<PostDraft | null>(null);
    useEffect(() => {
        const t = new URLSearchParams(window.location.search).get("type");
        setInitial({ title: "", content: "", postType: isPostType(t) ? t : "discussion", tags: [], problemId: null, images: [] });
    }, []);
    return <div className="min-h-screen bg-slate-50">{initial && <PostEditor initial={initial} />}</div>;
}
