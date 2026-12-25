"use client";
// Community post list (rewritten 2026-12-19): search, field tag, sort (latest, popular, unanswered) and pages.
// Posts linked to a problem the reader has not solved show no preview text ("spoiler").
// Round 2 (2026-12-20): "Solved" badge and an "Unsolved" sort for questions; admins also see hidden posts, marked.
// Compact (2026-12-20): each post is two lines (badges, title, one line of text / author, time, fields, problem,
// numbers); the tab's own heading is gone (the tab already names it) and "New post" sits on the tools row.

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/admin/Pagination";
import { Loader2, MessageSquare, Heart, Eye, ImageIcon, EyeOff, Plus, Search, CheckCircle2, ShieldAlert } from "lucide-react";
import { FIELD_TAGS, postTypeLabel, tagLabel, timeAgo, type PostSummary } from "@/lib/communityShared";

/** Address parts the list keeps (search, field, sort, page, page size), so "back" from a post returns to the same list */
export const COMMUNITY_LIST_PARAMS = ["q", "field", "sort", "p", "size"];
/** The list's address, saved for the "Back to the list" links on a post */
export const LIST_URL_KEY = "community:list-url";
const PAGE_SIZES = [10, 20, 50, 100];

const SORTS = [
    { key: "latest", label: "Latest" },
    { key: "popular", label: "Popular" },
    { key: "unanswered", label: "No comments yet" },
    { key: "unsolved", label: "Unsolved" },
];

