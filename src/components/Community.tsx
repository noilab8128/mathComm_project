"use client";
// Community (2026-12-19): posts by type; Leaderboard stays as a tab and is built later.

import React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Trophy } from "lucide-react";
import Discussions from "./Discussions";

export type CommunityTab = "all" | "problem" | "external" | "concept" | "discussion" | "leaderboard";
export const COMMUNITY_TABS: CommunityTab[] = ["all", "problem", "external", "concept", "discussion", "leaderboard"];

const TABS: { key: Exclude<CommunityTab, "leaderboard">; label: string; title: string; description: string }[] = [
  { key: "all", label: "All", title: "Community", description: "Ask, explain and discuss math with other learners." },
  { key: "problem", label: "Site problems", title: "Site problems", description: "Questions about problems people are solving here." },
  { key: "external", label: "Outside problems", title: "Outside problems", description: "Problems from books, contests and anywhere else." },
  { key: "concept", label: "Concept Q&A", title: "Concept Q&A", description: "Questions about ideas, theorems and methods." },
  { key: "discussion", label: "Discussion", title: "Discussion", description: "Anything else about math and learning." },
];

type CommunityProps = {
  activeTab?: CommunityTab;
  onTabChange?: (tab: CommunityTab) => void;
};

export default function Community({ activeTab = "all", onTabChange }: CommunityProps) {
  return (
    <div className="mx-auto max-w-5xl p-4">
      <Tabs value={activeTab} onValueChange={(v) => onTabChange?.(v as CommunityTab)}>
        <TabsList className="flex-wrap">
          {TABS.map((t) => <TabsTrigger key={t.key} value={t.key}>{t.label}</TabsTrigger>)}
          <TabsTrigger value="leaderboard">Leaderboard</TabsTrigger>
        </TabsList>
        {TABS.map((t) => (
          <TabsContent key={t.key} value={t.key} className="mt-4">
            {activeTab === t.key && <Discussions type={t.key} title={t.title} description={t.description} />}
          </TabsContent>
        ))}
        <TabsContent value="leaderboard" className="mt-4">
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
