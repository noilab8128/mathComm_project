"use client"
// Skill tree: the next badge and where the student is, the map of competition topics (3 levels from the category
// file: field > area > topic, lib/skillMap.ts) drawn as a tree when the page is wide and a list otherwise, and badges
// (earned, the closest next ones, and every badge with its rule). Layout first decided 2026-10-17
// (docs/SKILL_TREE_RULES.md sections 2.3, 6); reworked 2026-12-23: data from /api/skill-tree (no problem text),
// a next-badge card on top, a field summary, topic accuracy with a topic to try next, and an "All badges" list.
// Rules and the calculation are in lib/skillTree.ts. Nothing is stored: badges are worked out from the solve
// record each time the page loads.

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight, Award, Brain, Check, ChevronDown, Compass, Crosshair, Crown, Dumbbell, Flag, Flame, Gem, Globe, GraduationCap,
  ListChecks, Loader2, Map as MapIcon, MapPin, Medal, Mountain, MountainSnow, Network, Sparkles, Star, Target, Tent, Trophy, Zap,
  type LucideIcon,
} from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ProblemDialog, convertSupabaseProblem, type ProblemDisplay } from "@/components/ProblemDialog";
import { STATS_CHANGED_EVENT } from "@/components/home/StatStrip";
import { problemsAPI } from "@/lib/supabase";
import { placeOfCategory } from "@/lib/skillMap";
import type { SkillFeedLadder, SkillTreeFeed } from "@/lib/skillTreeFeedTypes";
import {
  DOMAIN_TIERS,
  RULES,
  SUBDOMAIN_TIERS,
  computeSkillTree,
  shortDomainName,
  type Badge,
  type DomainProgress,
  type Requirement,
  type SkillProblem,
  type SkillTree as Tree,
  type SubdomainProgress,
} from "@/lib/skillTree";

// Tier colours: bronze, silver, gold (used only for earned badges)
const TIER_STYLE = [
  "border-amber-300 bg-amber-50 text-amber-800",
  "border-slate-300 bg-slate-100 text-slate-700",
  "border-yellow-400 bg-yellow-50 text-yellow-800",
  "border-violet-300 bg-violet-50 text-violet-800",
];

