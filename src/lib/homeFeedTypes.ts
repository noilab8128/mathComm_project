// What GET /api/home returns (built in src/lib/homeFeed.ts, shown by src/components/home/HomeDashboard.tsx).

export interface FeedStep {
  id: string;
  label: string; // "Step 1", "Bridge", "Challenge"
  difficulty: number;
  solved: boolean;
}

export interface FeedLadder {
  /** The ladder's main problem (Challenge) */
  id: string;
  name: string;
  topic: string;
  categoryPath: string | null;
  /** Study order, Challenge last */
  steps: FeedStep[];
  solvedCount: number;
  /** First unsolved step; null when every step is solved */
  next: FeedStep | null;
}

export type PickKind = "level" | "stretch" | "explore" | "more";

export interface FeedPick {
  ladder: FeedLadder;
  kind: PickKind;
  reasons: string[];
}

export interface ContinueItem {
  kind: "resume" | "ladder" | "first-step" | "recommended";
  problem: { id: string; title: string; difficulty: number; categoryPath: string | null; content: string | null };
  ladder: FeedLadder | null;
  stepLabel: string | null;
  startedAt: string | null;
  reasons: string[];
}

export interface MyLadder {
  ladder: FeedLadder;
  lastActiveAt: string;
}

export interface RetryItem {
  id: string;
  name: string;
  stepLabel: string | null;
  difficulty: number;
  topic: string;
  wrongCount: number;
  lastTriedAt: string;
}

export interface TodayInfo {
  /** Problems solved today (Korean date) */
  solvedToday: number;
  goal: number;
  currentStreak: number;
  longestStreak: number;
  /** Already counted for the streak today */
  activeToday: boolean;
  /** XP from solving since Monday 00:00 Korea time, and the weekly goal (2026-12-30) */
  weekXp: number;
  weekGoal: number;
}

export interface FieldInfo {
  id: number;
  name: string;
  rp: number;
  tier: string;
  /** Level the student chose when signing up (1-10), if any */
  chosenLevel: number | null;
  /** Difficulty the recommendations aim at in this field */
  target: number;
  /** Where the target comes from */
  targetFrom: "solved" | "chosen" | "default";
  solved: number;
  answered: number;
  accuracy: number | null;
  interested: boolean;
  weakest: boolean;
}

export interface CommunityNote {
  id: string;
  kind: "comment" | "reply" | "accepted" | "hidden";
  postId: string | null;
  commentId: string | null;
  postTitle: string;
  actorName: string | null;
  createdAt: string;
  read: boolean;
}

export interface CommunityPostLink {
  postId: string;
  title: string;
  problemName: string;
  createdAt: string;
  commentsCount: number;
}

export interface QueueEntry {
  /** The problem id saved in the queue (used to remove it) */
  queuedId: string;
  ladder: FeedLadder;
}

export interface HomeFeed {
  stage: "new" | "regular" | "heavy";
  hasInterests: boolean;
  startedAny: boolean;
  solvedCount: number;
  continue: ContinueItem | null;
  forYou: FeedPick[];
  myLadders: MyLadder[];
  retry: RetryItem[];
  queue: QueueEntry[];
  today: TodayInfo;
  fields: FieldInfo[];
  community: { unread: number; notes: CommunityNote[]; posts: CommunityPostLink[] };
  newLadders: { thisWeek: boolean; items: { ladder: FeedLadder; addedAt: string }[] };
  ladderCount: number;
}
