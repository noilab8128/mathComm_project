"use client";

import React, { useState, useEffect, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Search, Shield, ShieldOff, MoreHorizontal, Loader2, ClipboardCheck, RefreshCw, X } from "lucide-react";
import { ROLES, ROLE_LABELS, type Role } from "@/lib/roles";
import { shortDate } from "@/lib/problemIds";
import { Pagination } from "@/components/admin/Pagination";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface UserDisplay {
    id: string;
    name: string;
    email: string;
    image: string;
    role: Role;
    createdAt: string | null;
    /** user_stats.last_activity_date: the last day the user solved or submitted */
    lastActive: string | null;
    /** "google", "facebook", "email" */
    signIn: string[];
    onboarded: boolean;
    level: number;
    xp: number;
    rp: number;
    tier: string;
    problems_solved: number;
    problems_attempted: number;
    streak: number;
    longest_streak: number;
}

interface CategoryStat {
    category_name: string;
    ranking_points: number;
    tier: string;
}

interface ActivityLog {
    id: string;
    action_type: string;
    xp_change: number;
    rp_change: number;
    description: string;
    created_at: string;
    problem_title?: string;
    problem_id?: string | null;
    problem_code?: string | null;
}

interface UserDetails {
    categoryStats: CategoryStat[];
    logs: ActivityLog[];
}

type SortKey = "xp" | "joined" | "active" | "name";
const SORTS: { key: SortKey; label: string }[] = [
    { key: "xp", label: "Most XP" },
    { key: "active", label: "Recently active" },
    { key: "joined", label: "Newest members" },
    { key: "name", label: "Name (A–Z)" },
];

const SIGN_IN_LABELS: Record<string, string> = { google: "Google", facebook: "Facebook", email: "Email" };

const DAY = 24 * 60 * 60 * 1000;

/** Days since a date ("2026-12-18" or an ISO time); null when unknown */
function daysAgo(value: string | null): number | null {
    if (!value) return null;
    const t = new Date(value).getTime();
    if (Number.isNaN(t)) return null;
    return Math.max(0, Math.floor((Date.now() - t) / DAY));
}

function activeLabel(value: string | null) {
    const d = daysAgo(value);
    if (d === null) return "Never";
    if (d === 0) return "Today";
    if (d === 1) return "Yesterday";
    return `${d} days ago`;
}

function accuracy(u: UserDisplay) {
    return u.problems_attempted > 0 ? Math.round((u.problems_solved / u.problems_attempted) * 100) : null;
}

/** Profile picture, or the user's initials when there is none or it fails to load. Initials are drawn here, so names
 *  are not sent to an outside avatar service. */
function Avatar({ name, image, size = 9 }: { name: string; image: string; size?: 9 | 12 }) {
    const [failed, setFailed] = useState(false);
    const box = size === 12 ? "w-12 h-12 text-base" : "w-9 h-9 text-xs";
    if (image && !failed) {
        // eslint-disable-next-line @next/next/no-img-element
        return <img src={image} alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} className={`${box} rounded-full bg-slate-100 shrink-0 object-cover`} />;
    }
    const initials = (name || "?").trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
    return <span aria-hidden className={`${box} rounded-full bg-slate-200 text-slate-700 font-semibold shrink-0 inline-flex items-center justify-center`}>{initials}</span>;
}

function RoleBadge({ role }: { role: Role }) {
    return (
        <Badge variant="secondary" className={
            role === "admin" ? "bg-slate-100 text-slate-900 hover:bg-slate-100"
                : role === "reviewer" ? "bg-indigo-50 text-indigo-700 hover:bg-indigo-50"
                    : "bg-slate-50 text-slate-500 hover:bg-slate-50"}>
            {role === "admin" ? <Shield className="w-3 h-3 mr-1" /> : role === "reviewer" ? <ClipboardCheck className="w-3 h-3 mr-1" /> : null}
            {ROLE_LABELS[role]}
        </Badge>
    );
}