function TierChip({ name, level }: { name: string; level: number }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-px text-[11px] font-medium ${TIER_STYLE[Math.min(level, 4) - 1]}`}>
      <Award className="h-3 w-3" aria-hidden /> {name}
    </span>
  );
}

// Each badge has its own icon and colour (2026-12-23). Badges not earned yet show the same colour, faded.
const BADGE_LOOKS: Record<string, { Icon: LucideIcon; on: string }> = {
  Explorer: { Icon: Compass, on: "bg-sky-50 text-sky-600 ring-sky-200" },
  Specialist: { Icon: Gem, on: "bg-indigo-50 text-indigo-600 ring-indigo-200" },
  Virtuoso: { Icon: Crown, on: "bg-purple-50 text-purple-600 ring-purple-200" },
  Navigator: { Icon: MapIcon, on: "bg-teal-50 text-teal-600 ring-teal-200" },
  Expert: { Icon: GraduationCap, on: "bg-blue-50 text-blue-700 ring-blue-200" },
  Champion: { Icon: Trophy, on: "bg-amber-50 text-amber-600 ring-amber-200" },
  Legend: { Icon: Medal, on: "bg-rose-50 text-rose-600 ring-rose-200" },
  Polymath: { Icon: Sparkles, on: "bg-fuchsia-50 text-fuchsia-600 ring-fuchsia-200" },
  "Universal Mind": { Icon: Brain, on: "bg-violet-50 text-violet-600 ring-violet-200" },
  Cartographer: { Icon: Globe, on: "bg-cyan-50 text-cyan-700 ring-cyan-200" },
  "First Summit": { Icon: Flag, on: "bg-emerald-50 text-emerald-600 ring-emerald-200" },
  Climber: { Icon: Mountain, on: "bg-green-50 text-green-700 ring-green-200" },
  Mountaineer: { Icon: MountainSnow, on: "bg-teal-50 text-teal-700 ring-teal-200" },
  Summiteer: { Icon: Tent, on: "bg-lime-50 text-lime-700 ring-lime-200" },
  Thorough: { Icon: ListChecks, on: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  Trailblazer: { Icon: Flame, on: "bg-orange-50 text-orange-600 ring-orange-200" },
  "First Try": { Icon: Target, on: "bg-red-50 text-red-600 ring-red-200" },
  Sharpshooter: { Icon: Crosshair, on: "bg-red-50 text-red-700 ring-red-200" },
  Persistent: { Icon: Dumbbell, on: "bg-stone-100 text-stone-700 ring-stone-300" },
  Unstoppable: { Icon: Zap, on: "bg-yellow-50 text-yellow-600 ring-yellow-200" },
};

/** "Combinatorial Geometry Explorer" -> Explorer's look; "First Try" -> its own. */
function lookOf(name: string) {
  return BADGE_LOOKS[name] ?? BADGE_LOOKS[name.split(" ").pop() ?? ""] ?? { Icon: Award, on: "bg-slate-100 text-slate-600 ring-slate-200" };
}

function BadgeMark({ name, earned = true, size = "md" }: { name: string; earned?: boolean; size?: "sm" | "md" | "lg" }) {
  const { Icon, on } = lookOf(name);
  const box = size === "sm" ? "h-5 w-5" : size === "lg" ? "h-9 w-9" : "h-7 w-7";
  const icon = size === "sm" ? "h-3 w-3" : size === "lg" ? "h-[18px] w-[18px]" : "h-3.5 w-3.5";
  return (
    <span className={`inline-flex flex-shrink-0 items-center justify-center rounded-full ring-1 ${box} ${on} ${earned ? "" : "opacity-60"}`} aria-hidden>
      <Icon className={icon} />
    </span>
  );
}

/** "3 / 5 problems solved" rows with a thin bar each. */
function Requirements({ requirements, columns = false }: { requirements: Requirement[]; columns?: boolean }) {
  return (
    <div className={columns ? "grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2" : "space-y-1"}>
      {requirements.map((r) => {
        const done = r.have >= r.need;
        return (
          <div key={r.label}>
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className={done ? "text-slate-400" : "text-slate-600"}>
                {done && <Check className="mr-1 inline h-3 w-3 text-emerald-600" strokeWidth={3} aria-label="done" />}
                {r.label}
              </span>
              <span className="tnum text-slate-500">
                {Math.min(r.have, r.need)} / {r.need}
              </span>
            </div>
            <div className="mt-0.5 h-1 bg-slate-100" aria-hidden>
              <div className={`h-1 ${done ? "bg-emerald-600" : "bg-slate-900"}`} style={{ width: `${Math.min(100, (r.have / r.need) * 100)}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** "2 more problems solved · 1 more ladders" for the requirements not met yet. */
function remaining(requirements: Requirement[]) {
  return requirements
    .filter((r) => r.have < r.need)
    .map((r) => `${r.need - r.have} more ${r.label}`)
    .join(" · ");
}

function YouAreHerePin() {
  return (
    <span className="inline-flex items-center gap-0.5 rounded-full bg-blue-50 px-1.5 py-px text-[10px] font-medium text-blue-800">
      <MapPin className="h-3 w-3" aria-hidden /> You are here
    </span>
  );
}

/** One dot per problem of a ladder: solved, the one the student is on, not solved yet. */
function StepDots({ ladder, solved, currentId }: { ladder: SkillFeedLadder; solved: Set<string>; currentId?: string }) {
  const done = ladder.steps.filter((s) => solved.has(s.id)).length;
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${done} of ${ladder.steps.length} solved`}>
      {ladder.steps.map((s) => (
        <span
          key={s.id}
          className={`h-1.5 w-3 rounded-full ${
            solved.has(s.id) ? "bg-slate-800" : s.id === currentId ? "bg-white ring-1 ring-blue-600" : "bg-slate-200"
          }`}
        />
      ))}
    </span>
  );
}

/** Context the topic views share. */
interface Ctx {
  ladders: Map<string, SkillFeedLadder>;
  solved: Set<string>;
  started: Set<string>;
  opening: string | null;
  onOpen: (problemId: string) => void;
}

/** One ladder of a topic, with its level range, steps and a Start / Continue / Review button. */
function LadderRow({ ladder, ctx }: { ladder: SkillFeedLadder; ctx: Ctx }) {
  const next = ladder.steps.find((s) => !ctx.solved.has(s.id));
  const solvedCount = ladder.steps.length - ladder.steps.filter((s) => !ctx.solved.has(s.id)).length;
  // Same rule as the Home page: in progress once a step is solved or one was opened
  const inProgress = !!next && (solvedCount > 0 || ladder.steps.some((s) => ctx.started.has(s.id)));
  const first = ladder.steps[0]?.difficulty;
  const last = ladder.steps[ladder.steps.length - 1]?.difficulty;
  const target = next ?? ladder.steps[ladder.steps.length - 1];
  return (
    <li className="flex items-center justify-between gap-3 py-2">
      <span className="min-w-0">
        <span className="block truncate text-[13px] text-slate-800">{ladder.name}</span>
        <span className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500">
          <span className="tnum" title="Difficulty of the first step → the Challenge">
            <span className="sr-only">Levels </span>Lv {first}→{last}
          </span>
          <StepDots ladder={ladder} solved={ctx.solved} currentId={inProgress ? next?.id : undefined} />
          <span className="tnum">{solvedCount}/{ladder.steps.length}</span>
        </span>
      </span>
      <Button
        size="sm"
        variant="outline"
        className="h-8 min-w-[80px] flex-shrink-0 text-xs"
        disabled={ctx.opening !== null}
        onClick={() => target && ctx.onOpen(target.id)}
      >
        {ctx.opening === target?.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : !next ? "Review" : inProgress ? "Continue" : "Start"}
      </Button>
    </li>
  );
}

/** A topic worth trying after this one: same area first, one already begun before a new one, bigger first. */
function nextTopicFor(domain: DomainProgress, sub: SubdomainProgress): SubdomainProgress | null {
  const open = domain.subdomains.filter((s) => s.id !== sub.id && s.total > 0 && s.solved < s.total);
  const rank = (s: SubdomainProgress) => [s.groupId === sub.groupId ? 0 : 1, s.solved > 0 ? 0 : 1, -s.total];
  open.sort((a, b) => {
    const ra = rank(a), rb = rank(b);
    return ra[0] - rb[0] || ra[1] - rb[1] || ra[2] - rb[2];
  });
  return open[0] ?? null;
}

/** What a topic shows when chosen: next badge, accuracy, its ladders, and a topic to try next. */
function TopicBody({ sub, domain, ctx, onSelectTopic }: { sub: SubdomainProgress; domain: DomainProgress; ctx: Ctx; onSelectTopic: (id: number) => void }) {
  if (sub.total === 0) return <p className="py-1 text-sm text-slate-500">No ladders in this topic yet. Coming soon.</p>;
  const suggestion = nextTopicFor(domain, sub);
  return (
    <>
      <dl className="flex flex-wrap gap-x-5 gap-y-1 py-1 text-xs text-slate-500">
        {sub.next && (
          <div>
            <dt className="inline font-medium text-slate-700">Next: {sub.next.tier}. </dt>
            <dd className="inline">{sub.next.reachable ? remaining(sub.next.requirements) : "Not enough problems on the site for this badge yet."}</dd>
          </div>
        )}
        <div>
          <dt className="inline font-medium text-slate-700">Accuracy: </dt>
          <dd className="tnum inline">
            {sub.answered > 0 ? `${Math.round((sub.correct / sub.answered) * 100)}% (${sub.correct} of ${sub.answered} answers correct)` : "no answers yet"}
          </dd>
        </div>
      </dl>
      <ul className="divide-y divide-slate-100">
        {sub.ladders.map((row) => {
          const ladder = ctx.ladders.get(row.rootId);
          return ladder ? <LadderRow key={row.rootId} ladder={ladder} ctx={ctx} /> : null;
        })}
      </ul>
      {suggestion && (
        <p className="mt-1 text-xs text-slate-500">
          Try next:{" "}
          <button onClick={() => onSelectTopic(suggestion.id)} className="inline-flex items-center gap-1 font-medium text-slate-800 underline-offset-2 hover:underline">
            {suggestion.name} <span className="tnum font-normal text-slate-500">{suggestion.solved}/{suggestion.total}</span>
            <ArrowRight className="h-3 w-3" aria-hidden />
          </button>
          {suggestion.groupId !== sub.groupId && <span className="text-slate-400"> · {suggestion.groupName}</span>}
        </p>
      )}
    </>
  );
}

/** "My field" switch: marks a field of interest (Home recommends from these fields). */
function MyFieldButton({ on, onToggle, busy }: { on: boolean; onToggle: () => void; busy: boolean }) {
  return (
    <button
      onClick={onToggle}
      disabled={busy}
      aria-pressed={on}
      title={on ? "Home recommends problems from this field. Press to remove it from your fields." : "Add this field to your fields. Home recommends problems from your fields."}
      className={`inline-flex min-h-8 flex-shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-60 ${
        on ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
      }`}
    >
      <Star className={`h-3.5 w-3.5 ${on ? "fill-amber-400 text-amber-500" : "text-slate-400"}`} aria-hidden />
      {on ? "My field" : "Add to my fields"}
    </button>
  );
}

/** One line about a field: topics begun, badges, and what its next field badge needs; and the My field switch. */
function FieldSummary({ domain, badges, mine, onToggleMine, busy }: {
  domain: DomainProgress; badges: Badge[]; mine: boolean; onToggleMine: () => void; busy: boolean;
}) {
  const open = domain.subdomains.filter((s) => s.total > 0).length;
  const begun = domain.subdomains.filter((s) => s.solved > 0).length;
  const areaIds = new Set(domain.subdomains.map((s) => s.groupId));
  const topicIds = new Set(domain.subdomains.map((s) => s.id));
  const earned = badges.filter(
    (b) =>
      b.key === `dom-${domain.id}` ||
      (b.kind === "subdomain" && topicIds.has(Number(b.key.slice(4)))) ||
      (b.kind === "group" && areaIds.has(Number(b.key.slice(4))))
  ).length;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="tnum text-xs text-slate-500">
        Started <b className="font-medium text-slate-700">{begun}</b> of {open} open topics · <b className="font-medium text-slate-700">{earned}</b> badge{earned === 1 ? "" : "s"} here
        {domain.next ? (
          <>
            {" "}· Next: <span className="font-medium text-slate-700">{shortDomainName(domain.name)} {domain.next.tier}</span>{" "}
            {domain.next.reachable
              ? `(${domain.next.requirements.map((r) => `${Math.min(r.have, r.need)}/${r.need} ${r.label}`).join(", ")})`
              : "(not enough problems on the site yet)"}
          </>
        ) : (
          " · Highest field badge earned"
        )}
      </p>
      <MyFieldButton on={mine} onToggle={onToggleMine} busy={busy} />
    </div>
  );
}

/** A topic (level-3 category) as one line on phones; opens to the same details as the picture. */
function TopicRow({ sub, domain, isHere, isOpen, onToggle, ctx, onSelectTopic }: {
  sub: SubdomainProgress; domain: DomainProgress; isHere: boolean; isOpen: boolean; onToggle: () => void; ctx: Ctx; onSelectTopic: (id: number) => void;
}) {
  const level = sub.tier ? SUBDOMAIN_TIERS.indexOf(sub.tier) + 1 : 0;
  const state = sub.tier ? "badge" : sub.solved > 0 ? "progress" : "new";
  if (sub.total === 0) {
    return (
      <li className="flex items-center gap-3 px-2 py-2 text-left">
        <span className="h-2.5 w-2.5 flex-shrink-0 rounded-full border border-dashed border-slate-300" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-sm text-slate-400">{sub.name}</span>
        <span className="text-[11px] text-slate-400">Coming soon</span>
      </li>
    );
  }
  return (
    <li className={isHere ? "rounded-md bg-blue-50/40" : ""}>
      <button onClick={onToggle} aria-expanded={isOpen} className="flex min-h-11 w-full items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-slate-50">
        <span
          className={`h-2.5 w-2.5 flex-shrink-0 rounded-full ${
            state === "badge" ? "bg-slate-900" : state === "progress" ? "border-2 border-slate-900 bg-white" : "border border-slate-300 bg-white"
          }`}
          aria-hidden
        />
        <span className="min-w-0 flex-1 truncate text-sm text-slate-900">{sub.name}</span>
        {isHere && <YouAreHerePin />}
        {sub.tier && <TierChip name={sub.tier} level={level} />}
        <span className="tnum w-10 text-right text-xs text-slate-500">{sub.solved}/{sub.total}</span>
        <ChevronDown className={`h-4 w-4 flex-shrink-0 text-slate-400 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {isOpen && (
        <div className="mb-2 ml-[22px] mr-2 border-l border-slate-200 pl-3">
          <TopicBody sub={sub} domain={domain} ctx={ctx} onSelectTopic={onSelectTopic} />
        </div>
      )}
    </li>
  );
}