export default function Discussions({ type, description }: { type: string; description: string }) {
    // Discussions have no accepted answer, so "Unsolved" is only for the question tabs
    const sorts = type === "discussion" ? SORTS.filter((s) => s.key !== "unsolved") : SORTS;
    const [posts, setPosts] = useState<PostSummary[]>([]);
    const [total, setTotal] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [query, setQuery] = useState("");
    const [search, setSearch] = useState("");
    const [tag, setTag] = useState("");
    const [sort, setSort] = useState("latest");
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);
    const [ready, setReady] = useState(false);

    // Start from the address (coming back from a post), then keep the address in step with the list
    useEffect(() => {
        const sp = new URLSearchParams(window.location.search);
        const q = sp.get("q") || "";
        setQuery(q);
        setSearch(q);
        const field = sp.get("field") || "";
        if (FIELD_TAGS.some((t) => t.key === field)) setTag(field);
        const s = sp.get("sort") || "";
        if (SORTS.some((x) => x.key === s) && !(s === "unsolved" && type === "discussion")) setSort(s);
        const size = Number(sp.get("size"));
        if (PAGE_SIZES.includes(size)) setPageSize(size);
        const p = Math.floor(Number(sp.get("p")));
        if (p > 1) setPage(p);
        setReady(true);
    }, [type]);

    useEffect(() => {
        if (!ready) return;
        const sp = new URLSearchParams(window.location.search);
        const set = (k: string, v: string, empty: string) => (v && v !== empty ? sp.set(k, v) : sp.delete(k));
        set("q", search, "");
        set("field", tag, "");
        set("sort", sort, "latest");
        set("p", String(page), "1");
        set("size", String(pageSize), "20");
        const next = `${window.location.pathname}${sp.size ? `?${sp}` : ""}`;
        if (next !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(window.history.state, "", next);
        try { sessionStorage.setItem(LIST_URL_KEY, next); } catch { /* private mode */ }
    }, [ready, search, tag, sort, page, pageSize]);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const sp = new URLSearchParams({ type, sort, page: String(page), pageSize: String(pageSize) });
            if (search) sp.set("q", search);
            if (tag) sp.set("tag", tag);
            const res = await fetch(`/api/community/posts?${sp}`);
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "Could not load posts.");
            setPosts(data.posts || []);
            setTotal(data.total || 0);
        } catch (e) {
            setError(e instanceof Error ? e.message : "Could not load posts.");
        } finally {
            setLoading(false);
        }
    }, [type, sort, page, pageSize, search, tag]);

    useEffect(() => { if (ready) load(); }, [ready, load]);
    // A new filter starts at page 1
    const changeSort = (s: string) => { setSort(s); setPage(1); };
    const changeTag = (t: string) => { setTag(t); setPage(1); };
    const changeSearch = (q: string) => { setSearch(q); setPage(1); };
    const changePageSize = (n: number) => { setPageSize(n); setPage(1); };

    const totalPages = Math.max(1, Math.ceil(total / pageSize));

    return (
        <div className="space-y-3">
            <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); changeSearch(query.trim()); }}>
                <div className="relative min-w-48 flex-1">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                    <Input aria-label="Search posts" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search titles and text" className="pl-8" />
                </div>
                <select aria-label="Field" value={tag} onChange={(e) => changeTag(e.target.value)} className="h-9 rounded-md border border-slate-200 bg-white px-2 text-sm">
                    <option value="">All fields</option>
                    {FIELD_TAGS.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
                </select>
                {/* Same segmented buttons as the Problems filters (UX audit 2026-12-25, M2) */}
                <div className="flex max-w-full overflow-x-auto rounded-md border border-slate-300" role="group" aria-label="Sort">
                    {sorts.map((s) => (
                        <button key={s.key} type="button" onClick={() => changeSort(s.key)} aria-pressed={sort === s.key}
                            className={`whitespace-nowrap border-l border-slate-300 px-2.5 py-1.5 text-sm first:border-l-0 sm:px-3 ${sort === s.key ? "bg-slate-900 text-white" : "bg-white text-slate-600 hover:bg-slate-50"}`}>{s.label}</button>
                    ))}
                </div>
                {search && <button type="button" onClick={() => { setQuery(""); changeSearch(""); }} className="text-xs text-slate-500 underline">Clear search</button>}
                <Button asChild size="sm" className="ml-auto">
                    <Link href={`/dashboard/community/new${type !== "all" ? `?type=${type}` : ""}`}><Plus className="mr-1 h-4 w-4" /> New post</Link>
                </Button>
            </form>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/60 px-4 py-1.5 text-xs text-slate-500">
                    <span className="truncate">{description}</span>
                    {!loading && !error && <span className="shrink-0">{total} {total === 1 ? "post" : "posts"}</span>}
                </div>
                {loading ? (
                    <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>
                ) : error ? (
                    <p className="py-16 text-center text-sm text-red-600">{error}</p>
                ) : posts.length === 0 ? (
                    <div className="py-16 text-center text-sm text-slate-500">
                        {search || tag ? "No posts match." : "No posts yet. Start the first one."}
                    </div>
                ) : (
                    <ul className="divide-y divide-slate-100">
                        {posts.map((post) => (
                            <li key={post.id}>
                                <Link href={`/dashboard/community/${post.id}`} onClick={() => { try { sessionStorage.setItem("community:opened-from-list", post.id); } catch { /* private mode */ } }} className="block px-4 py-2.5 transition-colors hover:bg-slate-50">
                                    <div className="flex min-w-0 items-center gap-1.5">
                                        {type === "all" && <Badge variant="secondary" className="shrink-0 px-1.5 py-0 text-[11px] font-normal">{postTypeLabel(post.postType)}</Badge>}
                                        {post.solved && <Badge className="shrink-0 gap-1 bg-emerald-600 px-1.5 py-0 text-[11px] font-normal hover:bg-emerald-600"><CheckCircle2 className="h-3 w-3" />Solved</Badge>}
                                        {post.hidden && <Badge variant="outline" className="shrink-0 gap-1 border-amber-300 px-1.5 py-0 text-[11px] font-normal text-amber-700"><ShieldAlert className="h-3 w-3" />Hidden</Badge>}
                                        <h3 className="min-w-0 shrink truncate text-[15px] font-semibold text-slate-900">{post.title}</h3>
                                        {post.spoiler ? (
                                            <span className="hidden min-w-0 flex-1 items-center gap-1 truncate text-[13px] text-slate-400 md:flex" title="Hidden until you solve the problem (you can still open it)"><EyeOff className="h-3.5 w-3.5 shrink-0" /> hidden until you solve it</span>
                                        ) : post.excerpt ? (
                                            <span className="hidden min-w-0 flex-1 truncate text-[13px] text-slate-500 md:block">— {post.excerpt}</span>
                                        ) : null}
                                    </div>
                                    <div className="mt-1 flex items-center justify-between gap-3 text-xs text-slate-500">
                                        <div className="flex min-w-0 items-center gap-1.5">
                                            <Avatar className="h-4 w-4 shrink-0">
                                                <AvatarImage src={post.authorImage || undefined} />
                                                <AvatarFallback className="text-[9px]">{post.authorName.charAt(0)}</AvatarFallback>
                                            </Avatar>
                                            <span className="max-w-[10rem] shrink-0 truncate font-medium text-slate-700">{post.authorName}</span>
                                            <span className="shrink-0">· {timeAgo(post.createdAt)}</span>
                                            {post.tags.length > 0 && <span className="shrink-0">· {post.tags.map(tagLabel).join(", ")}</span>}
                                            {post.problem && <span className="min-w-0 truncate">· {post.problem.title}</span>}
                                        </div>
                                        <div className="flex shrink-0 items-center gap-3">
                                            {post.imageCount > 0 && <span className="flex items-center gap-1" title="Photos"><ImageIcon className="h-3.5 w-3.5" />{post.imageCount}</span>}
                                            <span className="flex items-center gap-1" title="Views"><Eye className="h-3.5 w-3.5" />{post.views}</span>
                                            <span className={`flex items-center gap-1 ${post.isLiked ? "text-red-500" : ""}`} title="Likes"><Heart className={`h-3.5 w-3.5 ${post.isLiked ? "fill-current" : ""}`} />{post.likesCount}</span>
                                            <span className="flex items-center gap-1" title="Comments"><MessageSquare className="h-3.5 w-3.5" />{post.commentsCount}</span>
                                        </div>
                                    </div>
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
                {total > 0 && (
                    <div className="border-t border-slate-100 px-3 py-2">
                        <Pagination currentPage={page} pageSize={pageSize} totalCount={total} totalPages={totalPages} disabled={loading}
                            onPageChange={setPage} onPageSizeChange={changePageSize} itemLabel="posts" id="community-page" />
                    </div>
                )}
            </div>
        </div>
    );
}
