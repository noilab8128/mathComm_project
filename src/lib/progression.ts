export const TIERS = [
  { name: 'Bronze III', minRP: 0 },
  { name: 'Bronze II', minRP: 300 },
  { name: 'Bronze I', minRP: 600 },
  { name: 'Silver III', minRP: 1000 },
  { name: 'Silver II', minRP: 1600 },
  { name: 'Silver I', minRP: 2300 },
  { name: 'Gold III', minRP: 3000 },
  { name: 'Gold II', minRP: 4200 },
  { name: 'Gold I', minRP: 5500 },
  { name: 'Diamond III', minRP: 7000 },
  { name: 'Diamond II', minRP: 9500 },
  { name: 'Diamond I', minRP: 12000 },
  { name: 'Master', minRP: 15000 },
];

/**
 * Calculates the tier name based on the given Ranking Points (RP).
 * @param rp The current Ranking Points.
 * @returns The corresponding tier name.
 */
export function calculateTier(rp: number): string {
  let currentTier = TIERS[0].name;
  for (const tier of TIERS) {
    if (rp >= tier.minRP) {
      currentTier = tier.name;
    } else {
      break;
    }
  }
  return currentTier;
}

/**
 * Calculates the user's level based on their total Experience Points (XP).
 * Using a slow-growth curve: Level = floor(sqrt(XP / 100)) + 1
 * Level 1 = 0 XP
 * Level 2 = 100 XP
 * Level 10 = 8,100 XP
 * Level 30 = 84,100 XP
 * @param xp The total Experience Points.
 * @returns The calculated level.
 */
export function calculateLevel(xp: number): number {
  if (xp <= 0) return 1;
  return Math.floor(Math.sqrt(xp / 100)) + 1;
}

/**
 * Calculates the XP and RP earned for a problem submission.
 * @param difficulty The difficulty of the problem (1-10).
 * @param isCorrect Whether the submission was correct.
 * @param isFirstConqueror Whether the user is one of the first few to solve it.
 * @returns Object containing xpEarned and rpEarned.
 */
export function calculateRewards(
  difficulty: number,
  isCorrect: boolean,
  isFirstConqueror: boolean = false
): { xpEarned: number; rpEarned: number } {
  // Guard against invalid difficulties
  const safeDiff = Math.max(1, Math.min(10, difficulty || 1));

  let xpEarned = 0;
  let rpEarned = 0;

  if (isCorrect) {
    // XP: Base 10 + (Difficulty * 5)
    xpEarned = 10 + safeDiff * 5;

    // RP: Base Difficulty * 10
    rpEarned = safeDiff * 10;

    // Bonus RP for first conquerors (+50%)
    if (isFirstConqueror) {
      rpEarned = Math.floor(rpEarned * 1.5);
    }
  } else {
    // Meaningful attempt (incorrect)
    xpEarned = 2;
    rpEarned = 0; // RP is only earned for correct solutions
  }

  return { xpEarned, rpEarned };
}

/** A date as YYYY-MM-DD in Korea, the site's day */
export function koreanDay(at: number = Date.now()): string {
  return new Date(at + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/**
 * Days in a row with activity, when an answer is saved (2026-12-20; until then nothing set current_streak, so it was
 * always 0): the same day keeps the streak (at least 1), the next day adds one, a missed day starts again at 1.
 */
export function nextStreak(lastDay: string | null | undefined, current: number, longest: number, now = Date.now()) {
  const today = koreanDay(now);
  const yesterday = koreanDay(now - 24 * 60 * 60 * 1000);
  const streak = lastDay === today ? Math.max(1, current) : lastDay === yesterday ? current + 1 : 1;
  return { today, current: streak, longest: Math.max(longest, streak) };
}

/** The streak to show: the saved one while the last active day is today or yesterday, otherwise 0 (it has ended) */
export function liveStreak(lastDay: string | null | undefined, current: number, now = Date.now()): number {
  return lastDay === koreanDay(now) || lastDay === koreanDay(now - 24 * 60 * 60 * 1000) ? current : 0;
}

// ---- Points policy (2026-12-30) --------------------------------------------------------------------------------
// RP = skill: decides tiers and the Leaderboard. XP = effort: decides the Level, the weekly goal and what a new
// account may post in Community. Neither is ever spent.

/** Home's weekly goal: about four Medium problems (a difficulty-5 problem gives 35 XP) */
export const WEEKLY_XP_GOAL = 150;

/** XP needed before photos and web addresses are allowed in Community (about two solved problems); staff are exempt */
export const COMMUNITY_TRUST_XP = 50;

/** The start of this week, Monday 00:00 in Korea (the site's day, as for streaks), as an ISO time */
export function koreanWeekStart(now: number = Date.now()): string {
  const kst = new Date(now + 9 * 60 * 60 * 1000);
  const daysSinceMonday = (kst.getUTCDay() + 6) % 7;
  const mondayKst = Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate() - daysSinceMonday);
  return new Date(mondayKst - 9 * 60 * 60 * 1000).toISOString();
}

/**
 * Guessing guard (2026-12-30): RP for a first correct answer shrinks after repeated wrong answers to that problem.
 * Up to WRONG_FREE wrong answers cost nothing; each one after that takes 20% off, down to 40%. XP is not reduced.
 * The database function does the same (supabase/sql/points_policy_2026_12_30.sql); keep both in step.
 */
export const RP_WRONG_FREE = 2;
export const RP_WRONG_STEP_PCT = 20;
export const RP_WRONG_FLOOR_PCT = 40;
/** Whole percentages, so the app and the database round the same way */
export function rpPercentAfterWrong(wrongBefore: number): number {
  return Math.max(RP_WRONG_FLOOR_PCT, 100 - RP_WRONG_STEP_PCT * Math.max(0, wrongBefore - RP_WRONG_FREE));
}
export function rpAfterWrongAnswers(rp: number, wrongBefore: number): number {
  return Math.floor((rp * rpPercentAfterWrong(wrongBefore)) / 100);
}
