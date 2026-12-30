import { NextAuthOptions, getServerSession } from "next-auth";
import type { JWT } from "next-auth/jwt";
import GoogleProvider from "next-auth/providers/google";
import FacebookProvider from "next-auth/providers/facebook";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { SupabaseAdapter } from "@auth/supabase-adapter";
import { supabaseAdmin } from "./supabase-admin";
import { verifyTurnstileToken } from "./turnstile";
import { loginEmailRateLimiter, loginIpRateLimiter } from "./rate-limit";
import { escapeLike, getClientIp, normalizeEmail } from "./credentials";
import { canReview, isAdminRole } from "./roles";
import { FACEBOOK_LOGIN } from "./signInMethods";
import { KEEP_SIGNED_IN_COOKIE, SESSION_LIMITS, sessionExpired } from "./sessionPolicy";

// One message for every failed sign-in, so the form does not reveal which emails have accounts.
const INVALID_LOGIN = "Invalid email or password";

// Compared against when the email has no password, so a failed login takes about as long either way.
// Hash (cost 12) of a random value that was thrown away; no password matches it.
const DUMMY_HASH = "$2b$12$hYMz4QzHfZFk8o2TdvVB7OylgjluCvphE76wDDcLi29OTTkDfm4Um";

// How often the role and profile in the session token are reloaded from the database.
const CLAIMS_REFRESH_MS = 5 * 60 * 1000;

/**
 * Role and profile fields kept in the session token. Always read from the database with the service key,
 * never taken from the browser: `useSession().update(data)` sends `data` from the client.
 */
async function loadUserClaims(userId: string) {
    const [{ data: profile, error: profileError }, { data: roleRow, error: roleError }] = await Promise.all([
        supabaseAdmin
            .schema("next_auth")
            .from("users")
            .select("nickname, is_onboarded, image")
            .eq("id", userId)
            .maybeSingle(),
        supabaseAdmin.from("user_roles").select("role").eq("user_id", userId).maybeSingle(),
    ]);
    if (profileError) console.error("Error fetching user profile:", profileError.message);
    if (roleError) console.error("Error fetching user role:", roleError.message);

    return {
        // False only when the lookup worked and found no row: the account was deleted (e.g. the sign-up age check)
        exists: profileError ? true : !!profile,
        role: (roleRow as { role?: string } | null)?.role || "user",
        nickname: profile?.nickname ?? undefined,
        is_onboarded: profile?.is_onboarded === true,
        // null = no photo (removed in Settings); undefined = the lookup failed, keep the token's value
        image: profile ? ((profile.image as string | null) ?? null) : undefined,
    };
}

async function refreshClaims(token: JWT): Promise<JWT> {
    if (!token.sub) return token;
    let claims: Awaited<ReturnType<typeof loadUserClaims>>;
    try {
        claims = await loadUserClaims(token.sub);
    } catch (err) {
        console.error("Error refreshing session claims:", err);
        // Keep the old values, but never let a failed lookup keep an admin role.
        token.role = "user";
        return token;
    }
    // The account is gone (deleted by the sign-up age check, or by an admin): end the session. Throwing makes
    // NextAuth delete the session cookie, as for an expired session (2026-12-30).
    if (!claims.exists) throw new Error("Account no longer exists");
    token.role = claims.role;
    token.nickname = claims.nickname;
    // Gender, country and language are no longer kept in the session (security item C4): every page receives the
    // session, and only the settings page needs them (it reads /api/user/profile). Remove them from older tokens.
    delete token.gender;
    delete token.country;
    delete token.language;
    token.is_onboarded = claims.is_onboarded;
    if (claims.image !== undefined) token.picture = claims.image;
    token.claimsCheckedAt = Date.now();
    return token;
}

