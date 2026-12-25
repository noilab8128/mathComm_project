// The signed-in app's pages, shared by the left menu (SideNav) and the header menu (shown when the left menu is hidden).
// Home, Skill Tree, Problems and Community live inside /dashboard (src/app/dashboard/page.tsx) and switch with the
// "navigate-to-page" event; Stats is its own route.
import { BookOpen, Home, LineChart, Network, Users, type LucideIcon } from "lucide-react";

export type AppPage = "dashboard" | "skill-tree" | "problems" | "stats" | "community";

export const APP_PAGES: { key: AppPage; label: string; icon: LucideIcon }[] = [
  { key: "dashboard", label: "Home", icon: Home },
  { key: "skill-tree", label: "Skill Tree", icon: Network },
  { key: "problems", label: "Problems", icon: BookOpen },
  { key: "stats", label: "Stats", icon: LineChart },
  { key: "community", label: "Community", icon: Users },
];

/** Fired by the header search; the dashboard opens Problems and Problems takes the words (src/components/Problems.tsx). */
export const PROBLEM_SEARCH_EVENT = "mq-problem-search";

type Push = (href: string) => void;

/** The page the address shows now (read when needed: the dashboard changes its address without a navigation). */
export function currentAppPage(): AppPage | null {
  if (typeof window === "undefined") return null;
  const { pathname, search } = window.location;
  if (pathname.startsWith("/dashboard/stats")) return "stats";
  if (pathname !== "/dashboard") return null;
  const page = new URLSearchParams(search).get("page");
  return APP_PAGES.some((p) => p.key === page) ? (page as AppPage) : "dashboard";
}

/** Address of an app page (for links). */
export function appPageHref(key: AppPage): string {
  if (key === "stats") return "/dashboard/stats";
  return key === "dashboard" ? "/dashboard" : `/dashboard?page=${key}`;
}

export function goToAppPage(key: AppPage, push: Push) {
  const onDashboard = window.location.pathname === "/dashboard";
  if (key === "stats") {
    if (!window.location.pathname.startsWith("/dashboard/stats")) push("/dashboard/stats");
  } else if (onDashboard) {
    window.dispatchEvent(new CustomEvent("navigate-to-page", { detail: { page: key } }));
  } else {
    push(appPageHref(key));
  }
}

/** Open Problems with these search words, from any signed-in page. */
export function searchProblems(words: string, push: Push) {
  const q = words.trim();
  if (window.location.pathname !== "/dashboard") {
    push(`/dashboard?page=problems${q ? `&search=${encodeURIComponent(q)}` : ""}`);
    return;
  }
  // Already on the dashboard: put the words in the address (Problems reads it when it opens), then switch page
  const sp = new URLSearchParams();
  sp.set("page", "problems");
  if (q) sp.set("search", q);
  window.history.replaceState(window.history.state, "", `/dashboard?${sp}`);
  window.dispatchEvent(new CustomEvent(PROBLEM_SEARCH_EVENT, { detail: { q } }));
}
