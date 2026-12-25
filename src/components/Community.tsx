"use client";
// Community (2026-12-19): posts by type; Leaderboard stays as a tab and is built later.

import React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Trophy } from "lucide-react";
import Discussions from "./Discussions";

export type CommunityTab = "all" | "problem" | "external" | "concept" | "discussion" | "leaderboard";
export const COMMUNITY_TABS: CommunityTab[] = ["all", "problem", "external", "concept", "discussion", "leaderboard"];

const TABS: { key: Exclude<CommunityTab, "leaderboard">; label: string; description: string }[] = [
  { key: "all", label: "All", description: "Ask, explain and discuss math with other learners." },
  { key: "problem", label: "Site problems", description: "Questions about problems people are solving here." },
  { key: "external", label: "Outside problems", description: "Problems from books, contests and anywhere else." },
  { key: "concept", label: "Concept Q&A", description: "Questions about ideas, theorems and methods." },
  { key: "discussion", label: "Discussion", description: "Anything else about math and learning." },
];

type CommunityProps = {
  activeTab?: CommunityTab;
  onTabChange?: (tab: CommunityTab) => void;
};

export default function Community({ activeTab = "all", onTabChange }: CommunityProps) {
  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-6">
      {/* Page title like Problems, Skill Tree and Statistics (UX audit 2026-12-25, M4) */}
      <header className="mb-4">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Community</h1>
        <p className="mt-1 text-sm text-slate-500">Talk through problems and ideas with other learners.</p>
      </header>
      <Tabs value={activeTab} onValueChange={(v) => onTabChange?.(v as CommunityTab)}>
        {/* One row; on narrow screens it scrolls sideways instead of wrapping into uneven rows (M2) */}
        <TabsList className="max-w-full justify-start overflow-x-auto">
          {TABS.map((t) => <TabsTrigger key={t.key} value={t.key} className="flex-none px-3">{t.label}</TabsTrigger>)}
          <TabsTrigger value="leaderboard" className="flex-none px-3">
            Leaderboard
            <span className="rounded bg-slate-200 px-1 py-px text-[11px] font-medium text-slate-600">Soon</span>
          </TabsTrigger>
        </TabsList>
        {TABS.map((t) => (
          <TabsContent key={t.key} value={t.key} className="mt-3">
            {activeTab === t.key && <Discussions type={t.key} description={t.description} />}
          </TabsContent>
        ))}
        <TabsContent value="leaderboard" className="mt-3">
          <Card>
            <CardContent className="flex flex-col items-center gap-2 py-16 text-center">
              <Trophy className="h-8 w-8 text-slate-300" />
              <p className="font-medium text-slate-900">Leaderboard is coming soon</p>
              <p className="text-sm text-slate-500">Weekly rankings will appear here.</p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