export const authOptions: NextAuthOptions = {
    adapter: SupabaseAdapter({
        url: process.env.NEXT_PUBLIC_SUPABASE_URL as string,
        // Service key only. The adapter writes to next_auth.*, which the public anon key must never reach.
        secret: process.env.SUPABASE_SERVICE_ROLE_KEY as string,
    }),
    providers: [
        GoogleProvider({
            clientId: process.env.GOOGLE_CLIENT_ID as string,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
            authorization: {
                params: {
                    prompt: "select_account"
                }
            }
        }),
        // Off until the Facebook app is active again (src/lib/signInMethods.ts)
        ...(FACEBOOK_LOGIN
            ? [FacebookProvider({
                clientId: process.env.FACEBOOK_CLIENT_ID as string,
                clientSecret: process.env.FACEBOOK_CLIENT_SECRET as string,
            })]
            : []),
        CredentialsProvider({
            name: "Credentials",
            credentials: {
                email: { label: "Email", type: "email", placeholder: "test@example.com" },
                password: { label: "Password", type: "password" },
                turnstileToken: { label: "Turnstile Token", type: "text" }
            },
            async authorize(credentials, req) {
                const email = normalizeEmail(credentials?.email);
                const password = credentials?.password;
                if (!email || typeof password !== "string" || !password) {
                    throw new Error(INVALID_LOGIN);
                }

                // Rate limiting: 15 minutes, 30 tries per IP and 10 tries per email.
                const ip = getClientIp(req?.headers);
                const byIp = loginIpRateLimiter.check(ip);
                const byEmail = loginEmailRateLimiter.check(email);
                if (!byIp.success || !byEmail.success) {
                    throw new Error("Too many login attempts. Please try again later.");
                }

                // 0. Verify Turnstile Token
                const isVerified = await verifyTurnstileToken(credentials?.turnstileToken || "");
                if (!isVerified) {
                    throw new Error("Security verification failed. Please try again.");
                }

                // 1. Fetch user by email from next_auth.users (case-insensitive exact match)
                const { data: userRaw, error } = await supabaseAdmin
                    .schema("next_auth")
                    .from("users")
                    .select("id, name, email, image, password_hash")
                    .ilike("email", escapeLike(email))
                    .maybeSingle();

                if (error) {
                    console.error("Login lookup failed:", error.message);
                }

                const user = userRaw as { id: string, name?: string, email?: string, image?: string, password_hash?: string } | null;

                // 2. Validate password. Unknown emails and social-only accounts get the same answer as a wrong
                // password, after a comparison of the same cost.
                const isPasswordValid = await bcrypt.compare(password, user?.password_hash || DUMMY_HASH);

                if (!user?.password_hash || !isPasswordValid) {
                    throw new Error(INVALID_LOGIN);
                }

                // Any object returned will be saved in `user` property of the JWT
                return {
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    image: user.image,
                };
            }
        }),
    ],
    session: {
        strategy: "jwt",
        // 7 days without a visit. The overall limits (30 days, 12 hours, staff 24 hours / 1 hour idle) are in
        // src/lib/sessionPolicy.ts and checked in jwt() below.
        maxAge: SESSION_LIMITS.idleSeconds,
    },
    pages: {
        signIn: "/login",
    },
    debug: process.env.NODE_ENV === "development",
    callbacks: {
        async session({ session, token }) {
            if (session?.user && token) {
                session.user.id = token.sub as string;
                session.user.role = (token.role as string) || 'user';
                session.user.nickname = token.nickname as string;
                session.user.is_onboarded = token.is_onboarded as boolean;
            }
            return session;
        },
        async jwt({ token, user, trigger }) {
            const now = Date.now();
            if (user) {
                token.sub = user.id;
                token.authTime = now;
                token.lastSeen = now;
                token.keep = await keepSignedInChoice();
                return refreshClaims(token);
            }

            // The overall limit and the admin/reviewer inactivity limit (src/lib/sessionPolicy.ts). Throwing here makes
            // NextAuth delete the session cookie, so the browser is signed out and getServerSession() returns null.
            if (sessionExpired(token, now)) throw new Error("Session expired");
            // Sessions from before 2026-12-24 start their overall clock now
            if (typeof token.authTime !== "number") token.authTime = now;
            token.lastSeen = now;

            // `update()` from the browser only asks for a refresh: the values it sends are ignored and
            // everything is read again from the database. The same happens every few minutes, so a removed
            // admin role or a changed profile reaches the token without signing out.
            // Accounts still in onboarding are read every time: the sign-up age check may have just deleted one.
            const checkedAt = typeof token.claimsCheckedAt === "number" ? token.claimsCheckedAt : 0;
            if (trigger === "update" || token.is_onboarded !== true || Date.now() - checkedAt > CLAIMS_REFRESH_MS) {
                return refreshClaims(token);
            }
            return token;
        },
    },
};

/**
 * "Keep me signed in" from the login page (a short-lived cookie set just before signing in, so it also works for
 * Google and Facebook). Missing or unreadable → keep (the default on the page).
 */
async function keepSignedInChoice(): Promise<boolean> {
    try {
        const { cookies } = await import("next/headers");
        return (await cookies()).get(KEEP_SIGNED_IN_COOKIE)?.value !== "0";
    } catch {
        return true;
    }
}

/** The current role of a user, read from `user_roles` in the database, or null when the check failed. */
async function roleInDatabase(userId: string): Promise<string | null> {
    const { data, error } = await supabaseAdmin
        .from("user_roles")
        .select("role")
        .eq("user_id", userId)
        .maybeSingle();

    if (error) {
        console.error("Role check failed:", error.message);
        return null;
    }
    return (data as { role?: string } | null)?.role || "user";
}

/** The signed-in user's session and current role, read from `user_roles` in the database (not from the token). */
async function sessionWithRole() {
    const session = await getServerSession(authOptions);
    const userId = session?.user?.id;
    if (!userId) return null;

    const role = await roleInDatabase(userId);
    return role === null ? null : { session, userId, role };
}

/**
 * For admin-only READS (2026-12-20, speed): runs `read` while the database role check runs, so the page waits for
 * one round trip to the database instead of two (the site's server is far from the database).
 * - The read starts only when the session token already says admin, so other people cause no database work.
 * - The database role still decides: when it is not admin, the result is thrown away and null comes back.
 * Returns { data } or null (not an admin). Errors from `read` are thrown after the role check passed.
 * Do not use it for writes: a write must not start before the role is confirmed (use requireAdmin).
 */
export async function adminRead<T>(read: () => Promise<T>): Promise<{ data: T } | null> {
    const session = await getServerSession(authOptions);
    const userId = session?.user?.id;
    if (!userId || !isAdminRole(session?.user?.role)) return null;

    const [role, result] = await Promise.all([
        roleInDatabase(userId),
        read().then((data) => ({ ok: true as const, data }), (error: unknown) => ({ ok: false as const, error })),
    ]);
    if (role === null || !isAdminRole(role)) return null;
    if (!result.ok) throw result.error;
    return { data: result.data };
}

/**
 * Session of a signed-in admin, or null. Checks `user_roles` in the database on every call instead of trusting
 * the role inside the session token. Use it at the top of every admin-only API route.
 */
export async function requireAdmin() {
    const found = await sessionWithRole();
    return found && isAdminRole(found.role) ? found.session : null;
}

/**
 * { session, userId, role } of a signed-in admin or reviewer, or null. Checked in the database on every call.
 * Use it at the top of every problem-review API route (src/lib/roles.ts).
 */
export async function requireReviewer() {
    const found = await sessionWithRole();
    return found && canReview(found.role) ? found : null;
}
