// Main MathQuest UI Application
// This is the root page component that handles navigation and renders different views

"use client"
import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Crown, Network, Users, Brain, Home, LineChart } from "lucide-react";
import UserHomePage from "@/components/User_home_page";
import HomeDashboard from "@/components/home/HomeDashboard";
import Problems, { PROBLEM_LIST_PARAMS } from "@/components/Problems";
import Stats from "@/components/Stats";
import Community, { CommunityTab, COMMUNITY_TABS } from "@/components/Community";
import { COMMUNITY_LIST_PARAMS } from "@/components/Discussions";
import SkillTree from "@/components/SkillTree";
import { signOut, useSession } from "next-auth/react";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";

// ------------------------------------------------------------
// Navigation Components
// ------------------------------------------------------------

import Header from "@/components/header";
import Footer from "@/components/footer";

import SideNav from "@/components/SideNav";
import { PROBLEM_SEARCH_EVENT } from "@/components/appNav";

// Home page version. The redesign (components/home/) replaces User_home_page.
// To roll back, set this to false. Either version can also be opened with ?home=classic or ?home=new.
const USE_NEW_HOME = true;

/**
 * Main MathQuest UI Component
 * Handles page routing and renders the appropriate component based on active page
 */
export default function MathQuestUIMock() {
  const { data: session } = useSession();
  // State to track the currently active page/section
  const [page, setPage] = useState("dashboard");
  const [communityTab, setCommunityTab] = useState<CommunityTab>("all");
  const [useNewHome, setUseNewHome] = useState(USE_NEW_HOME);

  // The Community page and tab stay in the address (?page=community&tab=concept), so the browser's back button
  // from a post returns to the same list instead of Home (2026-12-20). Read once after mount, then kept in sync.
  const [urlReady, setUrlReady] = useState(false);
  React.useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const home = sp.get("home");
    if (home === "classic") setUseNewHome(false);
    if (home === "new") setUseNewHome(true);
    if (sp.get("page") === "community") {
      setPage("community");
      const tab = sp.get("tab");
      if (tab && COMMUNITY_TABS.includes(tab as CommunityTab)) setCommunityTab(tab as CommunityTab);
    } else if (sp.get("page") === "problems" || sp.get("page") === "skill-tree") {
      // The Problems list keeps its search, filters and page in the address too (src/components/Problems.tsx)
      setPage(sp.get("page")!);
    }
    setUrlReady(true);
  }, []);

  React.useEffect(() => {
    if (!urlReady) return;
    const sp = new URLSearchParams(window.location.search);
    if (page === "community") {
      sp.set("page", "community");
      if (communityTab === "all") sp.delete("tab");
      else sp.set("tab", communityTab);
    } else {
      // Leaving Community drops its address parts (list search, sort and page too)
      for (const k of ["tab", ...COMMUNITY_LIST_PARAMS]) sp.delete(k);
      if (page === "problems" || page === "skill-tree") sp.set("page", page);
      else sp.delete("page");
    }
    if (page !== "problems") for (const k of PROBLEM_LIST_PARAMS) sp.delete(k);
    const next = `${window.location.pathname}${sp.size ? `?${sp}` : ""}`;
    if (next !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(window.history.state, "", next);
  }, [urlReady, page, communityTab]);

  // Listen for navigation events from child components (like Dashboard)
  React.useEffect(() => {
    const handleNavigate = (event: CustomEvent) => {
      if (event.detail?.page) {
        setPage(event.detail.page);
      }
    };

    // The header search opens Problems (the words are already in the address; src/components/appNav.ts)
    const openProblems = () => setPage("problems");

    window.addEventListener('navigate-to-page', handleNavigate as EventListener);
    window.addEventListener(PROBLEM_SEARCH_EVENT, openProblems);
    return () => {
      window.removeEventListener('navigate-to-page', handleNavigate as EventListener);
      window.removeEventListener(PROBLEM_SEARCH_EVENT, openProblems);
    };
  }, []);

  return (
    <div className="flex min-h-screen w-full flex-col bg-slate-50 text-slate-900">
      {/* Top Navigation Bar */}
      <Header />

      {/* Main Layout Container */}
      <div className="flex flex-1">
        {/* Left Sidebar Navigation */}
        <SideNav active={page} onChange={setPage} isAdmin={session?.user?.role === 'admin'} />

        {/* Main Content Area */}
        {/* The footer sits in the content column, so the sticky left menu is never pushed up by it at the bottom */}
        <div className="flex min-w-0 flex-1 flex-col">
          <main className="flex-1 overflow-auto">
            {/* Conditional Rendering based on active page */}
            {/* Wait until the address is read, so ?page=skill-tree does not draw (and load) Home first */}
            {page === "dashboard" && urlReady && (useNewHome ? <HomeDashboard /> : <UserHomePage />)}
            {page === "skill-tree" && urlReady && <SkillTree />}
            {page === "problems" && urlReady && <Problems />}
            {page === "community" && urlReady && (
              <Community activeTab={communityTab} onTabChange={(t) => {
                // A new tab starts with an empty search, the default sort and page 1
                const sp = new URLSearchParams(window.location.search);
                COMMUNITY_LIST_PARAMS.forEach((k) => sp.delete(k));
                window.history.replaceState(window.history.state, "", `${window.location.pathname}${sp.size ? `?${sp}` : ""}`);
                setCommunityTab(t);
              }} />
            )}
          </main>
          <Footer compact />
        </div>
      </div>
    </div>
  );
}