/** A field (level-1 category) as one card on phones; opens to its areas (level 2) and topics (level 3). */
function DomainSection({ domain, badges, mine, onToggleMine, busy, hereTopicId, isOpen, onToggle, openTopicId, onToggleTopic, ctx }: {
  domain: DomainProgress; badges: Badge[]; mine: boolean; onToggleMine: () => void; busy: boolean; hereTopicId: number | null; isOpen: boolean;
  onToggle: () => void; openTopicId: number | null; onToggleTopic: (id: number) => void; ctx: Ctx;
}) {
  const groups = useMemo(() => {
    const m = new Map<string, SubdomainProgress[]>();
    for (const s of domain.subdomains) m.set(s.groupName, [...(m.get(s.groupName) ?? []), s]);
    return [...m.entries()];
  }, [domain]);
  const level = domain.tier ? DOMAIN_TIERS.indexOf(domain.tier) + 1 : 0;
  const containsHere = domain.subdomains.some((s) => s.id === hereTopicId);
  const select = (id: number) => {
    if (openTopicId !== id) onToggleTopic(id);
  };

  return (
    <section className="rounded-md border border-slate-200 bg-white">
      <button onClick={onToggle} aria-expanded={isOpen} className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-[15px] font-semibold text-slate-900">{domain.name}</span>
            {mine && <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" aria-label="my field" />}
            {containsHere && !isOpen && <YouAreHerePin />}
            {domain.tier && <TierChip name={domain.tier} level={level} />}
          </span>
          <span className="tnum mt-0.5 block text-xs text-slate-500">
            {domain.subdomains.length} topics · {domain.solved} of {domain.total} problems solved
          </span>
        </span>
        <ChevronDown className={`h-4 w-4 flex-shrink-0 text-slate-400 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {isOpen && (
        <div className="space-y-3 border-t border-slate-100 px-2 pb-3 pt-2 sm:px-3">
          <div className="px-2">
            <FieldSummary domain={domain} badges={badges} mine={mine} onToggleMine={onToggleMine} busy={busy} />
          </div>
          {groups.map(([group, subs]) => (
            <div key={group}>
              <h4 className="px-2 pb-0.5 text-[11px] font-medium uppercase tracking-[0.08em] text-slate-400">{group}</h4>
              <ul>
                {subs.map((s) => (
                  <TopicRow
                    key={s.id}
                    sub={s}
                    domain={domain}
                    isHere={s.id === hereTopicId}
                    isOpen={openTopicId === s.id}
                    onToggle={() => onToggleTopic(s.id)}
                    ctx={ctx}
                    onSelectTopic={select}
                  />
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/**
 * One field drawn as a tree (when the page is at least PICTURE_MIN_WIDTH wide; narrower pages get the list): the field on top, its areas (category_2) as
 * columns, and each area's topics (category_3) stacked under it as small nodes.
 */
function MapPicture({ domain, hereTopicId, selectedTopicId, onSelectTopic }: {
  domain: DomainProgress; hereTopicId: number | null; selectedTopicId: number | null; onSelectTopic: (id: number) => void;
}) {
  const areas = useMemo(() => {
    const m = new Map<number, { id: number; name: string; topics: SubdomainProgress[] }>();
    for (const t of domain.subdomains) {
      const key = t.groupId ?? -t.id;
      if (!m.has(key)) m.set(key, { id: key, name: t.groupName, topics: [] });
      m.get(key)!.topics.push(t);
    }
    return [...m.values()];
  }, [domain]);
  const level = domain.tier ? DOMAIN_TIERS.indexOf(domain.tier) + 1 : 0;
  const n = areas.length;

  return (
    <div>
      <div className="flex justify-center">
        <div className="flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-1.5 shadow-sm">
          <span className="text-sm font-semibold text-slate-900">{domain.name}</span>
          <span className="tnum text-[11px] text-slate-500">{domain.solved}/{domain.total} solved</span>
          {domain.tier && <TierChip name={domain.tier} level={level} />}
        </div>
      </div>
      <div className="mx-auto h-4 w-px bg-slate-300" aria-hidden />

      <div className={`relative mx-auto grid gap-4 ${n === 1 ? "max-w-xs" : n === 2 ? "max-w-2xl" : ""}`} style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {areas.map((area, i) => (
          <div key={area.id} className="relative flex min-w-0 flex-col items-center">
            {/* This column's piece of the bar joining the areas: from its centre line, or from the left gap, to the right gap */}
            {n > 1 && (
              <span
                className={`absolute top-0 h-px bg-slate-300 ${i === 0 ? "left-1/2" : "-left-2"} ${i === n - 1 ? "right-1/2" : "-right-2"}`}
                aria-hidden
              />
            )}
            <div className="h-4 w-px bg-slate-300" aria-hidden />
            <div className="max-w-full truncate rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700" title={area.name}>
              {area.name}
            </div>
            <div className="relative h-2.5 w-full" aria-hidden>
              <span className="absolute left-1/2 top-0 h-1.5 w-px bg-slate-300" />
              <span className="absolute left-0 right-1/2 top-1.5 h-px bg-slate-300" />
              <span className="absolute bottom-0 left-0 top-1.5 w-px bg-slate-300" />
            </div>
            <ul className="w-full pl-3">
              {area.topics.map((t, k) => {
                const empty = t.total === 0;
                const state = empty ? "empty" : t.tier ? "badge" : t.solved > 0 ? "progress" : "new";
                const selected = t.id === selectedTopicId;
                const here = t.id === hereTopicId;
                return (
                  <li key={t.id} className="relative py-0.5">
                    <span className={`absolute -left-3 top-0 w-px bg-slate-300 ${k === area.topics.length - 1 ? "h-1/2" : "bottom-0"}`} aria-hidden />
                    <span className="absolute -left-3 top-1/2 h-px w-3 bg-slate-300" aria-hidden />
                    <button
                      onClick={() => onSelectTopic(t.id)}
                      aria-pressed={selected}
                      aria-label={`${t.name}: ${empty ? "coming soon" : `${t.solved} of ${t.total} solved${t.tier ? `, ${t.tier} badge` : ""}`}${here ? ", you are here" : ""}`}
                      className={`flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left transition-colors ${selected ? "bg-blue-50 ring-1 ring-blue-300" : "hover:bg-slate-50"}`}
                    >
                      <span
                        className={`flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-[10px] ${
                          state === "badge"
                            ? "bg-slate-900 text-white"
                            : state === "progress"
                              ? "border-2 border-slate-900 bg-white"
                              : state === "new"
                                ? "border border-slate-400 bg-white"
                                : "border border-dashed border-slate-300 bg-slate-50"
                        }`}
                        aria-hidden
                      >
                        {state === "badge" && <Award className="h-3 w-3" />}
                      </span>
                      <span className={`line-clamp-2 min-w-0 flex-1 text-xs leading-tight ${empty ? "text-slate-400" : "font-medium text-slate-800"}`}>{t.name}</span>
                      {here && <MapPin className="h-3.5 w-3.5 flex-shrink-0 text-blue-700" aria-hidden />}
                      <span className="tnum flex-shrink-0 text-[10px] text-slate-400" aria-hidden>{empty ? "soon" : `${t.solved}/${t.total}`}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Badges
// ---------------------------------------------------------------------------------------------------------------

interface GalleryItem {
  key: string;
  name: string;
  kind: Badge["kind"];
  rule: string;
  /** How many times earned (topic and field tiers can be earned in many places) */
  earned: number;
  /** Progress toward the first one when not earned yet */
  progress?: { have: number; need: number; label: string };
  /** Shown instead of progress, e.g. the closest topic */
  note?: string;
}

function galleryOf(tree: Tree): { group: string; items: GalleryItem[] }[] {
  const r = RULES;
  const subs = tree.domains.flatMap((d) => d.subdomains);
  const has = (key: string) => tree.badges.some((b) => b.key === key);
  const closest = (prefix: string, tierName: string) => {
    const u = tree.upcoming.find((x) => x.key.startsWith(prefix) && x.name.endsWith(` ${tierName}`));
    return u ? `Closest: ${u.name} (${remaining(u.requirements)})` : undefined;
  };
  const tierCount = <T extends string>(list: readonly T[], tiers: (T | null)[], tier: T) =>
    tiers.filter((t) => t && list.indexOf(t) >= list.indexOf(tier)).length;
  const subTiers = subs.map((s) => s.tier);
  const domTiers = tree.domains.map((d) => d.tier);
  const count = (have: number, need: number, label: string) => ({ have, need, label });
  const ladderNote = (need: number) => (tree.counts.ladders < need ? "Not enough ladders on the site yet." : undefined);

  return [
    {
      group: "Topic badges",
      items: [
        { key: "t-ex", name: "Explorer", kind: "subdomain", rule: `${r.explorer.solved} problems in a topic, from at least ${r.explorer.ladders} ladders`, earned: tierCount(SUBDOMAIN_TIERS, subTiers, "Explorer"), note: closest("sub-", "Explorer") },
        { key: "t-sp", name: "Specialist", kind: "subdomain", rule: `${r.specialist.solved} problems in a topic, ${r.specialist.count} of them difficulty ${r.specialist.atLeastDifficulty}+`, earned: tierCount(SUBDOMAIN_TIERS, subTiers, "Specialist"), note: closest("sub-", "Specialist") },
        { key: "t-vi", name: "Virtuoso", kind: "subdomain", rule: `${r.virtuoso.solved} problems in a topic, ${r.virtuoso.hard} hard (difficulty ${r.hardDifficulty}+), ${r.virtuoso.challenges} Challenges`, earned: tierCount(SUBDOMAIN_TIERS, subTiers, "Virtuoso"), note: closest("sub-", "Virtuoso") },
        { key: "t-na", name: "Navigator", kind: "group", rule: `Explorer in ${r.navigator.explorerSubdomains} topics of the same area`, earned: tree.badges.filter((b) => b.kind === "group").length, note: tree.upcoming.find((u) => u.key.startsWith("grp-")) ? `Closest: ${tree.upcoming.find((u) => u.key.startsWith("grp-"))!.name}` : undefined },
      ],
    },
    {
      group: "Field badges",
      items: [
        { key: "f-ex", name: "Expert", kind: "domain", rule: `${r.expert.hard} hard problems in a field, ${r.expert.points} points, Explorer in ${r.expert.explorerSubdomains} topics`, earned: tierCount(DOMAIN_TIERS, domTiers, "Expert"), note: closest("dom-", "Expert") },
        { key: "f-ch", name: "Champion", kind: "domain", rule: `${r.champion.hard} hard, ${r.champion.points} points, Specialist in ${r.champion.specialistSubdomains} topics, ${r.champion.challenges} Challenges`, earned: tierCount(DOMAIN_TIERS, domTiers, "Champion"), note: closest("dom-", "Champion") },
        { key: "f-le", name: "Legend", kind: "domain", rule: `${r.legend.hard} hard, ${r.legend.points} points, Virtuoso in ${r.legend.virtuosoSubdomains} and Specialist in ${r.legend.specialistSubdomains} topics`, earned: tierCount(DOMAIN_TIERS, domTiers, "Legend"), note: closest("dom-", "Legend") },
      ],
    },
    {
      group: "Breadth",
      items: [
        { key: "b-po", name: "Polymath", kind: "breadth", rule: `Explorer badges in ${r.polymath.domainsWithExplorer} fields`, earned: has("polymath") ? 1 : 0, progress: count(tree.counts.domainsWithExplorer, r.polymath.domainsWithExplorer, "fields with an Explorer badge") },
        { key: "b-um", name: "Universal Mind", kind: "breadth", rule: `Expert badges in ${r.universalMind.domainsWithExpert} fields`, earned: has("universal-mind") ? 1 : 0, progress: count(tree.counts.domainsWithExpert, r.universalMind.domainsWithExpert, "fields with an Expert badge") },
        { key: "b-ca", name: "Cartographer", kind: "breadth", rule: `Problems solved in ${r.cartographer.groups} different areas`, earned: has("cartographer") ? 1 : 0, progress: count(tree.counts.areasTouched, r.cartographer.groups, "areas") },
      ],
    },
    {
      group: "Ladders",
      items: [
        ...r.ladderBadges.map((b, i) => ({
          key: `l-${i}`, name: b.name, kind: "ladder" as const, rule: `${b.ladders} ladder${b.ladders === 1 ? "" : "s"} finished (Challenge solved)`,
          earned: tree.laddersFinished >= b.ladders ? 1 : 0, progress: count(tree.laddersFinished, b.ladders, "ladders finished"), note: ladderNote(b.ladders),
        })),
        { key: "l-th", name: "Thorough", kind: "ladder", rule: `${r.thorough.ladders} ladders finished with every step solved, not only the Challenge`, earned: has("thorough") ? 1 : 0, progress: count(tree.counts.laddersThorough, r.thorough.ladders, "ladders with every step") },
        { key: "l-tb", name: "Trailblazer", kind: "ladder", rule: `Among the first ${r.trailblazerFirstSolvers} students to solve a Challenge`, earned: has("trailblazer") ? 1 : 0 },
      ],
    },
    {
      group: "Style",
      items: [
        ...r.firstTry.map((b, i) => ({
          key: `s-ft${i}`, name: b.name, kind: "style" as const, rule: `${b.challenges} Challenge${b.challenges === 1 ? "" : "s"} correct on the first attempt`,
          earned: tree.counts.firstTryChallenges >= b.challenges ? 1 : 0, progress: count(tree.counts.firstTryChallenges, b.challenges, "first-try Challenges"),
        })),
        ...r.persistent.map((b, i) => ({
          key: `s-pe${i}`, name: b.name, kind: "style" as const, rule: `${b.problems} problem${b.problems === 1 ? "" : "s"} solved after ${r.wrongTries} or more wrong tries`,
          earned: tree.counts.persistentProblems >= b.problems ? 1 : 0, progress: count(tree.counts.persistentProblems, b.problems, "problems"),
        })),
      ],
    },
  ];
}

/** Every badge with its rule: earned in colour, the others faded with their progress. */
function AllBadgesList({ tree }: { tree: Tree }) {
  const groups = useMemo(() => galleryOf(tree), [tree]);
  return (
    <div className="space-y-4">
      <p className="text-xs leading-relaxed text-slate-600">
        Each problem counts once, the first time you solve it. <b>Hard</b> means difficulty {RULES.hardDifficulty} or more. A solved problem gives{" "}
        {RULES.pointsPerDifficulty} × its difficulty in points for its field. Fields contain areas, and areas contain topics. Badges are never taken away.
      </p>
      {groups.map((g) => (
        <div key={g.group}>
          <h3 className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.08em] text-slate-500">{g.group}</h3>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {g.items.map((i) => {
              const got = i.earned > 0;
              return (
                <li key={i.key} className={`rounded-md border p-2.5 ${got ? "border-slate-200" : "border-dashed border-slate-200 bg-slate-50/50"}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`inline-flex items-center gap-2 text-[13px] font-medium ${got ? "text-slate-900" : "text-slate-500"}`}>
                      <BadgeMark name={i.name} earned={got} size="lg" /> {i.name}
                    </span>
                    {got ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                        <Check className="h-3 w-3" strokeWidth={3} aria-hidden /> {i.earned > 1 ? `Earned ×${i.earned}` : "Earned"}
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-400">Not yet</span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">{i.rule}</p>
                  {!got && i.progress && !i.note && (
                    <div className="mt-1.5">
                      <Requirements requirements={[{ label: i.progress.label, have: i.progress.have, need: i.progress.need }]} />
                    </div>
                  )}
                  {!got && i.note && <p className="mt-1 text-[11px] text-slate-500">{i.note}</p>}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

type BadgeTab = "earned" | "next" | "all";

/** Badges in one card: Earned, Next (closest ones, not the one on top of the page) and All. */
function BadgesCard({ tree, skipKey }: { tree: Tree; skipKey: string | null }) {
  const [tab, setTab] = useState<BadgeTab>(tree.badges.length > 0 ? "earned" : "next");
  const [picked, setPicked] = useState<string | null>(null);
  const tabRefs = useRef(new Map<BadgeTab, HTMLButtonElement>());
  const shown = tree.badges.find((b) => b.key === picked) ?? null;
  const upcoming = tree.upcoming.filter((u) => u.key !== skipKey).slice(0, 4);
  const kinds = useMemo(() => galleryOf(tree).flatMap((g) => g.items), [tree]);
  const tabs: { key: BadgeTab; label: string; count: number }[] = [
    { key: "earned", label: "Earned", count: tree.badges.length },
    { key: "next", label: "Next", count: upcoming.length },
    { key: "all", label: "All", count: kinds.length },
  ];
  const onKey = (e: React.KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.key === tab);
    const to = e.key === "ArrowRight" ? (i + 1) % tabs.length : e.key === "ArrowLeft" ? (i - 1 + tabs.length) % tabs.length : -1;
    if (to < 0) return;
    e.preventDefault();
    setTab(tabs[to].key);
    tabRefs.current.get(tabs[to].key)?.focus();
  };

  return (
    <section aria-label="Badges" className="rounded-md border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-x-4 border-b border-slate-200 px-4">
        <div className="flex items-center gap-4">
          <h2 className="py-2.5 text-[13px] font-semibold text-slate-900">Badges</h2>
          <div role="tablist" aria-label="Badges" onKeyDown={onKey} className="flex gap-1">
            {tabs.map((t) => (
              <button
                key={t.key}
                ref={(el) => {
                  if (el) tabRefs.current.set(t.key, el);
                  else tabRefs.current.delete(t.key);
                }}
                role="tab"
                id={`badge-tab-${t.key}`}
                aria-selected={tab === t.key}
                aria-controls="badge-panel"
                tabIndex={tab === t.key ? 0 : -1}
                onClick={() => setTab(t.key)}
                className={`-mb-px border-b-2 px-2.5 py-2.5 text-sm transition-colors ${
                  tab === t.key ? "border-slate-900 font-medium text-slate-900" : "border-transparent text-slate-500 hover:text-slate-900"
                }`}
              >
                {t.label} <span className="tnum text-xs text-slate-400">{t.count}</span>
              </button>
            ))}
          </div>
        </div>
        <span className="tnum py-2 text-xs text-slate-500">{tree.laddersFinished} ladders finished</span>
      </div>
      <div role="tabpanel" id="badge-panel" aria-labelledby={`badge-tab-${tab}`} className="p-4">
        {tab === "earned" &&
          (tree.badges.length === 0 ? (
            <p className="text-sm text-slate-500">
              No badges yet. Finish a ladder for <b>First Summit</b>, or solve {RULES.explorer.solved} problems from {RULES.explorer.ladders} ladders in one topic for
              your first <b>Explorer</b> badge.
            </p>
          ) : (
            <>
              <ul className="flex flex-wrap gap-2">
                {tree.badges.map((b) => (
                  <li key={b.key}>
                    <button
                      onClick={() => setPicked(picked === b.key ? null : b.key)}
                      aria-pressed={picked === b.key}
                      className={`inline-flex min-h-8 items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium ${TIER_STYLE[Math.min(b.level, 4) - 1]} ${picked === b.key ? "ring-2 ring-slate-400" : ""}`}
                    >
                      <BadgeMark name={b.name} size="sm" /> {b.name}
                    </button>
                  </li>
                ))}
              </ul>
              <p className="mt-2 min-h-4 text-xs text-slate-500" aria-live="polite">
                {shown ? `${shown.name}: ${shown.detail}.` : "Tap a badge to see how you earned it."}
              </p>
            </>
          ))}
        {tab === "next" &&
          (upcoming.length === 0 ? (
            <p className="text-sm text-slate-500">
              {tree.upcoming.length > 0 ? "The badge you are closest to is shown at the top of the page." : "Solve a problem to see the badges you are getting close to."}
            </p>
          ) : (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {upcoming.map((u) => (
                <li key={u.key} className="rounded-md border border-slate-200 p-3">
                  <p className="mb-2 flex items-center gap-2 text-[13px] font-medium text-slate-900">
                    <BadgeMark name={u.name} earned={false} size="sm" /> {u.name}
                  </p>
                  <Requirements requirements={u.requirements} />
                </li>
              ))}
            </ul>
          ))}
        {tab === "all" && <AllBadgesList tree={tree} />}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------------------------------------------

/** Content width from which the map is drawn as a tree; narrower screens get the list. */
const PICTURE_MIN_WIDTH = 860;

function Skeleton() {
  return (
    <div className="mx-auto w-full max-w-[1280px] space-y-6 p-4 sm:p-6 lg:p-8" aria-busy="true" aria-label="Loading your skill tree">
      <div className="space-y-2">
        <div className="h-6 w-40 animate-pulse rounded bg-slate-200" />
        <div className="h-4 w-72 animate-pulse rounded bg-slate-100" />
      </div>
      <div className="h-36 animate-pulse rounded-md border border-slate-200 bg-white" />
      <div className="h-[520px] animate-pulse rounded-md border border-slate-200 bg-white" />
      <div className="h-32 animate-pulse rounded-md border border-slate-200 bg-white" />
    </div>
  );
}

export default function SkillTree() {
  const [feed, setFeed] = useState<SkillTreeFeed | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [openProblem, setOpenProblem] = useState<ProblemDisplay | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);
  const [openDomain, setOpenDomain] = useState<number | null | undefined>(undefined); // undefined = default
  const [openTopic, setOpenTopic] = useState<number | null | undefined>(undefined);
  const tabRefs = useRef(new Map<number, HTMLButtonElement>());
  // The tree picture needs room for up to 4 area columns; below that width the list is easier to read (2026-12-23).
  const mapRef = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    const el = mapRef.current;
    if (!el) return;
    const check = () => setWide(el.clientWidth >= PICTURE_MIN_WIDTH);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [feed]);
  // "My fields": shown at once, saved in the background (PUT /api/user/interests); reverted if saving fails
  const [interests, setInterests] = useState<string[] | null>(null);
  const [savingField, setSavingField] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Field order: my fields first, fixed when the page opens so a tab does not jump when it is starred
  const [fieldOrder, setFieldOrder] = useState<string[] | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/skill-tree");
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as SkillTreeFeed;
      setFeed(data);
      setInterests(data.interests);
      setFieldOrder((o) => o ?? data.interests);
      setLoadError(null);
    } catch {
      setLoadError("Could not load your skill tree. Please refresh the page.");
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const solved = useMemo(() => new Set(feed?.solvedIds ?? []), [feed]);
  const started = useMemo(() => new Set(feed?.startedIds ?? []), [feed]);
  const ladderById = useMemo(() => new Map((feed?.ladders ?? []).map((l) => [l.id, l])), [feed]);

  const tree = useMemo(() => {
    const ladders = feed?.ladders ?? [];
    const problems = new Map<string, SkillProblem>();
    for (const l of ladders) {
      for (const s of l.steps) problems.set(s.id, { id: s.id, difficulty: s.difficulty, category_level1: s.c[0], category_level2: s.c[1], category_level3: s.c[2] });
    }
    return computeSkillTree(
      ladders.map((l) => ({ rootId: l.id, name: l.name, problemIds: l.steps.map((s) => s.id) })),
      problems,
      solved,
      new Set(feed?.trailblazerIds ?? []),
      new Map(Object.entries(feed?.wrongBeforeSolve ?? {})),
      new Map(Object.entries(feed?.tries ?? {}))
    );
  }, [feed, solved]);

  // "You are here": the problem the student is on (same choice as the Home page's Continue card)
  const here = useMemo(() => {
    if (!feed?.here) return null;
    const ladder = ladderById.get(feed.here.ladderId);
    if (!ladder) return null;
    const index = ladder.steps.findIndex((s) => s.id === feed.here!.problemId);
    const root = ladder.steps[ladder.steps.length - 1];
    const place = placeOfCategory(root?.c[2]);
    const topicId = place?.topic.id ?? null;
    const topic = tree.domains.flatMap((d) => d.subdomains).find((s) => s.id === topicId) ?? null;
    const domain = tree.domains.find((d) => d.subdomains.some((s) => s.id === topicId)) ?? null;
    const path = place ? [place.field.name, place.area.name, place.topic.name].join(" › ") : "";
    return { problemId: feed.here.problemId, ladder, index, topic, domain, path };
  }, [feed, ladderById, tree]);

  // The badge the top card points at: the next one in the topic the student is on, else the closest one
  const focus = useMemo(() => {
    const t = here?.topic;
    if (t?.next?.reachable) return { key: `sub-${t.id}-next`, name: `${t.name} ${t.next.tier}`, requirements: t.next.requirements };
    const u = tree.upcoming[0];
    return u ? { key: u.key, name: u.name, requirements: u.requirements } : null;
  }, [here, tree]);

  const domainOpen = openDomain === undefined ? here?.domain?.id ?? tree.domains[0]?.id ?? null : openDomain;
  const topicOpen = openTopic === undefined ? here?.topic?.id ?? null : openTopic;
  const pictureDomain = tree.domains.find((d) => d.id === domainOpen) ?? tree.domains[0] ?? null;
  const pictureTopic = pictureDomain?.subdomains.find((s) => s.id === topicOpen) ?? pictureDomain?.subdomains.find((s) => s.total > 0) ?? null;

  const openById = async (id: string) => {
    setOpening(id);
    setOpenError(null);
    try {
      setOpenProblem(convertSupabaseProblem(await problemsAPI.getById(id)));
    } catch {
      setOpenError("Could not open this problem. Please try again.");
    } finally {
      setOpening(null);
    }
  };
  const ctx: Ctx = { ladders: ladderById, solved, started, opening, onOpen: openById };

  const mine = new Set(interests ?? []);
  const toggleMine = async (name: string) => {
    if (!interests || savingField) return;
    const before = interests;
    const next = mine.has(name) ? before.filter((n) => n !== name) : [...before, name];
    setInterests(next);
    setSavingField(true);
    setSaveError(null);
    try {
      const res = await fetch("/api/user/interests", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ interested_categories: next }),
      });
      if (!res.ok) throw new Error(String(res.status));
    } catch {
      setInterests(before);
      setSaveError("Could not save your fields. Please try again.");
    } finally {
      setSavingField(false);
    }
  };
  const firstMine = new Set(fieldOrder ?? []);
  const fields = [...tree.domains].sort((a, b) => Number(firstMine.has(b.name)) - Number(firstMine.has(a.name)));
  const myFieldNames = fields.filter((d) => mine.has(d.name)).map((d) => shortDomainName(d.name));

  const selectField = (d: DomainProgress) => {
    setOpenDomain(d.id);
    setOpenTopic(d.subdomains.find((s) => s.id === here?.topic?.id)?.id ?? d.subdomains.find((s) => s.total > 0)?.id ?? null);
  };
  const onTabKey = (e: React.KeyboardEvent) => {
    const list = fields;
    const i = list.findIndex((d) => d.id === pictureDomain?.id);
    const to = e.key === "ArrowRight" ? (i + 1) % list.length : e.key === "ArrowLeft" ? (i - 1 + list.length) % list.length : e.key === "Home" ? 0 : e.key === "End" ? list.length - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    selectField(list[to]);
    tabRefs.current.get(list[to].id)?.focus();
  };

  if (!feed && !loadError) return <Skeleton />;

  return (
    <div className="mx-auto w-full max-w-[1280px] space-y-6 p-4 sm:p-6 lg:p-8">
      <header>
        <h1 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
          <Network className="h-5 w-5 text-slate-400" aria-hidden /> Skill Tree
        </h1>
        <p className="mt-1 text-sm text-slate-500">Where you are in math, and what to master next.</p>
      </header>

      {loadError && <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{loadError}</div>}
      {openError && <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{openError}</div>}
      {saveError && <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{saveError}</div>}

      {feed && (
        <>
          {/* Next badge and where the student is: side by side from 1024px, stacked below */}
          <section aria-label="Next badge" className="grid rounded-md border border-slate-300 bg-white lg:grid-cols-2">
            <div className="p-4">
              {focus ? (
                <>
                  <p className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-[0.08em] text-slate-500">
                    <Award className="h-3.5 w-3.5" aria-hidden /> Next badge
                  </p>
                  <h2 className="mt-1 flex items-center gap-2 text-base font-semibold text-slate-900">
                    <BadgeMark name={focus.name} /> {focus.name}
                  </h2>
                  <div className="mt-2">
                    <Requirements requirements={focus.requirements} columns />
                  </div>
                </>
              ) : (
                <p className="text-sm text-slate-600">Solve problems to start earning badges. Every topic and field has its own.</p>
              )}
            </div>
            <div className="flex flex-wrap items-end justify-between gap-3 border-t border-slate-100 p-4 lg:border-l lg:border-t-0">
              {here ? (
                <>
                  <div className="min-w-0">
                    <p className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-[0.08em] text-blue-800">
                      <MapPin className="h-3.5 w-3.5" aria-hidden /> You are here
                    </p>
                    <p className="mt-1 truncate text-xs text-slate-500" title={here.path}>{here.path}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-slate-900">
                      {here.ladder.name}
                      <span className="text-xs font-normal text-slate-500">{here.ladder.steps[here.index]?.label ?? "Step"}</span>
                      <StepDots ladder={here.ladder} solved={solved} currentId={here.problemId} />
                    </p>
                  </div>
                  <Button size="sm" className="h-9" disabled={opening !== null} onClick={() => openById(here.problemId)}>
                    {opening === here.problemId ? <Loader2 className="h-4 w-4 animate-spin" /> : <>Continue <ArrowRight className="ml-1.5 h-3.5 w-3.5" aria-hidden /></>}
                  </Button>
                </>
              ) : (
                <p className="text-sm text-slate-600">
                  You have not started a ladder yet. Pick a topic on the map below and press <b>Start</b>.
                </p>
              )}
            </div>
          </section>

          {/* Your map: a tree of one field when there is room, else a list of every field (same data) */}
          <div ref={mapRef}>
          {tree.domains.length > 0 && wide === true && (
            <section aria-label="Your map">
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-[13px] font-semibold text-slate-900">Your map</h2>
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full border border-slate-400" /> not started</span>
                  <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full border-2 border-slate-900" /> in progress</span>
                  <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-slate-900" /> badge earned</span>
                  <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full border border-dashed border-slate-300" /> coming soon</span>
                  <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3 text-blue-700" /> you are here</span>
                  <span className="inline-flex items-center gap-1" title={myFieldNames.length > 0 ? `My fields: ${myFieldNames.join(", ")}` : "No fields starred: Home recommends from every field."}>
                    <Star className="h-3 w-3 fill-amber-400 text-amber-500" /> my field (Home recommends from these)
                  </span>
                </p>
              </div>
              <div className="rounded-md border border-slate-200 bg-white">
                <div role="tablist" aria-label="Fields" onKeyDown={onTabKey} className="flex gap-x-1 overflow-x-auto border-b border-slate-200 px-3">
                  {fields.map((d) => {
                    const selected = d.id === pictureDomain?.id;
                    return (
                      <button
                        key={d.id}
                        ref={(el) => {
                          if (el) tabRefs.current.set(d.id, el);
                          else tabRefs.current.delete(d.id);
                        }}
                        role="tab"
                        id={`field-tab-${d.id}`}
                        aria-selected={selected}
                        aria-controls="field-panel"
                        tabIndex={selected ? 0 : -1}
                        title={d.name}
                        onClick={() => selectField(d)}
                        className={`-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm transition-colors ${
                          selected ? "border-slate-900 font-medium text-slate-900" : "border-transparent text-slate-500 hover:text-slate-900"
                        }`}
                      >
                        {mine.has(d.name) && <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" aria-label="my field" />}
                        {shortDomainName(d.name)}
                        {d.subdomains.some((s) => s.id === here?.topic?.id) && <MapPin className="h-3.5 w-3.5 text-blue-700" aria-label="you are here" />}
                        <span className="tnum text-xs text-slate-400">{d.solved}/{d.total}</span>
                      </button>
                    );
                  })}
                </div>
                {pictureDomain && (
                  <div role="tabpanel" id="field-panel" aria-labelledby={`field-tab-${pictureDomain.id}`}>
                    <div className="border-b border-slate-100 px-5 py-2">
                      <FieldSummary domain={pictureDomain} badges={tree.badges} mine={mine.has(pictureDomain.name)} onToggleMine={() => toggleMine(pictureDomain.name)} busy={savingField} />
                    </div>
                    <div className="px-4 pb-4 pt-4">
                      <MapPicture domain={pictureDomain} hereTopicId={here?.topic?.id ?? null} selectedTopicId={pictureTopic?.id ?? null} onSelectTopic={(id) => setOpenTopic(id)} />
                    </div>
                    {pictureTopic && (
                      <div className="border-t border-slate-100 px-5 py-4">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h3 className="text-[15px] font-semibold text-slate-900">
                            {pictureTopic.name} <span className="ml-1 text-xs font-normal text-slate-500">{pictureTopic.groupName}</span>
                          </h3>
                          {pictureTopic.total > 0 && (
                            <span className="flex items-center gap-2">
                              {pictureTopic.tier && <TierChip name={pictureTopic.tier} level={SUBDOMAIN_TIERS.indexOf(pictureTopic.tier) + 1} />}
                              <span className="tnum text-xs text-slate-500">{pictureTopic.solved} of {pictureTopic.total} problems solved</span>
                            </span>
                          )}
                        </div>
                        <TopicBody sub={pictureTopic} domain={pictureDomain} ctx={ctx} onSelectTopic={(id) => setOpenTopic(id)} />
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>
          )}
          {tree.domains.length > 0 && wide === false && (
            <section aria-label="Your map (list)" className="space-y-2">
              <h2 className="text-[13px] font-semibold text-slate-900">Your map</h2>
              <p className="text-xs text-slate-500">
                <Star className="mr-1 inline h-3 w-3 fill-amber-400 text-amber-500" aria-hidden />
                {myFieldNames.length > 0 ? <>My fields: <span className="font-medium text-slate-700">{myFieldNames.join(", ")}</span>. Home recommends from these.</> : "No fields starred: Home recommends from every field."}
              </p>
              {fields.map((d) => (
                <DomainSection
                  key={d.id}
                  domain={d}
                  badges={tree.badges}
                  mine={mine.has(d.name)}
                  onToggleMine={() => toggleMine(d.name)}
                  busy={savingField}
                  hereTopicId={here?.topic?.id ?? null}
                  isOpen={domainOpen === d.id}
                  onToggle={() => setOpenDomain(domainOpen === d.id ? null : d.id)}
                  openTopicId={topicOpen}
                  onToggleTopic={(id) => setOpenTopic(topicOpen === id ? null : id)}
                  ctx={ctx}
                />
              ))}
            </section>
          )}

          </div>

          <BadgesCard tree={tree} skipKey={focus?.key ?? null} />
        </>
      )}

      <Dialog
        open={!!openProblem}
        onOpenChange={(o) => {
          if (!o) {
            setOpenProblem(null);
            load();
            window.dispatchEvent(new Event(STATS_CHANGED_EVENT));
          }
        }}
      >
        {openProblem && <ProblemDialog key={openProblem.id} problem={openProblem} />}
      </Dialog>
    </div>
  );
}
