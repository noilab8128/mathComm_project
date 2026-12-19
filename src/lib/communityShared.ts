// Community, shared by the browser and the server (2026-12-19, round 1).
// Post types, field tags, limits and the safe text-to-HTML used for posts and comments.

export const POST_TYPES = [
    { key: "problem", label: "Site problem", hint: "A question about a problem you are solving here" },
    { key: "external", label: "Outside problem", hint: "A problem from a book, a contest or anywhere else" },
    { key: "concept", label: "Concept Q&A", hint: "Questions about ideas, theorems and methods" },
    { key: "discussion", label: "Discussion", hint: "Anything else about math and learning" },
] as const;
export type PostType = (typeof POST_TYPES)[number]["key"];
export const isPostType = (v: unknown): v is PostType => POST_TYPES.some((t) => t.key === v);
export const postTypeLabel = (v: string) => POST_TYPES.find((t) => t.key === v)?.label ?? "Discussion";

/** Field tags: the same two letters as the problem codes (src/lib/problemCodes.ts) */
export const FIELD_TAGS = [
    { key: "AL", label: "Algebra" },
    { key: "GE", label: "Geometry" },
    { key: "AN", label: "Analysis" },
    { key: "NT", label: "Number theory" },
    { key: "CO", label: "Combinatorics" },
    { key: "PS", label: "Probability & statistics" },
    { key: "OP", label: "Optimization" },
    { key: "NA", label: "Numerical analysis" },
    { key: "CR", label: "Cryptography" },
    { key: "GT", label: "Game theory" },
] as const;
export const tagLabel = (k: string) => FIELD_TAGS.find((t) => t.key === k)?.label ?? k;

export const LIMITS = {
    title: 150,
    content: 20000,
    comment: 5000,
    tags: 3,
    images: 4,
    imageBytes: 5 * 1024 * 1024,
    imageSide: 1600,
    excerpt: 220,
} as const;

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const IMAGE_BUCKET = "community-images";

/** Public address of a stored photo (bucket is public; file names are random) */
export function imageUrl(path: string): string {
    const base = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
    return `${base}/storage/v1/object/public/${IMAGE_BUCKET}/${path}`;
}

/** Text as safe HTML for MathPreview: tags are escaped, line breaks kept; MathJax still renders $…$ */
export function mathTextToHtml(text: string): string {
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/\n/g, "<br/>");
}

export function timeAgo(iso: string): string {
    const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return "just now";
    const m = Math.floor(s / 60);
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    const d = Math.floor(h / 24);
    if (d < 30) return `${d}d ago`;
    return new Date(iso).toLocaleDateString();
}

/** One linked problem as shown on a post */
export interface LinkedProblem {
    id: string;
    title: string;
    difficulty: number | null;
    category: string | null;
}

export interface PostSummary {
    id: string;
    title: string;
    excerpt: string;
    postType: PostType;
    tags: string[];
    problem: LinkedProblem | null;
    spoiler: boolean;
    imageCount: number;
    authorName: string;
    authorImage: string | null;
    createdAt: string;
    editedAt: string | null;
    views: number;
    likesCount: number;
    commentsCount: number;
    isLiked: boolean;
}

export interface PostDetail extends Omit<PostSummary, "excerpt" | "imageCount"> {
    content: string;
    images: { path: string; url: string }[];
    authorId: string;
    isMine: boolean;
    canDelete: boolean;
    deleted: boolean;
}

export interface CommentItem {
    id: string;
    parentId: string | null;
    content: string;
    authorId: string;
    authorName: string;
    authorImage: string | null;
    replyToName: string | null;
    createdAt: string;
    editedAt: string | null;
    deleted: boolean;
    likesCount: number;
    isLiked: boolean;
    isMine: boolean;
    canDelete: boolean;
}
