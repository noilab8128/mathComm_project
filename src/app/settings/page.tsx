"use client";

import { useState, useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import Header from "@/components/header";
import SideNav from "@/components/SideNav";
import Footer from "@/components/footer";
import { isAdminRole } from "@/lib/roles";
import { forgetShared } from "@/lib/sharedFetch";
import { squareAvatar } from "@/lib/imageUtils";

export default function SettingsPage() {
    const { data: session, update } = useSession();

    const [isLoading, setIsLoading] = useState(false);
    const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);
    const [photoBusy, setPhotoBusy] = useState(false);
    const photoInput = useRef<HTMLInputElement>(null);

    // Profile photo (src/app/api/user/avatar): the browser crops it to a 512 x 512 square first
    const changePhoto = async (file: File | undefined) => {
        if (!file) return;
        setMessage(null);
        setPhotoBusy(true);
        try {
            const blob = await squareAvatar(file);
            const form = new FormData();
            form.append("file", blob, "avatar.jpg");
            const res = await fetch("/api/user/avatar", { method: "POST", body: form });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "Could not save the photo.");
            forgetShared();
            await update(); // reloads the photo address into the session (header, side menu)
            setMessage({ text: "Profile photo updated.", type: "success" });
        } catch (err) {
            setMessage({ text: err instanceof Error ? err.message : "Could not save the photo.", type: "error" });
        } finally {
            setPhotoBusy(false);
            if (photoInput.current) photoInput.current.value = "";
        }
    };

    const removePhoto = async () => {
        if (!confirm("Remove your profile photo? Your initial will be shown instead.")) return;
        setMessage(null);
        setPhotoBusy(true);
        try {
            const res = await fetch("/api/user/avatar", { method: "DELETE" });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "Could not remove the photo.");
            forgetShared();
            await update();
            setMessage({ text: "Profile photo removed.", type: "success" });
        } catch (err) {
            setMessage({ text: err instanceof Error ? err.message : "Could not remove the photo.", type: "error" });
        } finally {
            setPhotoBusy(false);
        }
    };

    // Profile State
    const [nickname, setNickname] = useState("");
    const [gender, setGender] = useState("");
    const [country, setCountry] = useState("");
    const [language, setLanguage] = useState("en");

    // Password State
    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");

    // Nickname comes from the session; gender, country and language from the profile API (they are not kept in
    // the session, which every page receives).
    useEffect(() => {
        if (session?.user) setNickname(session.user.nickname || "");
    }, [session]);
    const signedIn = !!session?.user;
    useEffect(() => {
        if (!signedIn) return;
        let cancelled = false;
        fetch("/api/user/profile")
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
                if (cancelled || !data?.profile) return;
                setGender(data.profile.gender || "");
                setCountry(data.profile.country || "");
                setLanguage(data.profile.language || "en");
            })
            .catch(() => {});
        return () => { cancelled = true; };
    }, [signedIn]);

    if (!session) {
        return (
            <div className="flex justify-center items-center min-h-[50vh]">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-slate-900"></div>
            </div>
        );
    }

    const handleProfileUpdate = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);
        setMessage(null);

        try {
            const res = await fetch("/api/user/profile", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    nickname,
                    gender,
                    country,
                    language
                }),
            });

            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.message || "Failed to update profile");
            }

            forgetShared(); // pages kept the old profile for up to 30 seconds (src/lib/sharedFetch.ts)
            setMessage({ text: "Profile updated successfully!", type: "success" });

            // Ask the server to reload the session from the database so the header updates
            await update();

        } catch (error: unknown) {
            const err = error as Error;
            setMessage({ text: err.message, type: "error" });
        } finally {
            setIsLoading(false);
        }
    };

    const handlePasswordUpdate = async (e: React.FormEvent) => {
        e.preventDefault();

        if (newPassword !== confirmPassword) {
            setMessage({ text: "Passwords do not match.", type: "error" });
            return;
        }

        if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(newPassword)) {
            setMessage({ text: "Password must be at least 8 characters with uppercase, lowercase, and a number.", type: "error" });
            return;
        }

        setIsLoading(true);
        setMessage(null);

        try {
            const res = await fetch("/api/user/profile", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    currentPassword,
                    newPassword
                }),
            });

            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.message || "Failed to update password");
            }

            setMessage({ text: "Password updated successfully!", type: "success" });
            setCurrentPassword("");
            setNewPassword("");
            setConfirmPassword("");

        } catch (error: unknown) {
            const err = error as Error;
            setMessage({ text: err.message, type: "error" });
        } finally {
            setIsLoading(false);
        }
    };

    return (
        // Same frame as the other signed-in pages (Stats): header, left menu, footer in the content column
        <div className="flex min-h-screen w-full flex-col text-slate-900">
        <Header />
        <div className="flex flex-1">
        <SideNav active="settings" isAdmin={isAdminRole(session.user?.role)} />
        <div className="flex min-w-0 flex-1 flex-col">
        <main className="flex-1 p-4 pb-20 lg:p-6">
        <div className="mx-auto max-w-4xl">
            <h1 className="mb-6 text-xl font-semibold tracking-tight text-slate-900">Account settings</h1>

            {message && (
                <div className={`p-4 mb-6 rounded-md ${message.type === 'success' ? 'bg-green-50 text-green-800 border-green-200' : 'bg-red-50 text-red-800 border-red-200'} border`}>
                    {message.text}
                </div>
            )}

            <div className="grid md:grid-cols-3 gap-8">
                {/* Left Column: Profile Card */}
                <div className="md:col-span-1">
                    <div className="bg-white p-6 rounded-lg border border-slate-200 flex flex-col items-center text-center">
                        <div className="relative mb-3 h-32 w-32">
                            {session.user?.image ? (
                                // Google photo or our own (Supabase storage): a plain img, as in the side menu
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                    src={session.user.image}
                                    alt="Your profile photo"
                                    className="h-full w-full rounded-full border-4 border-slate-200 object-cover"
                                />
                            ) : (
                                <div className="w-full h-full rounded-full bg-slate-100 text-slate-700 flex items-center justify-center font-serif text-4xl font-semibold border border-slate-200">
                                    {session.user?.email?.[0].toUpperCase()}
                                </div>
                            )}
                            {photoBusy && (
                                <div className="absolute inset-0 flex items-center justify-center rounded-full bg-white/70 text-xs font-medium text-slate-600">
                                    Saving…
                                </div>
                            )}
                        </div>
                        <input
                            ref={photoInput}
                            id="set-photo"
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="sr-only"
                            onChange={(e) => changePhoto(e.target.files?.[0])}
                        />
                        <div className="mb-4 flex flex-wrap justify-center gap-2">
                            <button
                                type="button"
                                onClick={() => photoInput.current?.click()}
                                disabled={photoBusy}
                                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                            >
                                {session.user?.image ? "Change photo" : "Add photo"}
                            </button>
                            {session.user?.image && (
                                <button
                                    type="button"
                                    onClick={removePhoto}
                                    disabled={photoBusy}
                                    className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50"
                                >
                                    Remove
                                </button>
                            )}
                        </div>
                        <p className="-mt-2 mb-4 text-xs text-slate-500">JPG, PNG or WebP. Shown in the header and Community.</p>
                        <h2 className="text-xl font-semibold mb-1">{nickname || session.user?.name || "User"}</h2>

                        <div className="mt-6 w-full pt-6 border-t border-slate-100">
                            <div className="flex justify-between text-sm mb-2">
                                <span className="text-slate-500">Role</span>
                                <span className="font-medium text-slate-700 capitalize">{session.user?.role || 'User'}</span>
                            </div>
                            <div className="flex justify-between text-sm">
                                <span className="text-slate-500">Status</span>
                                <span className="font-medium text-green-600">Active</span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Right Column: Forms */}
                <div className="md:col-span-2 space-y-8">
                    {/* Profile Information Form */}
                    <div className="rounded-lg border border-slate-200 bg-white p-6">
                        <h3 className="mb-4 border-b border-slate-100 pb-2 text-base font-semibold text-slate-900">Profile Information</h3>
                        <form onSubmit={handleProfileUpdate} className="space-y-4">
                            <div>
                                <label htmlFor="set-email" className="block text-sm font-medium text-slate-700 mb-1">Email / ID</label>
                                <input
                                    id="set-email"
                                    type="email"
                                    value={session.user?.email || ""}
                                    disabled
                                    className="w-full px-3 py-2 border border-slate-300 rounded-md bg-slate-50 text-slate-500 cursor-not-allowed"
                                />
                                <p className="text-xs text-slate-500 mt-1">Email cannot be changed.</p>
                            </div>

                            <div>
                                <label htmlFor="set-nickname" className="block text-sm font-medium text-slate-700 mb-1">Nickname</label>
                                <input
                                    id="set-nickname"
                                    type="text"
                                    autoComplete="nickname"
                                    placeholder="Choose a nickname"
                                    value={nickname}
                                    onChange={(e) => setNickname(e.target.value)}
                                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-400"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label htmlFor="set-gender" className="block text-sm font-medium text-slate-700 mb-1">Gender (Optional)</label>
                                    <select
                                        id="set-gender"
                                        value={gender}
                                        onChange={(e) => setGender(e.target.value)}
                                        className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-400"
                                    >
                                        <option value="">Prefer not to say</option>
                                        <option value="male">Male</option>
                                        <option value="female">Female</option>
                                        <option value="other">Other</option>
                                    </select>
                                </div>
                                <div>
                                    <label htmlFor="set-language" className="block text-sm font-medium text-slate-700 mb-1">Language</label>
                                    <select
                                        id="set-language"
                                        value={language}
                                        onChange={(e) => setLanguage(e.target.value)}
                                        className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-400"
                                    >
                                        <option value="en">English</option>
                                        <option value="ko">Korean</option>
                                        <option value="ja">Japanese</option>
                                        <option value="zh">Chinese</option>
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label htmlFor="set-country" className="block text-sm font-medium text-slate-700 mb-1">Country / Region (Optional)</label>
                                <select
                                    id="set-country"
                                    value={country}
                                    onChange={(e) => setCountry(e.target.value)}
                                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-400"
                                >
                                    <option value="">Select a country...</option>
                                    <option value="US">United States</option>
                                    <option value="KR">South Korea</option>
                                    <option value="JP">Japan</option>
                                    <option value="GB">United Kingdom</option>
                                    <option value="CA">Canada</option>
                                    <option value="AU">Australia</option>
                                    <option value="Other">Other</option>
                                </select>
                            </div>

                            <div className="pt-4 flex justify-end">
                                <button
                                    type="submit"
                                    disabled={isLoading}
                                    className="px-4 py-2 bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-50 transition-colors"
                                >
                                    {isLoading ? 'Saving...' : 'Save profile'}
                                </button>
                            </div>
                        </form>
                    </div>

                    {/* Password Change Form */}
                    <div className="rounded-lg border border-slate-200 bg-white p-6">
                        <h3 className="mb-4 border-b border-slate-100 pb-2 text-base font-semibold text-slate-900">Change Password</h3>
                        <form onSubmit={handlePasswordUpdate} className="space-y-4">
                            <div>
                                <label htmlFor="set-current-password" className="block text-sm font-medium text-slate-700 mb-1">Current Password</label>
                                <input
                                    id="set-current-password"
                                    type="password"
                                    autoComplete="current-password"
                                    value={currentPassword}
                                    onChange={(e) => setCurrentPassword(e.target.value)}
                                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-400"
                                    placeholder="••••••••"
                                    required
                                />
                            </div>
                            <div>
                                <label htmlFor="set-new-password" className="block text-sm font-medium text-slate-700 mb-1">New Password</label>
                                <input
                                    id="set-new-password"
                                    type="password"
                                    autoComplete="new-password"
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-400"
                                    placeholder="minimum 6 characters"
                                    required
                                    minLength={6}
                                />
                            </div>
                            <div>
                                <label htmlFor="set-confirm-password" className="block text-sm font-medium text-slate-700 mb-1">Confirm New Password</label>
                                <input
                                    id="set-confirm-password"
                                    type="password"
                                    autoComplete="new-password"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-400"
                                    placeholder="minimum 6 characters"
                                    required
                                    minLength={6}
                                />
                            </div>
                            <div className="pt-4 flex justify-end">
                                <button
                                    type="submit"
                                    disabled={isLoading}
                                    className="px-4 py-2 border border-slate-300 text-slate-700 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors"
                                >
                                    {isLoading ? 'Updating...' : 'Update password'}
                                </button>
                            </div>
                        </form>
                    </div>


                </div>
            </div>
        </div>
        </main>
        <Footer compact />
        </div>
        </div>
        </div>
    );
}