export default function UsersManagementPage() {
    const [users, setUsers] = useState<UserDisplay[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [searchQuery, setSearchQuery] = useState("");
    const [roleFilter, setRoleFilter] = useState<Role | "all">("all");
    const [sort, setSort] = useState<SortKey>("xp");
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);

    // Details panel
    const [selectedUser, setSelectedUser] = useState<UserDisplay | null>(null);
    const [userDetails, setUserDetails] = useState<UserDetails | null>(null);
    const [isDetailsLoading, setIsDetailsLoading] = useState(false);

    // Points adjustment
    const [xpAdjust, setXpAdjust] = useState("");
    const [rpAdjust, setRpAdjust] = useState("");
    const [adjustReason, setAdjustReason] = useState("");
    const [adjustMessage, setAdjustMessage] = useState<{ ok: boolean; text: string } | null>(null);

    const fetchUsers = async () => {
        setLoadError("");
        try {
            const res = await fetch("/api/admin/users");
            if (!res.ok) throw new Error(`The user list could not be loaded (${res.status}).`);
            const data = await res.json();
            const list: UserDisplay[] = data.users || [];
            setUsers(list);
            // keep the open panel in step with the list
            setSelectedUser((cur) => (cur ? list.find((u) => u.id === cur.id) ?? cur : cur));
        } catch (error) {
            setLoadError(error instanceof Error ? error.message : "The user list could not be loaded.");
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchUsers();
    }, []);

    // Esc closes the details panel
    useEffect(() => {
        if (!selectedUser) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setSelectedUser(null); };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [selectedUser]);

    // Roles: admin (everything), reviewer (problem reviews only), user. See src/lib/roles.ts.
    const handleSetRole = async (user: UserDisplay, newRole: Role) => {
        const currentRole = user.role;
        if (newRole === currentRole) return;
        const what = newRole === "admin" ? "Admins can change everything, including roles."
            : newRole === "reviewer" ? "Reviewers can only review problems."
                : "The user loses access to the admin pages.";
        if (!window.confirm(`Make ${user.name} ${ROLE_LABELS[newRole]}?\n${what}`)) return;

        setUsers((list) => list.map((u) => (u.id === user.id ? { ...u, role: newRole } : u)));
        try {
            const res = await fetch("/api/admin/users", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ userId: user.id, newRole }),
            });
            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.error || "Failed to update role");
            }
        } catch (error) {
            window.alert(error instanceof Error ? error.message : "Failed to update role");
            setUsers((list) => list.map((u) => (u.id === user.id ? { ...u, role: currentRole } : u)));
        }
    };

    const handleViewDetails = async (user: UserDisplay) => {
        setSelectedUser(user);
        setUserDetails(null);
        setIsDetailsLoading(true);
        setXpAdjust("");
        setRpAdjust("");
        setAdjustReason("");
        setAdjustMessage(null);

        try {
            const res = await fetch(`/api/admin/users/${user.id}`);
            if (res.ok) setUserDetails(await res.json());
        } catch (error) {
            console.error("Failed to fetch user details", error);
        } finally {
            setIsDetailsLoading(false);
        }
    };

    const handleAdjustPoints = async () => {
        if (!selectedUser) return;
        const xpNum = parseInt(xpAdjust) || 0;
        const rpNum = parseInt(rpAdjust) || 0;
        if (xpNum === 0 && rpNum === 0) {
            setAdjustMessage({ ok: false, text: "Enter an XP or RP change first." });
            return;
        }
        try {
            const res = await fetch(`/api/admin/users/${selectedUser.id}/points`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ xp_change: xpNum, rp_change: rpNum, description: adjustReason || "Admin adjustment" }),
            });
            if (!res.ok) throw new Error(`Not saved (${res.status}).`);
            const saved = selectedUser;
            await fetchUsers();
            await handleViewDetails(saved);
            setAdjustMessage({ ok: true, text: `Saved: ${xpNum ? `${xpNum > 0 ? "+" : ""}${xpNum} XP` : ""}${xpNum && rpNum ? ", " : ""}${rpNum ? `${rpNum > 0 ? "+" : ""}${rpNum} RP` : ""}.` });
        } catch (error) {
            setAdjustMessage({ ok: false, text: error instanceof Error ? error.message : "Not saved." });
        }
    };

    const counts = useMemo(() => {
        const c = { all: users.length, admin: 0, reviewer: 0, user: 0, active7: 0, newThisMonth: 0 };
        const monthAgo = Date.now() - 30 * DAY;
        for (const u of users) {
            c[u.role] += 1;
            const d = daysAgo(u.lastActive);
            if (d !== null && d < 7) c.active7 += 1;
            if (u.createdAt && new Date(u.createdAt).getTime() >= monthAgo) c.newThisMonth += 1;
        }
        return c;
    }, [users]);

    const filteredUsers = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        const list = users.filter((u) =>
            (roleFilter === "all" || u.role === roleFilter) &&
            (!q || u.name?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q) || u.id.startsWith(q)));
        const time = (v: string | null) => (v ? new Date(v).getTime() || 0 : 0);
        return [...list].sort((a, b) =>
            sort === "joined" ? time(b.createdAt) - time(a.createdAt)
                : sort === "active" ? time(b.lastActive) - time(a.lastActive)
                    : sort === "name" ? a.name.localeCompare(b.name)
                        : b.xp - a.xp);
    }, [users, searchQuery, roleFilter, sort]);

    const totalPages = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
    const current = Math.min(page, totalPages);
    const pageRows = filteredUsers.slice((current - 1) * pageSize, current * pageSize);
    const resetPage = () => setPage(1);

    const chip = (active: boolean) =>
        `px-2 py-1 rounded-full text-xs border transition-colors ${active ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"}`;

    return (
        <div className="space-y-4">
            {/* One line: what the page is for, a summary, refresh */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-slate-500">
                    Accounts, roles and progress. Admin: everything · Reviewer: problem reviews only · User: students.
                </p>
                <Button variant="outline" size="sm" onClick={() => { setIsLoading(true); fetchUsers(); }} className="bg-white">
                    <RefreshCw className={`w-4 h-4 mr-2 ${isLoading ? "animate-spin" : ""}`} /> Refresh
                </Button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                    { label: "Accounts", value: counts.all, note: `${counts.newThisMonth} joined in the last 30 days` },
                    { label: "Active in 7 days", value: counts.active7, note: "solved or submitted at least once" },
                    { label: "Admins", value: counts.admin, note: "can change everything" },
                    { label: "Reviewers", value: counts.reviewer, note: "review problems only" },
                ].map((c) => (
                    <div key={c.label} className="bg-white rounded-lg border border-slate-200 shadow-sm px-4 py-3">
                        <div className="text-xs text-slate-500">{c.label}</div>
                        <div className="flex items-baseline gap-2">
                            <span className="text-2xl font-bold text-slate-900 tabular-nums">{isLoading ? "–" : c.value}</span>
                            <span className="text-xs text-slate-500 truncate">{c.note}</span>
                        </div>
                    </div>
                ))}
            </div>

            <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
                <div className="p-3 border-b border-slate-200 flex flex-wrap items-center gap-2 bg-slate-50/50">
                    <div className="relative flex-1 min-w-[220px] max-w-sm">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <Input
                            aria-label="Search users"
                            placeholder="Search name or email…"
                            className="h-9 pl-9 bg-white border-slate-300"
                            value={searchQuery}
                            onChange={(e) => { setSearchQuery(e.target.value); resetPage(); }}
                        />
                    </div>
                    <div className="flex flex-wrap gap-1" role="group" aria-label="Role">
                        {(["all", ...[...ROLES].reverse()] as (Role | "all")[]).map((r) => (
                            <button key={r} type="button" aria-pressed={roleFilter === r} className={chip(roleFilter === r)}
                                onClick={() => { setRoleFilter(r); resetPage(); }}>
                                {r === "all" ? "All" : ROLE_LABELS[r]} <span className="opacity-70 tabular-nums">{counts[r]}</span>
                            </button>
                        ))}
                    </div>
                    <select aria-label="Sort users" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}
                        className="ml-auto h-9 rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-700">
                        {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                    </select>
                </div>

                {loadError && <div className="px-4 py-2 text-sm text-red-700 bg-red-50 border-b border-red-100">{loadError}</div>}

                <div className="overflow-x-auto">
                    <Table>
                        <TableHeader>
                            <TableRow className="bg-slate-50">
                                <TableHead>User</TableHead>
                                <TableHead>Role</TableHead>
                                <TableHead>Sign-in</TableHead>
                                <TableHead>Progress</TableHead>
                                <TableHead>Solved</TableHead>
                                <TableHead>Last active</TableHead>
                                <TableHead>Joined</TableHead>
                                <TableHead className="text-right"><span className="sr-only">Actions</span></TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {isLoading && users.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={8} className="h-32 text-center">
                                        <Loader2 className="h-6 w-6 animate-spin mx-auto text-slate-700 mb-2" />
                                        <p className="text-sm text-slate-500">Loading users…</p>
                                    </TableCell>
                                </TableRow>
                            ) : pageRows.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={8} className="h-24 text-center text-slate-500">
                                        {searchQuery ? <>No users match &quot;{searchQuery}&quot;.</> : "No users in this group."}
                                    </TableCell>
                                </TableRow>
                            ) : (
                                pageRows.map((user) => {
                                    const acc = accuracy(user);
                                    return (
                                        <TableRow key={user.id}>
                                            <TableCell>
                                                <button type="button" onClick={() => handleViewDetails(user)}
                                                    className="flex items-center gap-3 text-left rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                                                    title="Open details">
                                                    <Avatar name={user.name} image={user.image} />
                                                    <span className="min-w-0">
                                                        <span className="block font-medium text-slate-900 hover:underline truncate max-w-[220px]">{user.name}</span>
                                                        <span className="block text-xs text-slate-500 truncate max-w-[220px]">{user.email}</span>
                                                    </span>
                                                </button>
                                            </TableCell>
                                            <TableCell><RoleBadge role={user.role} /></TableCell>
                                            <TableCell className="text-sm text-slate-600 whitespace-nowrap">
                                                {user.signIn.length ? user.signIn.map((s) => SIGN_IN_LABELS[s] || s).join(", ") : "—"}
                                            </TableCell>
                                            <TableCell className="whitespace-nowrap">
                                                <div className="flex items-center gap-2">
                                                    <Badge className="bg-slate-900">{user.tier}</Badge>
                                                    <span className="text-sm font-semibold">Lv.{user.level}</span>
                                                </div>
                                                <div className="text-xs text-slate-500 mt-0.5 tabular-nums">{user.xp.toLocaleString()} XP · {user.rp.toLocaleString()} RP</div>
                                            </TableCell>
                                            <TableCell className="text-sm whitespace-nowrap tabular-nums">
                                                <span className="font-medium text-slate-900">{user.problems_solved}</span>
                                                <span className="text-slate-500"> / {user.problems_attempted} tried</span>
                                                {acc !== null && <div className="text-xs text-slate-500">{acc}% correct</div>}
                                            </TableCell>
                                            <TableCell className="text-sm text-slate-600 whitespace-nowrap" title={user.lastActive ? shortDate(user.lastActive) : undefined}>
                                                {activeLabel(user.lastActive)}
                                                {user.streak > 1 && <div className="text-xs text-slate-500">{user.streak}-day streak</div>}
                                            </TableCell>
                                            <TableCell className="text-sm text-slate-500 whitespace-nowrap tabular-nums">
                                                {user.createdAt ? shortDate(user.createdAt) : "—"}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <Button variant="ghost" className="h-8 w-8 p-0" aria-label={`Actions for ${user.name}`}>
                                                            <MoreHorizontal className="h-4 w-4" />
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end" className="bg-white shadow-sm border border-slate-200">
                                                        <DropdownMenuItem onClick={() => handleViewDetails(user)} className="cursor-pointer">
                                                            View details
                                                        </DropdownMenuItem>
                                                        <DropdownMenuSeparator />
                                                        <DropdownMenuLabel className="text-xs text-slate-500">Change role</DropdownMenuLabel>
                                                        {ROLES.filter((r) => r !== user.role).map((r) => (
                                                            <DropdownMenuItem key={r} onClick={() => handleSetRole(user, r)} className="cursor-pointer">
                                                                {r === "admin" ? <Shield className="w-4 h-4 mr-2" />
                                                                    : r === "reviewer" ? <ClipboardCheck className="w-4 h-4 mr-2" />
                                                                        : <ShieldOff className="w-4 h-4 mr-2" />}
                                                                Make {ROLE_LABELS[r]}
                                                            </DropdownMenuItem>
                                                        ))}
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })
                            )}
                        </TableBody>
                    </Table>
                </div>

                {filteredUsers.length > 0 && (
                    <div className="border-t border-slate-200 px-3 py-2">
                        <Pagination
                            id="user-page"
                            currentPage={current}
                            pageSize={pageSize}
                            totalCount={filteredUsers.length}
                            totalPages={totalPages}
                            onPageChange={setPage}
                            onPageSizeChange={(n) => { setPageSize(n); resetPage(); }}
                            itemLabel="users"
                        />
                    </div>
                )}
            </div>

            {/* Details panel */}
            {selectedUser && (
                <>
                    <div className="fixed inset-0 bg-black/30 z-40" onClick={() => setSelectedUser(null)} aria-hidden />
                    <div role="dialog" aria-modal="true" aria-labelledby="user-details-title"
                        className="fixed inset-y-0 right-0 w-full max-w-md bg-white shadow-lg z-50 flex flex-col">
                        <div className="px-5 py-4 border-b flex items-center gap-3 bg-slate-50">
                            <Avatar name={selectedUser.name} image={selectedUser.image} size={12} />
                            <div className="min-w-0 flex-1">
                                <h3 id="user-details-title" className="font-bold text-lg truncate">{selectedUser.name}</h3>
                                <p className="text-sm text-slate-500 truncate">{selectedUser.email}</p>
                            </div>
                            <Button variant="ghost" size="sm" onClick={() => setSelectedUser(null)} aria-label="Close"><X className="w-4 h-4" /></Button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-5 space-y-6">
                            <section>
                                <h4 className="text-xs font-semibold text-slate-900 mb-2 uppercase tracking-wider">Account</h4>
                                <dl className="grid grid-cols-[110px_1fr] gap-y-1.5 text-sm">
                                    <dt className="text-slate-500">Role</dt><dd><RoleBadge role={selectedUser.role} /></dd>
                                    <dt className="text-slate-500">Sign-in</dt><dd>{selectedUser.signIn.length ? selectedUser.signIn.map((s) => SIGN_IN_LABELS[s] || s).join(", ") : "—"}</dd>
                                    <dt className="text-slate-500">Joined</dt><dd>{selectedUser.createdAt ? shortDate(selectedUser.createdAt) : "—"}</dd>
                                    <dt className="text-slate-500">Last active</dt><dd>{activeLabel(selectedUser.lastActive)}{selectedUser.lastActive ? ` (${shortDate(selectedUser.lastActive)})` : ""}</dd>
                                    <dt className="text-slate-500">Set-up</dt><dd>{selectedUser.onboarded ? "Finished" : "Not finished"}</dd>
                                    <dt className="text-slate-500">User ID</dt><dd className="font-mono text-xs text-slate-600 break-all">{selectedUser.id}</dd>
                                </dl>
                            </section>

                            <section>
                                <h4 className="text-xs font-semibold text-slate-900 mb-2 uppercase tracking-wider">Progress</h4>
                                <div className="grid grid-cols-3 gap-2">
                                    {[
                                        { label: "Level", value: String(selectedUser.level) },
                                        { label: "Tier", value: selectedUser.tier },
                                        { label: "XP", value: selectedUser.xp.toLocaleString() },
                                        { label: "RP", value: selectedUser.rp.toLocaleString() },
                                        { label: "Solved / tried", value: `${selectedUser.problems_solved} / ${selectedUser.problems_attempted}` },
                                        { label: "Streak (best)", value: `${selectedUser.streak} (${selectedUser.longest_streak})` },
                                    ].map((c) => (
                                        <div key={c.label} className="bg-slate-50 px-3 py-2 rounded-lg border border-slate-200">
                                            <div className="text-xs text-slate-500">{c.label}</div>
                                            <div className="text-base font-bold tabular-nums truncate">{c.value}</div>
                                        </div>
                                    ))}
                                </div>
                            </section>

                            {isDetailsLoading ? (
                                <div className="flex justify-center py-6"><Loader2 className="animate-spin text-slate-500" /></div>
                            ) : userDetails ? (
                                <>
                                    <section>
                                        <h4 className="text-xs font-semibold text-slate-900 mb-2 uppercase tracking-wider">By topic</h4>
                                        {userDetails.categoryStats.length === 0 ? (
                                            <p className="text-sm text-slate-500">No topic data yet.</p>
                                        ) : (
                                            <div className="space-y-1.5">
                                                {userDetails.categoryStats.map((cat, i) => (
                                                    <div key={i} className="flex justify-between items-center bg-slate-50 px-2 py-1.5 rounded border border-slate-100">
                                                        <span className="text-sm font-medium">{cat.category_name || "Unknown topic"}</span>
                                                        <span className="flex items-center gap-2">
                                                            <span className="text-xs text-slate-500">{cat.ranking_points} RP</span>
                                                            <Badge variant="outline" className="text-xs">{cat.tier}</Badge>
                                                        </span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </section>

                                    <section>
                                        <h4 className="text-xs font-semibold text-slate-900 mb-2 uppercase tracking-wider">Recent activity</h4>
                                        {userDetails.logs.length === 0 ? (
                                            <p className="text-sm text-slate-500">No activity yet.</p>
                                        ) : (
                                            <ol className="space-y-2.5 relative before:absolute before:inset-y-0 before:left-2 before:w-px before:bg-slate-200 ml-2">
                                                {userDetails.logs.map((log) => (
                                                    <li key={log.id} className="relative pl-6">
                                                        <div className="absolute left-1 top-1.5 w-2 h-2 rounded-full bg-slate-700 ring-4 ring-white" />
                                                        <div className="text-xs text-slate-500">{new Date(log.created_at).toLocaleString()}</div>
                                                        <div className="text-sm font-medium text-slate-900">
                                                            {log.action_type === "PROBLEM_SOLVED" ? `Solved: ${log.problem_title || "a problem"}` : log.description}
                                                        </div>
                                                        {log.problem_code && (
                                                            <div className="text-[11px] text-slate-500 truncate">
                                                                <a href={`/admin/reviews/${log.problem_id}`} className="font-mono text-slate-400 hover:text-slate-700 hover:underline" title="Open this problem's review page">
                                                                    {log.problem_code}
                                                                </a>
                                                                {log.action_type !== "PROBLEM_SOLVED" && log.problem_title && <span title={log.problem_title}> · {log.problem_title}</span>}
                                                            </div>
                                                        )}
                                                        <div className="text-xs text-slate-700">
                                                            {log.xp_change > 0 ? `+${log.xp_change} XP` : log.xp_change < 0 ? `${log.xp_change} XP` : ""}
                                                            {log.rp_change !== 0 ? ` · ${log.rp_change > 0 ? "+" : ""}${log.rp_change} RP` : ""}
                                                        </div>
                                                    </li>
                                                ))}
                                            </ol>
                                        )}
                                    </section>
                                </>
                            ) : (
                                <p className="text-sm text-slate-500">Details could not be loaded.</p>
                            )}

                            {/* Rarely used, so it comes last */}
                            <section className="bg-yellow-50/50 p-4 rounded-lg border border-yellow-200">
                                <h4 className="text-sm font-semibold text-yellow-800 mb-1">Adjust points</h4>
                                <p className="text-xs text-slate-600 mb-3">Adds to or takes from the totals. Saved in the user&apos;s activity with the reason.</p>
                                <div className="space-y-3">
                                    <div className="flex gap-3">
                                        <div className="flex-1">
                                            <label htmlFor="adjust-xp" className="text-xs text-slate-600 mb-1 block">XP change (+/−)</label>
                                            <Input id="adjust-xp" type="number" placeholder="e.g. 500" value={xpAdjust} onChange={(e) => setXpAdjust(e.target.value)} className="bg-white" />
                                        </div>
                                        <div className="flex-1">
                                            <label htmlFor="adjust-rp" className="text-xs text-slate-600 mb-1 block">RP change (+/−)</label>
                                            <Input id="adjust-rp" type="number" placeholder="e.g. 50" value={rpAdjust} onChange={(e) => setRpAdjust(e.target.value)} className="bg-white" />
                                        </div>
                                    </div>
                                    <div>
                                        <label htmlFor="adjust-reason" className="text-xs text-slate-600 mb-1 block">Reason (saved)</label>
                                        <Input id="adjust-reason" placeholder="e.g. Event winner bonus" value={adjustReason} onChange={(e) => setAdjustReason(e.target.value)} className="bg-white" />
                                    </div>
                                    <Button onClick={handleAdjustPoints} className="w-full bg-yellow-600 hover:bg-yellow-700 text-white">Apply adjustment</Button>
                                    {adjustMessage && (
                                        <p role="status" className={`text-xs ${adjustMessage.ok ? "text-emerald-700" : "text-red-700"}`}>{adjustMessage.text}</p>
                                    )}
                                </div>
                            </section>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}
