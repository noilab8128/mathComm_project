// What GET /api/skill-tree sends (src/lib/skillTreeFeed.ts). Shared by the server and the Skill Tree page.

export interface SkillFeedStep {
    id: string;
    /** "Step 1", "Bridge", "Challenge" */
    label: string;
    difficulty: number;
    /** Category ids: field, area, topic (category_level1..3) */
    c: [number | null, number | null, number | null];
}

export interface SkillFeedLadder {
    /** The Challenge's id */
    id: string;
    name: string;
    /** In study order; the last one is the Challenge */
    steps: SkillFeedStep[];
}

export interface SkillTreeFeed {
    ladders: SkillFeedLadder[];
    solvedIds: string[];
    /** Ladder problems the student has opened */
    startedIds: string[];
    /** Per problem answered at least once: [answers given, correct answers] */
    tries: Record<string, [number, number]>;
    /** Per solved problem: wrong answers before the first correct one */
    wrongBeforeSolve: Record<string, number>;
    /** Challenges the student solved among the first few students (Trailblazer badge) */
    trailblazerIds: string[];
    /** The student's fields of interest (level-1 category names), also used by Home's recommendations */
    interests: string[];
    /** Where the student is: the same choice as the Home page's Continue card, without recommendations */
    here: { problemId: string; ladderId: string } | null;
}
