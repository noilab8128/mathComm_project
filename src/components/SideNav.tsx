"use client"
import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ShieldAlert, ClipboardCheck } from "lucide-react";
import { canReview } from "@/lib/roles";
import { signOut, useSession } from "next-auth/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SidebarStats, STATS_CHANGED_EVENT } from "@/components/home/StatStrip";
import { APP_PAGES, appPageHref, goToAppPage, type AppPage } from "@/components/appNav";
import { sharedJson } from "@/lib/sharedFetch";

// The left menu, from 1024px wide. Narrower screens get the same pages in the header menu (src/components/header.tsx).
// It stays in place while the page scrolls (sticky below the 57px header).
export default function SideNav({ active, onChange, isAdmin }: { active: string; onChange?: (k: string) => void, isAdmin: boolean }) {
  const { data: session } = useSession();
  const router = useRouter();

  // Level and tier under the name (not the email address, which others could read off a shared or classroom screen).
  // Same request as the numbers above it (src/lib/sharedFetch.ts).
  const [rank, setRank] = useState<string | null>(null);
  useEffect(() => {
    if (!session?.user) return;
    const load = (fresh: boolean) =>
      sharedJson<{ user_stats?: { current_level?: number; tier?: string } }>("/api/user/profile", { fresh })
        .then((p) => {
          const s = p?.user_stats;
          setRank(s ? `Level ${s.current_level ?? 1}${s.tier ? ` · ${s.tier}` : ""}` : null);
        })
        .catch(() => {});
    load(false);
    const reload = () => load(true);
    window.addEventListener(STATS_CHANGED_EVENT, reload);
    return () => window.removeEventListener(STATS_CHANGED_EVENT, reload);
  }, [session?.user]);

  // Real links (open in a new tab, copy the address: UX audit 2026-12-25, M6). A plain click still switches the
  // page in place inside the dashboard, as before (src/components/appNav.ts).
  const handleNav = (e: React.MouseEvent<HTMLAnchorElement>, key: AppPage) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (onChange && key !== "stats" && window.location.pathname === "/dashboard") onChange(key);
    else goToAppPage(key, router.push);
  };

  return (
    <nav aria-label="Pages" className="sticky top-[57px] hidden h-[calc(100vh-57px)] w-56 shrink-0 flex-col self-start overflow-y-auto border-r border-slate-200 bg-white px-3 py-4 lg:flex xl:w-64">
      {/* Navigation Menu Items */}
      <div className="space-y-0.5">
        {APP_PAGES.map(({ key, label, icon: Icon }) => {
          const isActive = active === key;
          return (
            <a
              key={key}
              href={appPageHref(key)}
              onClick={(e) => handleNav(e, key)}
              aria-current={isActive ? "page" : undefined}
              className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors ${
                isActive
                  ? "bg-slate-100 font-medium text-slate-900"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <Icon className={`h-4 w-4 ${isActive ? "text-slate-900" : "text-slate-400"}`} aria-hidden />
              <span>{label}</span>
            </a>
          );
        })}
        {isAdmin && (
          <Link
            href="/admin"
            className="mt-3 flex w-full items-center gap-2.5 rounded-md border-t border-slate-100 px-2.5 pb-1.5 pt-3 text-sm text-slate-600 hover:text-slate-900"
          >
            <ShieldAlert className="h-4 w-4 text-slate-400" />
            <span>Admin</span>
          </Link>
        )}
        {/* Reviewers (not admins) only get the problem-review pages (src/lib/roles.ts) */}
        {!isAdmin && canReview(session?.user?.role) && (
          <Link
            href="/admin/reviews"
            className="mt-3 flex w-full items-center gap-2.5 rounded-md border-t border-slate-100 px-2.5 pb-1.5 pt-3 text-sm text-slate-600 hover:text-slate-900"
          >
            <ClipboardCheck className="h-4 w-4 text-slate-400" />
            <span>Reviews</span>
          </Link>
        )}
      </div>

      {/* Solved / rating / streak / level */}
      {session?.user && (
        <div className="mt-5">
          <SidebarStats />
        </div>
      )}

      {/* Signed-in user */}
      <div className="mt-auto border-t border-slate-100 pt-3">
        <div className="flex items-center gap-2.5 px-1">
          <Avatar className="h-7 w-7">
            {session?.user?.image ? (
              <AvatarImage src={session.user.image} alt={session.user.name || "User"} />
            ) : (
              <AvatarFallback className="bg-slate-100 text-xs text-slate-600">{session?.user?.name?.charAt(0) || "U"}</AvatarFallback>
            )}
          </Avatar>
          <div className="min-w-0">
            <div className="truncate text-sm font-medium text-slate-900">{session?.user?.name || "…"}</div>
            {rank && <div className="truncate text-xs text-slate-500">{rank}</div>}
          </div>
        </div>
        <Button
          variant="ghost"
          className="mt-2 h-8 w-full justify-start px-2 text-sm font-normal text-slate-500 hover:bg-slate-50 hover:text-slate-900"
          onClick={() => signOut({ callbackUrl: '/' })}
        >
          Log out
        </Button>
      </div>
    </nav>
  );
}
