// The picture of a problem used when it is shared (2026-12-30):
//  - "wide" 1200 x 630: the link preview on X, Facebook, Reddit, WhatsApp (Open Graph image)
//  - "tall" 1080 x 1350: the image people save and post where links show no preview (Instagram)
// Statement only: never the answer. Drawn with next/og; the fonts are in assets/fonts (Noto, OFL licence).
// Noto Serif has the text, sub/superscripts and Greek; Noto Sans Math adds ≤ ≥ ⌊ ⌋ →. Satori takes a missing
// character from the next font in the list.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { SITE_URL } from "@/lib/site";
import type { PublicProblem } from "@/lib/publicProblems";

export type CardShape = "wide" | "tall";
export const CARD_SIZE: Record<CardShape, { width: number; height: number }> = {
    wide: { width: 1200, height: 630 },
    tall: { width: 1080, height: 1350 },
};

type Font = { name: string; data: Buffer; weight: 400 | 600; style: "normal" };
let fontsLoading: Promise<Font[]> | null = null;
function fonts(): Promise<Font[]> {
    const dir = join(process.cwd(), "assets", "fonts");
    const load = (file: string) => readFile(join(dir, file));
    fontsLoading ??= Promise.all([
        load("NotoSerif-Regular.ttf"),
        load("NotoSans-Regular.ttf"),
        load("NotoSans-SemiBold.ttf"),
        load("NotoSansMath-Regular.ttf"),
    ]).then(([serif, sans, sansBold, math]) => [
        { name: "Serif", data: serif, weight: 400, style: "normal" },
        { name: "Sans", data: sans, weight: 400, style: "normal" },
        { name: "Sans", data: sansBold, weight: 600, style: "normal" },
        { name: "Math", data: math, weight: 400, style: "normal" },
    ]);
    return fontsLoading;
}

function difficultyLabel(d: number): string {
    if (d <= 3) return "Easy";
    if (d <= 6) return "Medium";
    if (d <= 9) return "Hard";
    return "Olympiad";
}

/** Font size and character budget for the statement, by length and card shape */
function fit(length: number, shape: CardShape): { size: number; max: number } {
    const steps = shape === "wide"
        ? [{ upTo: 180, size: 36 }, { upTo: 300, size: 30 }, { upTo: 430, size: 25 }, { upTo: 99999, size: 22 }]
        : [{ upTo: 300, size: 44 }, { upTo: 500, size: 38 }, { upTo: 700, size: 32 }, { upTo: 99999, size: 29 }];
    const pick = steps.find((s) => length <= s.upTo)!;
    return { size: pick.size, max: shape === "wide" ? 560 : 1000 };
}

function clip(text: string, max: number): string {
    const flat = text.replace(/\s*\n\s*/g, " ").trim();
    if (flat.length <= max) return flat;
    const cut = flat.slice(0, max);
    return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 20)).trim()} …`;
}

export async function problemCard(p: PublicProblem, shape: CardShape): Promise<ImageResponse> {
    const { width, height } = CARD_SIZE[shape];
    const wide = shape === "wide";
    const { size, max } = fit(p.statement.length, shape);
    const statement = clip(p.statement, max);
    const clipped = statement.endsWith("…");
    const host = SITE_URL.replace(/^https?:\/\//, "");
    const kicker = ["MATH QUEST", p.field.toUpperCase(), (p.stepLabel || "Problem").toUpperCase()].join(" · ");
    const steps = p.isChallenge && p.stepTotal && p.stepTotal > 1
        ? `${p.stepTotal - 1} short ${p.stepTotal - 1 === 1 ? "step leads" : "steps lead"} up to it`
        : p.stepIndex && p.stepTotal
            ? `Step ${p.stepIndex} of ${p.stepTotal - 1}, then the Challenge`
            : null;

    return new ImageResponse(
        (
            <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#ffffff", padding: wide ? "52px 64px 44px" : "84px 80px 72px", fontFamily: "Sans, Math" }}>
                <div style={{ display: "flex", fontSize: wide ? 20 : 24, letterSpacing: 2.5, color: "#64748b", fontWeight: 600 }}>{kicker}</div>
                <div style={{ display: "flex", marginTop: wide ? 14 : 22, fontSize: wide ? 40 : 54, lineHeight: 1.15, color: "#0f172a", fontWeight: 600 }}>
                    {p.ladderName}
                </div>
                {/* The box fills the free space; the bar is only as tall as the text */}
                <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, marginTop: wide ? 22 : 40, overflow: "hidden" }}>
                    <div
                        style={{
                            display: "flex",
                            flexDirection: "column",
                            paddingLeft: wide ? 22 : 30,
                            borderLeft: "4px solid #0f172a",
                            fontFamily: "Serif, Math",
                            fontSize: size,
                            lineHeight: 1.45,
                            color: "#1e293b",
                        }}
                    >
                        <div style={{ display: "flex" }}>{statement}</div>
                        {clipped && <div style={{ display: "flex", marginTop: 10, fontFamily: "Sans", fontSize: wide ? 20 : 26, color: "#64748b" }}>Read the full problem on Math Quest</div>}
                    </div>
                </div>
                <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginTop: wide ? 20 : 36, paddingTop: wide ? 18 : 28, borderTop: "2px solid #e2e8f0" }}>
                    <div style={{ display: "flex", flexDirection: "column", fontSize: wide ? 22 : 28, color: "#475569" }}>
                        <div style={{ display: "flex" }}>{`${difficultyLabel(p.difficulty)} · difficulty ${p.difficulty} of 10`}</div>
                        {steps && <div style={{ display: "flex", marginTop: 4 }}>{steps}</div>}
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
                        <div style={{ display: "flex", fontSize: wide ? 28 : 36, color: "#0f172a", fontWeight: 600 }}>Can you solve it?</div>
                        <div style={{ display: "flex", alignItems: "center", marginTop: 6, fontSize: wide ? 20 : 26, color: "#64748b" }}>
                            <div style={{ display: "flex", width: wide ? 18 : 22, height: wide ? 18 : 22, borderRadius: 999, border: `${wide ? 4 : 5}px solid #0f172a`, marginRight: 10 }} />
                            {`${host}/problems/${p.no}`}
                        </div>
                    </div>
                </div>
            </div>
        ),
        { width, height, fonts: await fonts() },
    );
}
