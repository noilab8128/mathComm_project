// /llms.txt: a short plain-text guide to the site for AI search tools (https://llmstxt.org).
// Keep it in step with the landing page and the public pages listed here.
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

export function GET() {
    const u = (path: string) => `${SITE_URL}${path}`;
    const body = `# ${SITE_NAME}

> ${SITE_DESCRIPTION}

Math Quest is a competition mathematics practice site for learners worldwide, run by M&B Math LLC.
Each problem is a ladder: a few short steps that start at Kangaroo level and lead to one olympiad-style
Challenge, with hints, theory notes, real contest problems that use the same idea, and open questions behind it.
Fields: number theory, algebra, combinatorics, geometry, and probability and statistics.
Problems are original and written in-house; every answer is checked by computer.
Solving problems needs a free account.

## About

- [Home](${u("/")}): how a ladder works, an example ladder and the topics
- [Ladders](${u("/ladders")}): every ladder by field, each with its Challenge and first step
- [About](${u("/about")}): who runs Math Quest and why
- [Vision & Mission](${u("/vision")})
- [Roadmap](${u("/roadmap")})
- [FAQ](${u("/faq")}): accounts, points and ranking, privacy
- [Contact & Support](${u("/contact")})

## Policies

- [Community Guidelines](${u("/community-guidelines")})
- [Terms of Service](${u("/terms")})
- [Privacy Policy](${u("/privacy")})
- [Cookie Policy](${u("/cookie-policy")})
`;
    return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
