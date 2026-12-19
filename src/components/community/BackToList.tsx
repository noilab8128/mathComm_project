"use client";
// "Back to the list" for Community pages (2026-12-20). Returns to the same list (tab, search, sort, page):
// when the post was opened from the list, it goes back in history (the list keeps its place); otherwise it opens the
// list address the list saved last (sessionStorage), or the Community start page.

import { useRouter } from "next/navigation";
import { ArrowLeft, List } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LIST_URL_KEY } from "@/components/Discussions";

export const OPENED_FROM_LIST_KEY = "community:opened-from-list";

export function listUrl(): string {
  try {
    return sessionStorage.getItem(LIST_URL_KEY) || "/dashboard?page=community";
  } catch {
    return "/dashboard?page=community";
  }
}

export default function BackToList({ postId, variant = "link" }: { postId?: string; variant?: "link" | "button" }) {
  const router = useRouter();
  const go = () => {
    let fromList = false;
    try { fromList = !!postId && sessionStorage.getItem(OPENED_FROM_LIST_KEY) === postId; } catch { /* private mode */ }
    if (fromList && window.history.length > 1) router.back();
    else router.push(listUrl());
  };
  if (variant === "button") {
    return <Button variant="outline" onClick={go}><List className="mr-1 h-4 w-4" /> Back to the list</Button>;
  }
  return (
    <button type="button" onClick={go} className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900">
      <ArrowLeft className="h-4 w-4" /> Back to the list
    </button>
  );
}
