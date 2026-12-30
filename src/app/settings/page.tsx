"use client";

// Account settings (2026-12-30 layout): one column of cards.
// - Profile: photo with its two actions side by side, name and email next to it, then the profile fields.
// - Password: only for email/password accounts; Google accounts get a short note instead.
// Each card shows its own result next to its button, so a message is never off screen.
import { useState, useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { Camera } from "lucide-react";
import Header from "@/components/header";
import SideNav from "@/components/SideNav";
import Footer from "@/components/footer";
import { ROLE_LABELS, isAdminRole, isRole } from "@/lib/roles";
import { forgetShared } from "@/lib/sharedFetch";
import { squareAvatar } from "@/lib/imageUtils";

type Notice = { text: string; type: "success" | "error" } | null;

const PASSWORD_RULE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/; // same as src/lib/credentials.ts
const PASSWORD_HINT = "At least 8 characters, with an uppercase letter, a lowercase letter and a number.";

const input =
    "h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-200";
const label = "mb-1 block text-sm font-medium text-slate-700";
const card = "rounded-lg border border-slate-200 bg-white";

function NoticeLine({ notice }: { notice: Notice }) {
    if (!notice) return null;
    return (
        <p role="status" className={`text-sm ${notice.type === "success" ? "text-emerald-700" : "text-red-700"}`}>
            {notice.text}
        </p>
    );
}

export default function SettingsPage() {
    const { data: session, update } = useSession();

    // Profile fields; `saved` is what the database has, so Save is only offered after a change
    const [nickname, setNickname] = useState("");
    const [gender, setGender] = useState("");
    const [country, setCountry] = useState("");
    const [language, setLanguage] = useState("en");
    const [saved, setSaved] = useState({ nickname: "", gender: "", country: "", language: "en" });
    const [hasPassword, setHasPassword] = useState<boolean | null>(null);

    const [profileBusy, setProfileBusy] = useState(false);
    const [profileNotice, setProfileNotice] = useState<Notice>(null);
    const [photoBusy, setPhotoBusy] = useState(false);
    const [photoNotice, setPhotoNotice] = useState<Notice>(null);
    const photoInput = useRef<HTMLInputElement>(null);

    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [passwordBusy, setPasswordBusy] = useState(false);
    const [passwordNotice, setPasswordNotice] = useState<Notice>(null);

    // Nickname comes from the session; gender, country, language and "has a password" from the profile API
    // (they are not kept in the session, which every page receives).
    const sessionNickname = session?.user?.nickname || "";
    useEffect(() => {
        setNickname(sessionNickname);
        setSaved((s) => ({ ...s, nickname: sessionNickname }));
    }, [sessionNickname]);
    const signedIn = !!session?.user;
    useEffect(() => {
        if (!signedIn) return;
        let cancelled = false;
        fetch("/api/user/profile")
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
                if (cancelled || !data?.profile) return;
                const p = data.profile;
                setGender(p.gender || "");
                setCountry(p.country || "");
                setLanguage(p.language || "en");
                setSaved((s) => ({ ...s, gender: p.gender || "", country: p.country || "", language: p.language || "en" }));
                setHasPassword(p.has_password === true);
            })
            .catch(() => {});
        return () => { cancelled = true; };
    }, [signedIn]);

    if (!session) {
        return (
            <div className="flex min-h-[50vh] items-center justify-center">
                <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-slate-900"></div>
            </div>
        );
    }

    const user = session.user;
    const role = isRole(user?.role) ? user.role : "user";
    const displayName = nickname.trim() || saved.nickname || "No nickname yet";
    const profileChanged =
        nickname.trim() !== saved.nickname || gender !== saved.gender || country !== saved.country || language !== saved.language;

    // Profile photo (src/app/api/user/avatar): the browser crops it to a 512 x 512 square first
    const changePhoto = async (file: File | undefined) => {
        if (!file) return;
        setPhotoNotice(null);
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
            setPhotoNotice({ text: "Photo updated.", type: "success" });
        } catch (err) {
            setPhotoNotice({ text: err instanceof Error ? err.message : "Could not save the photo.", type: "error" });
        } finally {
            setPhotoBusy(false);
            if (photoInput.current) photoInput.current.value = "";
        }
    };

    const removePhoto = async () => {
        if (!confirm("Remove your profile photo? Your initial will be shown instead.")) return;
        setPhotoNotice(null);
        setPhotoBusy(true);
        try {
            const res = await fetch("/api/user/avatar", { method: "DELETE" });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "Could not remove the photo.");
            forgetShared();
            await update();
            setPhotoNotice({ text: "Photo removed.", type: "success" });
        } catch (err) {
            setPhotoNotice({ text: err instanceof Error ? err.message : "Could not remove the photo.", type: "error" });
        } finally {
            setPhotoBusy(false);
        }
    };

    const handleProfileUpdate = async (e: React.FormEvent) => {
        e.preventDefault();
        setProfileBusy(true);
        setProfileNotice(null);
        try {
            const res = await fetch("/api/user/profile", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ nickname: nickname.trim(), gender, country, language }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.message || "Could not save your profile.");
            forgetShared(); // pages kept the old profile for up to 30 seconds (src/lib/sharedFetch.ts)
            setSaved({ nickname: nickname.trim(), gender, country, language });
            setProfileNotice({ text: "Profile saved.", type: "success" });
            await update(); // the header and Community show the new nickname
        } catch (err) {
            setProfileNotice({ text: err instanceof Error ? err.message : "Could not save your profile.", type: "error" });
        } finally {
            setProfileBusy(false);
        }
    };

    const handlePasswordUpdate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (newPassword !== confirmPassword) {
            setPasswordNotice({ text: "The new passwords do not match.", type: "error" });
            return;
        }
        if (!PASSWORD_RULE.test(newPassword)) {
            setPasswordNotice({ text: PASSWORD_HINT, type: "error" });
            return;
        }
        setPasswordBusy(true);
        setPasswordNotice(null);
        try {
            const res = await fetch("/api/user/profile", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ currentPassword, newPassword }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.message || "Could not change your password.");
            setPasswordNotice({ text: "Password changed.", type: "success" });
            setCurrentPassword("");
            setNewPassword("");
            setConfirmPassword("");
        } catch (err) {
            setPasswordNotice({ text: err instanceof Error ? err.message : "Could not change your password.", type: "error" });
        } finally {
            setPasswordBusy(false);
        }
    };

    return (
        // Same frame as the other signed-in pages (Stats): header, left menu, footer in the content column
        <div className="flex min-h-screen w-full flex-col text-slate-900">
        <Header />
        <div className="flex flex-1">
        <SideNav active="settings" isAdmin={isAdminRole(user?.role)} />
        <div className="flex min-w-0 flex-1 flex-col">
        <main className="flex-1 p-4 pb-20 lg:p-6">
        <div className="mx-auto max-w-3xl space-y-6">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">Account settings</h1>

            {/* Profile */}
            <section aria-labelledby="profile-title" className={card}>
                <div className="border-b border-slate-100 px-6 py-4">
                    <h2 id="profile-title" className="text-base font-semibold text-slate-900">Profile</h2>
                    <p className="mt-0.5 text-sm text-slate-500">Your nickname and photo are what other people see on the leaderboard and in Community.</p>
                </div>

                {/* Photo, name and email */}
                <div className="flex flex-col gap-5 px-6 py-5 sm:flex-row sm:items-center">
                    <button
                        type="button"
                        onClick={() => photoInput.current?.click()}
                        disabled={photoBusy}
                        className="group relative h-20 w-20 shrink-0 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-offset-2"
                        aria-label={user?.image ? "Change photo" : "Add photo"}
                    >
                        {user?.image ? (
                            // Google photo or our own (Supabase storage): a plain img, as in the side menu
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={user.image} alt="" className="h-full w-full rounded-full border border-slate-200 object-cover" />
                        ) : (
                            <span className="flex h-full w-full items-center justify-center rounded-full border border-slate-200 bg-slate-100 font-serif text-3xl font-semibold text-slate-700">
                                {(displayName !== "No nickname yet" ? displayName : user?.email || "?")[0]?.toUpperCase()}
                            </span>
                        )}
                        <span className="absolute -bottom-0.5 -right-0.5 flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm transition-colors group-hover:text-slate-900">
                            <Camera className="h-3.5 w-3.5" aria-hidden />
                        </span>
                        {photoBusy && (
                            <span className="absolute inset-0 flex items-center justify-center rounded-full bg-white/75 text-[11px] font-medium text-slate-600">
                                Saving…
                            </span>
                        )}
                    </button>
                    <input
                        ref={photoInput}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        tabIndex={-1}
                        aria-hidden
                        onChange={(e) => changePhoto(e.target.files?.[0])}
                    />

                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className={`truncate text-lg font-semibold ${nickname.trim() || saved.nickname ? "text-slate-900" : "text-slate-400"}`}>
                                {displayName}
                            </span>
                            {role !== "user" && (
                                <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                                    {ROLE_LABELS[role]}
                                </span>
                            )}
                        </div>
                        <div className="truncate text-sm text-slate-500">{user?.email}</div>
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => photoInput.current?.click()}
                                disabled={photoBusy}
                                className="h-8 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                            >
                                {user?.image ? "Change photo" : "Add photo"}
                            </button>
                            {user?.image && (
                                <button
                                    type="button"
                                    onClick={removePhoto}
                                    disabled={photoBusy}
                                    className="h-8 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                                >
                                    Remove
                                </button>
                            )}
                            <span className="text-xs text-slate-500">JPG, PNG or WebP, cropped to a square.</span>
                        </div>
                        {photoNotice && <div className="mt-2"><NoticeLine notice={photoNotice} /></div>}
                    </div>
                </div>

                {/* Fields */}
                <form onSubmit={handleProfileUpdate} className="border-t border-slate-100">
                    <div className="grid gap-4 px-6 py-5 sm:grid-cols-3">
                        <div className="sm:col-span-3">
                            <label htmlFor="set-nickname" className={label}>Nickname</label>
                            <input
                                id="set-nickname"
                                type="text"
                                autoComplete="nickname"
                                placeholder="Choose a nickname"
                                maxLength={30}
                                value={nickname}
                                onChange={(e) => setNickname(e.target.value)}
                                className={input}
                            />
                            <p className="mt-1 text-xs text-slate-500">Up to 30 characters. Without one you appear as &ldquo;Member&rdquo; in Community.</p>
                        </div>
                        <div>
                            <label htmlFor="set-country" className={label}>Country / region <span className="font-normal text-slate-400">(optional)</span></label>
                            <select id="set-country" value={country} onChange={(e) => setCountry(e.target.value)} className={input}>
                                <option value="">Not set</option>
                                <option value="US">United States</option>
                                <option value="KR">South Korea</option>
                                <option value="JP">Japan</option>
                                <option value="GB">United Kingdom</option>
                                <option value="CA">Canada</option>
                                <option value="AU">Australia</option>
                                <option value="Other">Other</option>
                            </select>
                        </div>
                        <div>
                            <label htmlFor="set-gender" className={label}>Gender <span className="font-normal text-slate-400">(optional)</span></label>
                            <select id="set-gender" value={gender} onChange={(e) => setGender(e.target.value)} className={input}>
                                <option value="">Prefer not to say</option>
                                <option value="male">Male</option>
                                <option value="female">Female</option>
                                <option value="other">Other</option>
                            </select>
                        </div>
                        <div>
                            <label htmlFor="set-language" className={label}>Language</label>
                            <select id="set-language" value={language} onChange={(e) => setLanguage(e.target.value)} className={input}>
                                <option value="en">English</option>
                                <option value="ko">Korean</option>
                                <option value="ja">Japanese</option>
                                <option value="zh">Chinese</option>
                            </select>
                        </div>
                    </div>
                    <div className="flex items-center justify-end gap-4 border-t border-slate-100 bg-slate-50/60 px-6 py-3">
                        <NoticeLine notice={profileNotice} />
                        <button
                            type="submit"
                            disabled={profileBusy || !profileChanged}
                            className="h-9 rounded-md bg-slate-900 px-4 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            {profileBusy ? "Saving…" : "Save profile"}
                        </button>
                    </div>
                </form>
            </section>

            {/* Password: email/password accounts only */}
            <section aria-labelledby="password-title" className={card}>
                <div className="border-b border-slate-100 px-6 py-4">
                    <h2 id="password-title" className="text-base font-semibold text-slate-900">Password</h2>
                    <p className="mt-0.5 text-sm text-slate-500">
                        {hasPassword === false
                            ? "You sign in with Google, so there is no Math Quest password to change."
                            : PASSWORD_HINT}
                    </p>
                </div>
                {hasPassword === true && (
                    <form onSubmit={handlePasswordUpdate}>
                        <div className="grid gap-4 px-6 py-5 sm:grid-cols-2">
                            <div className="sm:col-span-2 sm:max-w-[calc(50%-0.5rem)]">
                                <label htmlFor="set-current-password" className={label}>Current password</label>
                                <input
                                    id="set-current-password"
                                    type="password"
                                    autoComplete="current-password"
                                    value={currentPassword}
                                    onChange={(e) => setCurrentPassword(e.target.value)}
                                    className={input}
                                    required
                                />
                            </div>
                            <div>
                                <label htmlFor="set-new-password" className={label}>New password</label>
                                <input
                                    id="set-new-password"
                                    type="password"
                                    autoComplete="new-password"
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                    className={input}
                                    required
                                    minLength={8}
                                />
                            </div>
                            <div>
                                <label htmlFor="set-confirm-password" className={label}>Confirm new password</label>
                                <input
                                    id="set-confirm-password"
                                    type="password"
                                    autoComplete="new-password"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    className={input}
                                    required
                                    minLength={8}
                                />
                            </div>
                        </div>
                        <div className="flex items-center justify-end gap-4 border-t border-slate-100 bg-slate-50/60 px-6 py-3">
                            <NoticeLine notice={passwordNotice} />
                            <button
                                type="submit"
                                disabled={passwordBusy || !currentPassword || !newPassword || !confirmPassword}
                                className="h-9 rounded-md border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                {passwordBusy ? "Changing…" : "Change password"}
                            </button>
                        </div>
                    </form>
                )}
            </section>
        </div>
        </main>
        <Footer compact />
        </div>
        </div>
        </div>
    );
}
