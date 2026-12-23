"use client";
// Stats page (rewritten 2026-12-20). Real records only (until then most numbers were fixed examples for everyone).
// Rows: summary (level, rating, solved, streak) / skill radar + growth history (by field, from the rating points
// earned by first correct answers) / activity calendar + difficulty / fields table + ladders + recent answers.
import React, { useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import SideNav from "@/components/SideNav";
import Header from "@/components/header";
import Footer from "@/components/footer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { RankingHelp } from "@/components/RankingHelp";
import { LineChart, Line, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";
import { Loader2, Zap, Trophy, Flame, CheckCircle, TrendingUp, Calendar, Layers, ListChecks, XCircle, Grid3X3 } from "lucide-react";

type Field = { id: number; name: string; rp: number; tier: string; step: number; solved: number; answered: number; accuracy: number | null; chosenLevel: number | null };
interface StatsData {
  summary: {
    xp: number; level: number; levelStartXp: number; nextLevelXp: number;
    rp: number; tier: string; tierStartRp: number; nextTier: { name: string; minRp: number } | null;
    solved: number; opened: number; answered: number; accuracy: number | null;
    currentStreak: number; longestStreak: number; lastActive: string | null;
  };
  fields: Field[];
  growth: ({ date: string } & Record<string, number | string>)[];
  difficulty: { name: string; solved: number; opened: number }[];
  ladders: { id: string; title: string; steps: number; solved: number; challengeSolved: boolean; lastActive: string | null }[];
  activity: { date: string; answers: number; opened: number }[];
  today: string;
  recent: { title: string; difficulty: number | null; correct: boolean; at: string }[];
}

const COLORS = ["#1e293b", "#be123c", "#0f766e", "#b45309", "#1d4ed8", "#6d28d9", "#0e7490", "#9f1239", "#4d7c0f", "#155e75"];

export default function StatsPage() {
  const { data: session, status } = useSession();
  const [data, setData] = useState<StatsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeFields, setActiveFields] = useState<string[]>([]);

  useEffect(() => {
    if (status === "loading") return;
    (async () => {
      try {
        const res = await fetch("/api/user/stats");
        if (!res.ok) return;
        const json: StatsData = await res.json();
        setData(json);
        // Growth lines: the fields with points; the last choice is kept per user
        const withPoints = json.fields.filter((f) => f.rp > 0).map((f) => f.name);
        let chosen = withPoints.slice(0, 4);
        if (session?.user?.id) {
          try {
            const saved = JSON.parse(localStorage.getItem(`stats_active_categories_${session.user.id}`) || "null");
            if (Array.isArray(saved)) {
              const valid = saved.filter((c: string) => withPoints.includes(c));
              if (valid.length) chosen = valid;
            }
          } catch { /* ignore */ }
        }
        setActiveFields(chosen);
      } catch (err) {
        console.error("Error fetching stats:", err);
      } finally {
        setLoading(false);
      }
    })();
  }, [status, session?.user?.id]);

  const toggleField = (name: string) => {
    setActiveFields((prev) => {
      const next = prev.includes(name) ? prev.filter((c) => c !== name) : [...prev, name];
      if (session?.user?.id) {
        try { localStorage.setItem(`stats_active_categories_${session.user.id}`, JSON.stringify(next)); } catch { /* ignore */ }
      }
      return next;
    });
  };

  return (
    <div className="flex flex-col min-h-screen w-full to-white text-slate-900">
      <Header />
      <div className="flex flex-1">
        <SideNav active="stats" isAdmin={session?.user?.role === 'admin'} />
        {/* The footer sits in the content column, so the sticky left menu is never pushed up by it at the bottom */}
        <div className="flex min-w-0 flex-1 flex-col">
          <main className="flex-1 overflow-auto p-4 lg:p-6 pb-20">
            <div className="max-w-6xl mx-auto space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h1 className="text-xl font-semibold tracking-tight text-slate-900">Statistics</h1>
                  <p className="text-muted-foreground text-sm mt-0.5">Your level, rating, fields and practice, from your own answers.</p>
                </div>
                <RankingHelp className="mt-1 text-xs" />
              </div>

              {loading ? (
                <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
                  <Loader2 className="h-8 w-8 animate-spin text-slate-500 mb-4" />
                  <p className="text-sm text-slate-500">Compiling your performance metrics...</p>
                </div>
              ) : !data ? (
                <div className="text-center py-20 bg-slate-50 rounded-lg border border-slate-100">
                  <p className="text-slate-500">Failed to load statistics.</p>
                </div>
              ) : (
                <StatsBody data={data} activeFields={activeFields} toggleField={toggleField} />
              )}
            </div>
          </main>
          <Footer compact />
        </div>
      </div>
    </div>
  );
}

function StatsBody({ data, activeFields, toggleField }: { data: StatsData; activeFields: string[]; toggleField: (n: string) => void }) {
  const s = data.summary;
  const levelPct = pct(s.xp - s.levelStartXp, s.nextLevelXp - s.levelStartXp);
  const tierPct = s.nextTier ? pct(s.rp - s.tierStartRp, s.nextTier.minRp - s.tierStartRp) : 100;
  const fieldsWithPoints = data.fields.filter((f) => f.rp > 0);
  const shownFields = data.fields.filter((f) => f.rp > 0 || f.answered > 0 || f.chosenLevel != null);
  const radarMax = Math.max(3, Math.ceil(Math.max(...data.fields.map((f) => f.step), 0) + 1));

  return (
    <>
      {/* Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricCard title="Level" icon={<Zap className="h-4 w-4 text-slate-400" />} value={s.level}
          foot={<><Progress value={levelPct} className="h-1.5" /><p className="mt-1 text-xs text-slate-500">{(s.nextLevelXp - s.xp).toLocaleString()} XP to level {s.level + 1} · {s.xp.toLocaleString()} XP</p></>} />
        <MetricCard title="Rating" icon={<Trophy className="h-4 w-4 text-slate-400" />} value={s.rp.toLocaleString()} sub={s.tier}
          foot={<><Progress value={tierPct} className="h-1.5" /><p className="mt-1 text-xs text-slate-500">{s.nextTier ? `${(s.nextTier.minRp - s.rp).toLocaleString()} to ${s.nextTier.name}` : "Top tier"}</p></>} />
        <MetricCard title="Solved" icon={<CheckCircle className="h-4 w-4 text-slate-400" />} value={s.solved} sub={`of ${s.opened} opened`}
          foot={<p className="text-xs text-slate-500">{s.accuracy == null ? "No answers yet" : `${s.accuracy}% of ${s.answered} answers correct`}</p>} />
        <MetricCard title="Streak" icon={<Flame className="h-4 w-4 text-slate-400" />} value={`${s.currentStreak} ${s.currentStreak === 1 ? "day" : "days"}`}
          foot={<p className="text-xs text-slate-500">Best {s.longestStreak} · {s.lastActive ? `last active ${s.lastActive}` : "answer a problem to start"}</p>} />
      </div>

      {/* Skill radar + growth history */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="shadow-sm border-slate-200">
          <CardHeader className="pb-1">
            <CardTitle className="text-base flex items-center gap-2"><CompassIcon className="h-4 w-4 text-slate-500" /> Skill Radar</CardTitle>
            <p className="text-xs text-slate-500">Your rating tier in each field (Bronze III = 0 … Master = 12)</p>
          </CardHeader>
          <CardContent className="h-64 pt-0">
            {fieldsWithPoints.length === 0 ? (
              <EmptyState message="Solve problems to build your radar" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart cx="50%" cy="50%" outerRadius="68%" data={data.fields.map((f) => ({ topic: f.name, score: f.step, rp: f.rp, tier: f.tier }))}>
                  <PolarGrid stroke="#e2e8f0" />
                  <PolarAngleAxis dataKey="topic" tick={{ fill: "#64748b", fontSize: 10 }} />
                  <PolarRadiusAxis angle={30} domain={[0, radarMax]} tick={{ fill: "#94a3b8", fontSize: 9 }} />
                  <Radar name="Tier step" dataKey="score" stroke="#1e293b" fill="#64748b" fillOpacity={0.4} />
                  <Tooltip formatter={(_v, _n, item) => [`${item.payload.tier} (${item.payload.rp} points)`, item.payload.topic]} />
                </RadarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-sm border-slate-200 lg:col-span-2">
          <CardHeader className="pb-1">
            <CardTitle className="text-base flex items-center gap-2"><TrendingUp className="h-4 w-4 text-slate-500" /> Growth History</CardTitle>
            <p className="text-xs text-slate-500">Rating points in each field over time (points come from first correct answers)</p>
            {fieldsWithPoints.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-1">
                {fieldsWithPoints.map((f) => {
                  const on = activeFields.includes(f.name);
                  return (
                    <button key={f.name} type="button" onClick={() => toggleField(f.name)} aria-pressed={on}
                      className={`text-[11px] px-2 py-0.5 rounded-full border transition-colors ${on ? "bg-slate-100 text-slate-900 border-slate-300 hover:bg-slate-200" : "bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100"}`}>
                      {f.name}
                    </button>
                  );
                })}
              </div>
            )}
          </CardHeader>
          <CardContent className="h-64">
            {data.growth.length === 0 ? (
              <EmptyState message="Your growth shows here as you solve problems" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.growth} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="date" tick={{ fill: "#94a3b8", fontSize: 11 }} tickFormatter={(v: string) => v.slice(5).replace("-", "/")} />
                  <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} allowDecimals={false} />
                  <Tooltip contentStyle={{ borderRadius: "8px", border: "1px solid #e2e8f0" }} labelStyle={{ fontWeight: "bold", color: "#334155" }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  {fieldsWithPoints.filter((f) => activeFields.includes(f.name)).map((f, i) => (
                    <Line key={f.name} type="stepAfter" dataKey={f.name} stroke={COLORS[i % COLORS.length]} strokeWidth={2} dot={{ r: 3, strokeWidth: 1 }} activeDot={{ r: 5 }} connectNulls />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Activity + difficulty */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="shadow-sm border-slate-200 lg:col-span-2">
          <CardHeader className="pb-2">
            <div className="flex items-baseline justify-between gap-2">
              <CardTitle className="text-base flex items-center gap-2"><Calendar className="h-4 w-4 text-slate-500" /> Activity</CardTitle>
              <span className="text-xs text-slate-500">{activeDays(data.activity, 30)} active days in the last 30</span>
            </div>
          </CardHeader>
          <CardContent><ActivityCalendar days={data.activity} /></CardContent>
        </Card>

        <Card className="shadow-sm border-slate-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2"><Grid3X3 className="h-4 w-4 text-slate-400" /> By Difficulty</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.difficulty.map((d) => (
              <div key={d.name} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">{d.name}</span>
                  <span className="tnum text-slate-500">{d.solved} solved / {d.opened} opened</span>
                </div>
                <Progress value={pct(d.solved, d.opened)} className="h-2" />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Fields + ladders + recent */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="shadow-sm border-slate-200 lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2"><Layers className="h-4 w-4 text-slate-500" /> By Field</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            {shownFields.length === 0 ? (
              <EmptyState message="No fields yet" />
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                    <th className="py-1.5 font-medium">Field</th>
                    <th className="py-1.5 font-medium">Rating</th>
                    <th className="py-1.5 text-right font-medium">Solved</th>
                    <th className="py-1.5 text-right font-medium">Correct</th>
                    <th className="py-1.5 text-right font-medium" title="The level you chose when you signed up or in Settings">Start level</th>
                  </tr>
                </thead>
                <tbody>
                  {shownFields.map((f) => (
                    <tr key={f.id} className="border-b border-slate-50 last:border-0">
                      <td className="py-1.5 font-medium text-slate-800">{f.name}</td>
                      <td className="py-1.5 text-slate-600"><span className="tnum">{f.rp}</span> <span className="text-xs text-slate-500">· {f.tier}</span></td>
                      <td className="tnum py-1.5 text-right text-slate-700">{f.solved}</td>
                      <td className="tnum py-1.5 text-right text-slate-700">{f.accuracy == null ? "—" : `${f.accuracy}%`}</td>
                      <td className="tnum py-1.5 text-right text-slate-500">{f.chosenLevel == null ? "—" : Number(f.chosenLevel).toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card className="shadow-sm border-slate-200">
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2"><ListChecks className="h-4 w-4 text-slate-500" /> Ladders</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 pt-0">
              {data.ladders.length === 0 ? (
                <p className="text-sm text-slate-400">Open a ladder on Home to start one.</p>
              ) : data.ladders.slice(0, 6).map((l) => (
                <div key={l.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-slate-700" title={l.title}>{l.title}</span>
                    <span className="tnum shrink-0 text-slate-500">{l.challengeSolved ? "Done · " : ""}{l.solved}/{l.steps}</span>
                  </div>
                  <Progress value={pct(l.solved, l.steps)} className="h-1.5" />
                </div>
              ))}
              {data.ladders.length > 6 && <p className="text-xs text-slate-400">and {data.ladders.length - 6} more</p>}
            </CardContent>
          </Card>

          <Card className="shadow-sm border-slate-200">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Recent Answers</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              {data.recent.length === 0 ? (
                <p className="text-sm text-slate-400">No answers yet.</p>
              ) : (
                <ul className="space-y-1.5">
                  {data.recent.map((r, i) => (
                    <li key={i} className="flex items-center gap-2 text-xs">
                      {r.correct ? <CheckCircle className="h-3.5 w-3.5 shrink-0 text-emerald-600" /> : <XCircle className="h-3.5 w-3.5 shrink-0 text-slate-400" />}
                      <span className="min-w-0 flex-1 truncate text-slate-700" title={r.title}>{r.title}</span>
                      <span className="shrink-0 text-slate-400">{shortDate(r.at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

/** GitHub-style calendar: one column per week (Monday on top), month names above, darker = more activity */
function ActivityCalendar({ days }: { days: StatsData["activity"] }) {
  const { weeks, months } = useMemo(() => {
    if (days.length === 0) return { weeks: [] as (StatsData["activity"][number] | null)[][], months: [] as { col: number; label: string }[] };
    const weekday = (d: string) => (new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
    const cells: (StatsData["activity"][number] | null)[] = [...Array(weekday(days[0].date)).fill(null), ...days];
    const cols: (StatsData["activity"][number] | null)[][] = [];
    for (let i = 0; i < cells.length; i += 7) cols.push(cells.slice(i, i + 7));
    const labels: { col: number; label: string }[] = [];
    let last = "";
    cols.forEach((col, i) => {
      const first = col.find((c) => c);
      const m = first ? first.date.slice(0, 7) : "";
      if (m && m !== last) {
        labels.push({ col: i, label: new Date(`${m}-01T00:00:00Z`).toLocaleString("en", { month: "short", timeZone: "UTC" }) });
        last = m;
      }
    });
    // A month that starts in the last two columns of the previous label would overlap it: drop the earlier one
    const spaced = labels.filter((l, i) => !labels[i + 1] || labels[i + 1].col - l.col >= 3);
    return { weeks: cols, months: spaced };
  }, [days]);

  const shade = (n: number) => (n === 0 ? "bg-slate-100" : n <= 2 ? "bg-slate-300" : n <= 4 ? "bg-slate-500" : "bg-slate-900");

  return (
    <div className="overflow-x-auto">
      <div className="inline-flex flex-col gap-1">
        <div className="relative h-4 text-[10px] text-slate-400" style={{ width: weeks.length * 13 }}>
          {months.map((m) => <span key={`${m.col}-${m.label}`} className="absolute" style={{ left: m.col * 13 }}>{m.label}</span>)}
        </div>
        <div className="flex gap-0.5">
          {weeks.map((col, i) => (
            <div key={i} className="flex flex-col gap-0.5">
              {Array.from({ length: 7 }, (_, r) => {
                const d = col[r];
                if (!d) return <div key={r} className="h-[11px] w-[11px]" />;
                const n = d.answers + d.opened;
                return <div key={r} className={`h-[11px] w-[11px] rounded-[2px] ${shade(n)}`} title={`${d.date}: ${d.answers} answers, ${d.opened} opened`} />;
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex items-center justify-end gap-2 text-xs text-slate-500">
        <span>Less</span>
        <div className="flex gap-1">
          {["bg-slate-100", "bg-slate-300", "bg-slate-500", "bg-slate-900"].map((c) => <div key={c} className={`h-3 w-3 rounded-sm ${c}`} />)}
        </div>
        <span>More</span>
      </div>
    </div>
  );
}

function pct(part: number, whole: number) {
  return whole > 0 ? Math.min(100, Math.max(0, (part / whole) * 100)) : 0;
}

function activeDays(days: StatsData["activity"], last: number) {
  return days.slice(-last).filter((d) => d.answers + d.opened > 0).length;
}

function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function MetricCard({ title, value, sub, icon, foot }: { title: string; value: string | number; sub?: string; icon: React.ReactNode; foot?: React.ReactNode }) {
  return (
    <Card className="shadow-sm border-slate-200 py-0 gap-0">
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <div className="p-1.5 bg-slate-50 rounded-lg">{icon}</div>
        </div>
        <p className="mt-1 flex items-baseline gap-1.5">
          <span className="tnum text-2xl font-semibold text-slate-900">{value}</span>
          {sub && <span className="text-xs text-slate-500">{sub}</span>}
        </p>
        {foot && <div className="mt-2">{foot}</div>}
      </CardContent>
    </Card>
  );
}

function CompassIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
    </svg>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="w-full h-full min-h-24 flex items-center justify-center bg-slate-50/50 rounded-lg border border-dashed border-slate-200">
      <p className="text-sm text-slate-400">{message}</p>
    </div>
  );
}
