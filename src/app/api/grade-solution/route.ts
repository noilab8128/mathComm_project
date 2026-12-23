import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { recordSubmission } from "@/lib/submissions";
import { rateLimit } from "@/lib/rate-limit";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { storedAnswer } from "@/lib/answers";
import { canAnswerProblem } from "@/lib/problemAccess";
import { buildGraderPrompt, wrapStudentSolution } from "@/lib/graderPrompt";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// Each grading is a paid OpenAI call: signed-in students only, a few per 10 minutes, and a size limit.
const gradeLimiter = rateLimit({ windowMs: 10 * 60 * 1000, maxRequests: 10 });
const MAX_SOLUTION = 20000; // same as the explanation limit of /api/check-answer

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Please sign in to submit a solution.' }, { status: 401 });
    }
    if (!gradeLimiter.check(`grade-solution:${session.user.id}`).success) {
      return NextResponse.json(
        { error: 'Too many submissions in a short time. Take a moment and try again in a few minutes.' },
        { status: 429 }
      );
    }

    const { problemId, studentSolution } = await request.json();
    if (typeof problemId !== 'string' || !problemId || typeof studentSolution !== 'string' || !studentSolution.trim()) {
      return NextResponse.json({ error: 'A problem and a solution are required' }, { status: 400 });
    }
    if (studentSolution.length > MAX_SOLUTION) {
      return NextResponse.json(
        { error: `The solution is too long (at most ${MAX_SOLUTION.toLocaleString('en')} characters).` },
        { status: 400 }
      );
    }

    // Hidden problems (new, rejected) cannot be answered by students, even with a known id (2026-12-23)
    if (!(await canAnswerProblem(problemId, session.user.role))) {
      return NextResponse.json({ error: 'Problem not found' }, { status: 404 });
    }

    // The problem text comes from the database, not from the browser, so the grader always sees the real problem
    // (a request could otherwise send any text and have it graded against the problem's id).
    const [{ data: problem, error: problemError }, { data: solutions, error: solutionsError }] = await Promise.all([
      supabaseAdmin.from('problems').select('content').eq('id', problemId).maybeSingle(),
      supabaseAdmin.from('solutions').select('content, sequence_order').eq('problem_id', problemId),
    ]);
    if (problemError) throw problemError;
    if (solutionsError) throw solutionsError;
    if (!problem?.content) {
      return NextResponse.json({ error: 'Problem not found' }, { status: 404 });
    }
    const problemContent = problem.content;

    // A problem with a number answer is checked by its number (/api/check-answer), never by AI: the AI accepted
    // wrong but confident proofs and obeyed instructions written in the solution (test 2026-12-23). Nothing is
    // saved and OpenAI is not called; the student is asked for the number (the explanation is saved with it).
    if (storedAnswer(solutions || [])) {
      return NextResponse.json(
        {
          error: 'This problem has a number answer. Type your final number in the answer box and submit again; your explanation is saved with it.',
          needsNumber: true,
        },
        { status: 422 }
      );
    }
    // Proof problems: the reference solution is given to the grader (never shown to the student)
    const reference = [...(solutions || [])]
      .sort((a, b) => (a.sequence_order ?? 0) - (b.sequence_order ?? 0))
      .map((s) => s.content)
      .join('\n\n---\n\n')
      .trim();

    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json(
        { error: 'OpenAI API key is not configured' },
        { status: 500 }
      );
    }

    const systemPrompt = buildGraderPrompt(problemContent, reference);

    const response = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        { role: 'system', content: systemPrompt },
        // The student's text is data inside tags, in its own message, not part of the instructions
        { role: 'user', content: wrapStudentSolution(studentSolution) },
      ],
      response_format: { type: 'json_object' },
      max_tokens: 2000,
      temperature: 0.3, // Lower temperature for more consistent grading
    });

    const resultString = response.choices[0]?.message?.content;

    if (!resultString) {
      return NextResponse.json(
        { error: 'No grading result generated' },
        { status: 500 }
      );
    }

    const gradingResult = JSON.parse(resultString);
    // Only a real true counts (not "true", 1, or a missing field)
    gradingResult.isCorrect = gradingResult.isCorrect === true;

    // PERSISTENCE LOGIC (shared with /api/check-answer, see lib/submissions.ts)
    try {
      if (session?.user?.id) {
        await recordSubmission({
          userId: session.user.id,
          problemId,
          submittedAnswer: studentSolution,
          gradingResult,
          totalScore: gradingResult.totalScore,
          isCorrect: gradingResult.isCorrect,
          // XP only for the first correct solution, like the number answers (/api/check-answer): later
          // submissions after "solve again" and wrong attempts are saved but give no XP (decision 2026-11-20).
          rewardRepeatSolves: false,
          rewardWrongAnswers: false,
        });
      }
    } catch (persistError) {
      console.error('[PERSISTENCE ERROR] Error in submission logging flow:', persistError);
    }

    return NextResponse.json({
      success: true,
      gradingResult,
    });

  } catch (error: unknown) {
    const err = error as { message?: string, response?: { data?: unknown } };
    console.error('Grading API Error:', err);
    return NextResponse.json(
      {
        error: err.message || 'Failed to grade solution',
        details: err.response?.data || null,
      },
      { status: 500 }
    );
  }
}
