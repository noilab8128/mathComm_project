// The picture shown when a Math Quest link is shared (Open Graph / X cards). Made once at build time.
// It uses the same words and colours as the landing page hero (src/app/page.tsx).
import { ImageResponse } from "next/og";

export const alt = "Math Quest: Olympiad math problems, one step at a time";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const STEPS = [
    { label: "Challenge", level: "AIME", dark: true },
    { label: "Step 3", level: "AMC 10", dark: false },
    { label: "Step 2", level: "MATHCOUNTS", dark: false },
    { label: "Step 1", level: "Kangaroo", dark: false },
];

export default function OpengraphImage() {
    return new ImageResponse(
        (
            <div style={{ width: "100%", height: "100%", display: "flex", background: "#ffffff", padding: "64px 72px", fontFamily: "sans-serif" }}>
                <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 640 }}>
                    <div style={{ display: "flex", flexDirection: "column" }}>
                        <div style={{ display: "flex", fontSize: 22, letterSpacing: 3, color: "#64748b" }}>
                            COMPETITION MATHEMATICS, STEP BY STEP
                        </div>
                        <div style={{ display: "flex", marginTop: 28, fontSize: 68, lineHeight: 1.1, color: "#0f172a" }}>
                            From a first idea to an Olympiad problem.
                        </div>
                        <div style={{ display: "flex", marginTop: 28, fontSize: 28, lineHeight: 1.4, color: "#475569" }}>
                            Ladders of short, solvable steps, from Kangaroo level to an olympiad-style Challenge.
                        </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", fontSize: 34, color: "#0f172a" }}>
                        <div style={{ display: "flex", width: 34, height: 34, borderRadius: 17, border: "5px solid #0f172a", marginRight: 16 }} />
                        Math Quest
                    </div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", marginLeft: 56, width: 360 }}>
                    {STEPS.map((s, i) => (
                        <div
                            key={s.label}
                            style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                marginTop: i === 0 ? 0 : 18,
                                padding: "22px 28px",
                                borderRadius: 14,
                                border: s.dark ? "2px solid #0f172a" : "2px solid #e2e8f0",
                                background: s.dark ? "#0f172a" : "#f8fafc",
                                color: s.dark ? "#ffffff" : "#0f172a",
                                fontSize: 28,
                            }}
                        >
                            <span>{s.label}</span>
                            <span style={{ fontSize: 22, color: s.dark ? "#cbd5e1" : "#64748b" }}>{s.level}</span>
                        </div>
                    ))}
                </div>
            </div>
        ),
        size,
    );
}
