// Community, shared by the browser and the server (2026-12-19 round 1; 2026-12-20 round 2: reports, hiding,
// notifications, accepted answer). Post types, field tags, limits and the safe text-to-HTML for posts and comments.

export const POST_TYPES = [
    { key: "problem", label: "Site problem", hint: "A question about a problem you are solving here" },
    { key: "external", label: "Outside problem", hint: "A problem from a book, a contest or anywhere else" },
    { key: "concept", label: "Concept Q&A", hint: "Questions about ideas, theorems and methods" },
    { key: "discussion", label: "Discussion", hint: "Anything else about math and learning" },
] as const;
export type PostType = (typeof POST_TYPES)[number]["key"];
export const isPostType = (v: unknown): v is PostType => POST_TYPES.some((t) => t.key === v);
export const postTypeLabel = (v: string) => POST_TYPES.find((t) => t.key === v)?.label ?? "Discussion";
/** Question posts can mark one comment as the accepted answer ("Solved"); discussions cannot */
export const QUESTION_TYPES: readonly PostType[] = ["problem", "external", "concept"];
export const isQuestionType = (v: string) => (QUESTION_TYPES as readonly string[]).includes(v);

export const REPORT_REASONS = [
    { key: "spam", label: "Spam or advertising" },
    { key: "abuse", label: "Rude, hurtful or unsafe" },
    { key: "spoiler", label: "Gives away an answer without warning" },
    { key: "wrong", label: "Wrong or misleading math" },
    { key: "other", label: "Something else" },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]["key"];
export const isReportReason = (v: unknown): v is ReportReason => REPORT_REASONS.some((r) => r.key === v);
export const reportReasonLabel = (v: string) => REPORT_REASONS.find((r) => r.key === v)?.label ?? v;
/** Reports from this many different people hide a post or comment until an admin looks at it */
export const AUTO_HIDE_REPORTS = 3;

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
    reportDetails: 500,
} as const;

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/** A web address in text ("https://…", "http://…", "www.…"): held back for brand-new accounts (2026-12-30) */
export function hasWebAddress(text: string): boolean {
    return /\bhttps?:\/\/|\bwww\.[a-z0-9-]/i.test(text);
}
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
    /** A question post with an accepted answer */
    solved: boolean;
    /** Hidden by a moderator or by reports (only its author and admins still see it) */
    hidden: boolean;
}

export interface PostDetail extends Omit<PostSummary, "excerpt" | "imageCount"> {
    content: string;
    images: { path: string; url: string }[];
    authorId: string;
    isMine: boolean;
    canDelete: boolean;
    deleted: boolean;
    acceptedCommentId: string | null;
    /** The author of a question post may accept one answer */
    canAccept: boolean;
    canReport: boolean;
    /** The reader is an admin: sees hidden posts and comments and can hide them */
    canModerate: boolean;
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
    /** Hidden by a moderator or by reports; others see only a placeholder */
    hidden: boolean;
    canReport: boolean;
}

export interface NotificationItem {
    id: string;
    kind: "comment" | "reply" | "accepted" | "hidden";
    postId: string | null;
    postTitle: string;
    commentId: string | null;
    actorName: string | null;
    createdAt: string;
    read: boolean;
}

export function notificationText(n: Pick<NotificationItem, "kind" | "actorName" | "postTitle">): string {
    const who = n.actorName || "Someone";
    switch (n.kind) {
        case "comment": return `${who} commented on your post "${n.postTitle}"`;
        case "reply": return `${who} replied to you in "${n.postTitle}"`;
        case "accepted": return `${who} accepted your answer in "${n.postTitle}"`;
        case "hidden": return `A moderator hid your writing in "${n.postTitle}"`;
    }
}
