"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Menu, Settings, HelpCircle, LogOut, X, Search, Heart, ShieldAlert, ClipboardCheck } from "lucide-react";
import { signOut, useSession } from "next-auth/react";
import { canReview, isAdminRole } from "@/lib/roles";
import NotificationBell from "@/components/community/NotificationBell";
import { DONATE_URL } from "@/lib/site";
import { APP_PAGES, currentAppPage, goToAppPage, searchProblems, type AppPage } from "@/components/appNav";

const menuItem = "group flex w-full items-center px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 hover:text-slate-900";
const menuIcon = "mr-3 h-4 w-4 text-slate-400 group-hover:text-slate-500";

// noSideNav: pages without the left menu (Settings, the info pages) list the app's pages in the menu at every width.
const Header = ({ noSideNav = false }: { noSideNav?: boolean }) => {
    const { data: session } = useSession();
    const isAdmin = isAdminRole(session?.user?.role);
    // Reviewers (not admins) only get the problem-review pages (src/lib/roles.ts)
    const isReviewerOnly = !isAdmin && canReview(session?.user?.role);
    const router = useRouter();
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [activePage, setActivePage] = useState<AppPage | null>(null);
    const [searchWords, setSearchWords] = useState("");
    const menuRef = useRef<HTMLDivElement>(null);

    const toggleMenu = () => {
        // The dashboard changes its address without a navigation, so read the current page when the menu opens
        if (!isMenuOpen) setActivePage(currentAppPage());
        setIsMenuOpen(!isMenuOpen);
    };

    // The menu closes on a click outside it or on Esc
    useEffect(() => {
        if (!isMenuOpen) return;
        const onDown = (e: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(e.target as Node)) setIsMenuOpen(false);
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") setIsMenuOpen(false);
        };
        document.addEventListener("mousedown", onDown);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("mousedown", onDown);
            document.removeEventListener("keydown", onKey);
        };
    }, [isMenuOpen]);

    const close = () => setIsMenuOpen(false);

    return (
        <header className="w-full bg-white/95 backdrop-blur border-b border-slate-200 sticky top-0 z-50">
            <div className="px-4 sm:px-6">
                <div className="flex h-14 items-center gap-6">
                    {/* Logo and name */}
                    <Link href="/dashboard" className="flex shrink-0 items-center gap-2.5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                            src="/noilab_logo.png"
                            alt="noi.lab Logo"
                            className="h-7 w-7 object-contain mix-blend-multiply"
                        />
                        <span className="text-[15px] font-semibold tracking-tight text-slate-900">
                            Math Quest
                        </span>
                    </Link>

                    {/* Search: Enter opens Problems with these words */}
                    {session?.user && (
                        <form
                            role="search"
                            className="relative hidden w-full max-w-sm md:block"
                            onSubmit={(e) => {
                                e.preventDefault();
                                searchProblems(searchWords, router.push);
                                setSearchWords("");
                            }}
                        >
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
                            <input
                                type="search"
                                value={searchWords}
                                onChange={(e) => setSearchWords(e.target.value)}
                                placeholder="Search problems"
                                aria-label="Search problems"
                                enterKeyHint="search"
                                className="h-9 w-full rounded-md border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none"
                            />
                        </form>
                    )}

                    {/* Right side */}
                    <div className="ml-auto flex items-center gap-1">
                        {/* Donate, always in sight next to the bell (2026-12-27); the ☰ menu keeps "Support Math Quest" too.
                            Neutral outline like the other header controls, only the heart in rose (2026-12-30). */}
                        <a
                            href={DONATE_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="Donate to Math Quest (opens PayPal)"
                            title="Donate to Math Quest (PayPal)"
                            className="mr-1 inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-sm font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                        >
                            <Heart className="h-4 w-4 fill-rose-500 text-rose-500" aria-hidden />
                            <span className="hidden min-[380px]:inline">Donate</span>
                        </a>
                        {session?.user && <NotificationBell />}

                        {/* Menu Toggle and Dropdown Container */}
                        <div className="relative" ref={menuRef}>
                            <button
                                onClick={toggleMenu}
                                className="rounded-md p-2 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                                aria-label={isMenuOpen ? "Close menu" : "Open menu"}
                                aria-expanded={isMenuOpen}
                                aria-haspopup="menu"
                            >
                                {isMenuOpen ? (
                                    <X className="h-5 w-5" />
                                ) : (
                                    <Menu className="h-5 w-5" />
                                )}
                            </button>

                            {/* Dropdown Menu */}
                            {isMenuOpen && (
                                <div className="absolute right-0 z-50 mt-2 w-52 origin-top-right divide-y divide-slate-100 rounded-md border border-slate-200 bg-white shadow-md focus:outline-none">
                                    {/* The app's pages, while the left menu is hidden (narrower than 1024px, or a page without it) */}
                                    {session?.user && (
                                        <nav aria-label="Pages" className={noSideNav ? "py-1" : "py-1 lg:hidden"}>
                                            {APP_PAGES.map(({ key, label, icon: Icon }) => (
                                                <button
                                                    key={key}
                                                    type="button"
                                                    aria-current={activePage === key ? "page" : undefined}
                                                    className={`${menuItem} ${activePage === key ? "bg-slate-50 font-medium text-slate-900" : ""}`}
                                                    onClick={() => {
                                                        close();
                                                        goToAppPage(key, router.push);
                                                    }}
                                                >
                                                    <Icon className={activePage === key ? "mr-3 h-4 w-4 text-slate-900" : menuIcon} aria-hidden />
                                                    {label}
                                                </button>
                                            ))}
                                        </nav>
                                    )}
                                    <div className="py-1">
                                        <Link href="/settings" className={menuItem} onClick={close}>
                                            <Settings className={menuIcon} aria-hidden />
                                            Settings
                                        </Link>
                                        <Link href="/faq" className={menuItem} onClick={close}>
                                            <HelpCircle className={menuIcon} aria-hidden />
                                            Help
                                        </Link>
                                        <a href={DONATE_URL} target="_blank" rel="noopener noreferrer" className={menuItem} onClick={close}>
                                            <Heart className={menuIcon} aria-hidden />
                                            Support Math Quest
                                        </a>
                                        {isAdmin && (
                                            <Link
                                                href="/admin"
                                                className="group flex items-center px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-slate-900 border-t border-slate-100"
                                                onClick={() => setIsMenuOpen(false)}
                                            >
                                                <ShieldAlert className="mr-3 h-4 w-4 text-slate-400 group-hover:text-slate-500" />
                                                Admin Dashboard
                                            </Link>
                                        )}
                                        {isReviewerOnly && (
                                            <Link
                                                href="/admin/reviews"
                                                className="group flex items-center px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-slate-900 border-t border-slate-100"
                                                onClick={() => setIsMenuOpen(false)}
                                            >
                                                <ClipboardCheck className="mr-3 h-4 w-4 text-slate-400 group-hover:text-slate-500" />
                                                Problem Reviews
                                            </Link>
                                        )}
                                    </div>
                                    <div className="py-1">
                                        <button
                                            className="group flex w-full items-center px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                                            onClick={() => {
                                                setIsMenuOpen(false);
                                                signOut({ callbackUrl: '/' });
                                            }}
                                        >
                                            <LogOut className="mr-3 h-4 w-4 text-slate-400 group-hover:text-slate-500" />
                                            Log out
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </header>
    );
};

export default Header;
