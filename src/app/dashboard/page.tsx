// Main MathQuest UI Application
// This is the root page component that handles navigation and renders different views

"use client"
import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Crown, Network, Users, Brain, Home, LineChart } from "lucide-react";
import UserHomePage from "@/components/User_home_page";
import HomeDashboard from "@/components/home/HomeDashboard";
import Problems from "@/components/Problems";
import Stats from "@/components/Stats";
import Community, { CommunityTab } from "@/components/Community";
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

  React.useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const home = sp.get("home");
    if (home === "classic") setUseNewHome(false);
    if (home === "new") setUseNewHome(true);
    // /dashboard?page=community (links back from a Community post)
    if (sp.get("page") === "community") {
      setPage("community");
      sp.delete("page");
      window.history.replaceState(null, "", `${window.location.pathname}${sp.size ? `?${sp}` : ""}`);
    }
  }, []);

  // Listen for navigation events from child components (like Dashboard)
  React.useEffect(() => {
    const handleNavigate = (event: CustomEvent) => {
      if (event.detail?.page) {
        setPage(event.detail.page);
      }
    };

    window.addEventListener('navigate-to-page', handleNavigate as EventListener);
    return () => {
      window.removeEventListener('navigate-to-page', handleNavigate as EventListener);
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
        <main className="flex-1 overflow-auto">
          {/* Conditional Rendering based on active page */}
          {page === "dashboard" && (useNewHome ? <HomeDashboard /> : <UserHomePage />)}
          {page === "skill-tree" && <SkillTree />}
          {page === "problems" && <Problems />}
          {page === "community" && <Community activeTab={communityTab} onTabChange={setCommunityTab} />}
        </main>
      </div>

      {/* Footer */}
      <Footer />
    </div>
  );
}
