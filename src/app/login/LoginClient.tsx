"use client";

import React, { useState, useEffect, useRef, Suspense } from "react";
import { signIn, useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Loader2, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { safeNext } from "@/lib/safeNext";

import Turnstile from "react-turnstile";

/** The part of a Turnstile widget the login form uses (the library's own types are hidden by src/types/react-turnstile.d.ts) */
type TurnstileBox = { execute: () => void; reset: () => void };
import { isValidPassword, PASSWORD_POLICY_MESSAGE } from "@/lib/credentials";
import { KEEP_SIGNED_IN_COOKIE } from "@/lib/sessionPolicy";
import { FACEBOOK_LOGIN } from "@/lib/signInMethods";
import type { LoginSample } from "@/lib/loginSample";
import AgeFields, { EMPTY_AGE_FIELDS, ageFieldsComplete, birthDateOf, type AgeFieldsValue } from "@/components/AgeFields";
import { checkAge, hasAgeBlock, MIN_AGE } from "@/lib/ageGate";

/** Tells the server about "Keep me signed in" for the sign-in that starts now (read once in the jwt() callback). */
function rememberKeepChoice(keep: boolean) {
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${KEEP_SIGNED_IN_COOKIE}=${keep ? "1" : "0"}; Path=/; Max-Age=600; SameSite=Lax${secure}`;
}

function LoginContent({ sample }: { sample: LoginSample }) {
    const searchParams = useSearchParams();
    const router = useRouter();
    const modeParam = searchParams.get("mode");
    // Where to go afterwards, e.g. a problem opened from a public ladder page (src/lib/safeNext.ts)
    const nextParam = searchParams.get("next");
    const afterLogin = safeNext(nextParam) ?? "/dashboard";

    const [isLoading, setIsLoading] = useState<"google" | "facebook" | "credentials" | false>(false);
    const [isRegistering, setIsRegistering] = useState(modeParam === "signup");
    const [registrationSuccess, setRegistrationSuccess] = useState(false);
    const [errorMsg, setErrorMsg] = useState("");
    // Off on a shared computer: the session then ends after 12 hours (src/lib/sessionPolicy.ts)
    const [keepSignedIn, setKeepSignedIn] = useState(true);

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    // Turnstile runs only when an email form is sent (2026-12-31): every token it gives is then checked by the
    // server (src/lib/turnstile.ts). Google sign-in does not use it; Google has its own bot checks.
    const turnstileBox = useRef<TurnstileBox | null>(null);
    const tokenWait = useRef<{ resolve: (token: string) => void; reject: (e: Error) => void } | null>(null);
    const turnstileUsed = useRef(false);
    // Sign-up only: date of birth and country for the minimum age (src/lib/ageGate.ts)
    const [ageFields, setAgeFields] = useState<AgeFieldsValue>(EMPTY_AGE_FIELDS);
    const [ageBlocked, setAgeBlocked] = useState(false);

    const { status } = useSession();

    useEffect(() => {
        if (status === "authenticated") {
            router.push(afterLogin);
        }
    }, [status, router, afterLogin]);

    // A too-young answer in the last day blocks sign-up on this browser (cookie set by the server)
    useEffect(() => {
        setAgeBlocked(hasAgeBlock(document.cookie));
    }, []);

    useEffect(() => {
        if (modeParam === "signup") {
            setIsRegistering(true);
        } else {
            setIsRegistering(false);
        }
    }, [modeParam]);

    const handleTabChange = (mode: "signin" | "signup") => {
        setIsRegistering(mode === "signup");
        setRegistrationSuccess(false);
        setErrorMsg("");
        // Optional: Update URL to reflect state without hard reload
        const sp = new URLSearchParams();
        if (mode === "signup") sp.set("mode", "signup");
        if (safeNext(nextParam)) sp.set("next", nextParam!);
        router.replace(sp.size ? `/login?${sp}` : "/login", { scroll: false });
    };

    const handleOAuthLogin = async (provider: "google" | "facebook") => {
        try {
            setErrorMsg("");
            setIsLoading(provider);
            rememberKeepChoice(keepSignedIn);
            await signIn(provider, { callbackUrl: afterLogin });
        } catch (error) {
            console.error(`${provider} Login failed:`, error);
            setIsLoading(false);
        }
    };

    /** Runs the Turnstile check now and waits for its one-time token (a token is single use, so a new one each time) */
    const getTurnstileToken = () =>
        new Promise<string>((resolve, reject) => {
            const box = turnstileBox.current;
            if (!box) {
                reject(new Error("The security check is still loading. Please try again in a moment."));
                return;
            }
            tokenWait.current = { resolve, reject };
            if (turnstileUsed.current) box.reset();
            turnstileUsed.current = true;
            box.execute();
            setTimeout(() => {
                if (tokenWait.current?.reject === reject) {
                    tokenWait.current = null;
                    reject(new Error("The security check took too long. Please try again."));
                }
            }, 60_000);
        });

    const handleCredentialsSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg("");

        if (!email || !password) {
            setErrorMsg("Please enter both email and password.");
            return;
        }

        if (isRegistering && !isValidPassword(password)) {
            setErrorMsg(`${PASSWORD_POLICY_MESSAGE}.`);
            return;
        }

        if (isRegistering) {
            if (!ageFieldsComplete(ageFields)) {
                setErrorMsg("Please enter your date of birth and where you live.");
                return;
            }
            const age = checkAge(birthDateOf(ageFields), ageFields.country);
            if (!age.ok && age.reason === "invalid") {
                setErrorMsg(age.message);
                return;
            }
            // Too young: the server answers, deletes nothing (nothing was stored) and sets the one-day block
        }

        try {
            setIsLoading("credentials");
            const turnstileToken = await getTurnstileToken();

            if (isRegistering) {
                // Register flow
                const res = await fetch("/api/auth/register", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ email, password, turnstileToken, birthDate: birthDateOf(ageFields), country: ageFields.country }),
                });

                if (!res.ok) {
                    const data = await res.json();
                    if (data.underAge) {
                        setAgeBlocked(true);
                        setIsLoading(false);
                        return;
                    }
                    throw new Error(data.message || "Registration failed");
                }

                // Show Welcome Message instead of instant sign in
                setRegistrationSuccess(true);
                setIsLoading(false);
                return;
            }

            // Normal Sign In flow
            rememberKeepChoice(keepSignedIn);
            const result = await signIn("credentials", {
                redirect: false,
                email,
                password,
                turnstileToken,
            });

            if (result?.error) {
                setErrorMsg(result.error);
                setIsLoading(false);
            } else {
                // Success, route to dashboard (or the page that sent them here) manually
                router.push(afterLogin);
                router.refresh();
            }
        } catch (error: unknown) {
            const err = error as Error;
            setErrorMsg(err.message || "An unexpected error occurred.");
            setIsLoading(false);
        }
    };

    const input =
        "block h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-200";

    // If registration just succeeded, show the welcome screen
    if (registrationSuccess) {
        return (
            <AuthFrame sample={sample}>
                <div className="flex h-10 w-10 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                </div>
                <h1 className="mt-6 text-2xl font-semibold tracking-tight text-slate-900">Your account is ready</h1>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    Sign in with your email and password to start your first ladder.
                </p>
                <Button onClick={() => handleTabChange("signin")} className="mt-8 h-10 w-full">
                    Sign in
                </Button>
            </AuthFrame>
        )
    }

    // Too young to sign up (src/lib/ageGate.ts): no form, no hint of the cut-off
    if (isRegistering && ageBlocked) {
        return (
            <AuthFrame sample={sample}>
                <h1 className="text-2xl font-semibold tracking-tight text-slate-900">We can&apos;t create an account for you</h1>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    Sorry, you need to be at least {MIN_AGE} years old (14 in South Korea) to create a Math Quest account.
                    You can still browse the public ladders.
                </p>
                <Link href="/ladders" className="mt-8 inline-flex h-10 w-full items-center justify-center rounded-md bg-slate-900 text-sm font-medium text-white hover:bg-slate-800">
                    Browse ladders
                </Link>
            </AuthFrame>
        );
    }

    return (
        <AuthFrame sample={sample}>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                {isRegistering ? "Create your account" : "Sign in to Math Quest"}
            </h1>
            <p className="mt-2 text-sm text-slate-600">
                {isRegistering ? "Already have an account? " : "New to Math Quest? "}
                <button
                    type="button"
                    onClick={() => handleTabChange(isRegistering ? "signin" : "signup")}
                    className="font-medium text-slate-900 underline underline-offset-4 hover:text-slate-700"
                >
                    {isRegistering ? "Sign in" : "Create an account"}
                </button>
            </p>

            {!isRegistering && (
                <label className="mt-6 flex items-start gap-2.5 text-sm text-slate-700">
                    <input
                        type="checkbox"
                        checked={keepSignedIn}
                        onChange={(e) => setKeepSignedIn(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-slate-900"
                    />
                    <span>
                        Keep me signed in
                        <span className="block text-xs text-slate-500">Uncheck on a shared computer: you will be signed out after 12 hours.</span>
                    </span>
                </label>
            )}

            <div className={isRegistering ? "mt-8 grid gap-2.5" : "mt-4 grid gap-2.5"}>
                <Button
                    onClick={() => handleOAuthLogin("google")}
                    disabled={isLoading !== false}
                    type="button"
                    variant="outline"
                    className="h-10 w-full gap-3 text-slate-800"
                >
                    {isLoading === "google" ? <Loader2 className="h-4 w-4 animate-spin" /> : (
                        <svg className="h-4 w-4" aria-hidden="true" viewBox="0 0 24 24">
                                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                                </svg>
                    )}
                    Continue with Google
                </Button>
                {/* Off until the Facebook app is active again (src/lib/signInMethods.ts) */}
                {FACEBOOK_LOGIN && (
                <Button
                    onClick={() => handleOAuthLogin("facebook")}
                    disabled={isLoading !== false}
                    type="button"
                    variant="outline"
                    className="h-10 w-full gap-3 text-slate-800"
                >
                    {isLoading === "facebook" ? <Loader2 className="h-4 w-4 animate-spin" /> : (
                        <svg className="h-4 w-4 fill-[#1877F2]" viewBox="0 0 24 24">
                                    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.469h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.469h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                                </svg>
                    )}
                    Continue with Facebook
                </Button>
                )}
            </div>

            <div className="my-6 flex items-center gap-3 text-xs text-slate-400">
                <span className="h-px flex-1 bg-slate-200" />
                or with email
                <span className="h-px flex-1 bg-slate-200" />
            </div>

            {errorMsg && (
                <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
                    {errorMsg}
                </div>
            )}

            <form onSubmit={handleCredentialsSubmit} className="space-y-4">
                <div>
                    <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-slate-700">Email</label>
                    <input
                        id="email"
                        type="email"
                        autoComplete="email"
                        placeholder="you@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className={input}
                        required
                    />
                </div>
                <div>
                    <div className="mb-1.5 flex items-center justify-between">
                        <label htmlFor="password" className="block text-sm font-medium text-slate-700">Password</label>
                        {/* "Forgot password?" is hidden until password reset by email exists (security item D1). */}
                    </div>
                    <input
                        id="password"
                        type="password"
                        autoComplete={isRegistering ? "new-password" : "current-password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className={input}
                        required
                        minLength={isRegistering ? 6 : undefined}
                    />
                    {isRegistering && (
                        <p className="mt-1.5 text-xs text-slate-500">At least 8 characters, with an uppercase letter, a lowercase letter and a number.</p>
                    )}
                </div>

                {isRegistering && <AgeFields value={ageFields} onChange={setAgeFields} idPrefix="signup" selectClassName={input} />}

                {/* Bot protection (2026-12-31): runs when the email form is sent (getTurnstileToken), not on page load,
                    so every token is checked by the server. Hidden unless Cloudflare needs the visitor to click. */}
                <Turnstile
                    sitekey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "1x00000000000000000000AA"} // Dummy testing key
                    execution="execute"
                    appearance="interaction-only"
                    theme="light"
                    size="flexible"
                    className="w-full"
                    onLoad={(_widgetId: string, bound: TurnstileBox) => { turnstileBox.current = bound; }}
                    onVerify={(token: string) => { tokenWait.current?.resolve(token); tokenWait.current = null; }}
                    onError={() => { tokenWait.current?.reject(new Error("The security check failed. Please try again.")); tokenWait.current = null; }}
                    onTimeout={() => { tokenWait.current?.reject(new Error("The security check took too long. Please try again.")); tokenWait.current = null; }}
                />

                <Button type="submit" disabled={isLoading !== false} className="h-10 w-full">
                    {isLoading === "credentials" ? <Loader2 className="h-4 w-4 animate-spin" /> : (isRegistering ? "Create account" : "Sign in")}
                </Button>
            </form>

            <p className="mt-8 text-xs leading-relaxed text-slate-500">
                By continuing, you agree to our <Link href="/terms" className="underline hover:text-slate-900">Terms of Service</Link> and{" "}
                <Link href="/privacy" className="underline hover:text-slate-900">Privacy Policy</Link>.
            </p>
            <Link href="/top-secret" className="mt-3 inline-block text-xs text-slate-400 hover:text-slate-600">
                Staff sign-in
            </Link>
        </AuthFrame>
    );
}

/** Two-panel frame: brand panel with a sample problem on the left (large screens), form on the right. */
function AuthFrame({ children, sample }: { children: React.ReactNode; sample: LoginSample }) {
    return (
        <div className="grid min-h-screen bg-white lg:grid-cols-[1fr_1.1fr]">
            <aside className="relative hidden flex-col justify-between overflow-hidden bg-slate-900 p-12 text-white lg:flex">
                <div
                    className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(to_right,white_1px,transparent_1px),linear-gradient(to_bottom,white_1px,transparent_1px)] [background-size:32px_32px]"
                    aria-hidden
                />
                <Link href="/" className="relative flex items-center gap-2.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/noilab_logo.png" alt="" className="h-7 w-7 rounded bg-white object-contain p-0.5" />
                    <span className="text-[15px] font-semibold tracking-tight">Math Quest</span>
                </Link>
                <figure className="relative max-w-md">
                    {/* Chosen on the server for each visit (src/lib/loginSample.ts) */}
                    <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-slate-400">
                        {[sample.name, sample.part].filter(Boolean).join(" · ")}
                    </div>
                    <blockquote className={`mt-4 font-serif leading-snug text-white ${sample.text.length > 220 ? "text-xl" : "text-2xl"}`}>
                        {sample.text}
                    </blockquote>
                    {sample.stepsBefore > 0 && (
                        <figcaption className="mt-6 text-sm text-slate-400">
                            {sample.stepsBefore === 1 ? "One short step leads up to it." : `${sample.stepsBefore} short steps lead up to it.`}
                        </figcaption>
                    )}
                </figure>
                <div className="relative text-xs text-slate-500">© {new Date().getFullYear()} M&amp;B Math LLC</div>
            </aside>

            <main className="flex flex-col px-6 py-8 sm:px-12">
                <Link href="/" className="flex items-center gap-2 text-sm text-slate-500 hover:text-slate-900">
                    <span aria-hidden="true">&larr;</span> Back to home
                </Link>
                <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</div>
            </main>
        </div>
    );
}

export default function LoginClient({ sample }: { sample: LoginSample }) {
    return (
        <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-white"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>}>
            <LoginContent sample={sample} />
        </Suspense>
    );
}
