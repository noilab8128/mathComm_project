// Minimum age to create an account (2026-12-27). Used by the sign-up form, onboarding (Google sign-ups) and the APIs.
//
// - 13 everywhere (US COPPA: under 13 needs verified parental consent, which Math Quest does not collect).
// - 14 in South Korea (PIPA: under 14 needs a legal guardian's consent).
// The date of birth is only used to check the age: it is never stored. The country is kept in the profile.
// Someone who is too young gets a cookie that blocks another try for a day, so changing the date does not get around it.

export const MIN_AGE = 13;
export const MIN_AGE_BY_COUNTRY: Record<string, number> = { KR: 14 };

/** Same values as the Settings page (users.country) */
export const COUNTRIES: { value: string; label: string }[] = [
    { value: "US", label: "United States" },
    { value: "KR", label: "South Korea" },
    { value: "JP", label: "Japan" },
    { value: "GB", label: "United Kingdom" },
    { value: "CA", label: "Canada" },
    { value: "AU", label: "Australia" },
    { value: "Other", label: "Other" },
];

export const AGE_BLOCK_COOKIE = "mq_age_block";
export const AGE_BLOCK_SECONDS = 24 * 60 * 60;

export type BirthDate = { year: number; month: number; day: number };

export function minAgeFor(country: string): number {
    return MIN_AGE_BY_COUNTRY[country] ?? MIN_AGE;
}

/** The message for someone who is too young (no hint of the exact cut-off date) */
export function underAgeMessage(country: string): string {
    return `Sorry, you need to be at least ${minAgeFor(country)} years old to create a Math Quest account.`;
}

/** A real calendar date, not in the future and not more than 120 years ago; null otherwise */
export function parseBirthDate(input: unknown, today: Date = new Date()): BirthDate | null {
    if (!input || typeof input !== "object") return null;
    const { year, month, day } = input as Record<string, unknown>;
    if (![year, month, day].every((n) => typeof n === "number" && Number.isInteger(n))) return null;
    const y = year as number, m = month as number, d = day as number;
    const date = new Date(Date.UTC(y, m - 1, d));
    if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null; // e.g. 31 February
    const thisYear = today.getUTCFullYear();
    if (y > thisYear || y < thisYear - 120) return null;
    if (date.getTime() > today.getTime()) return null;
    return { year: y, month: m, day: d };
}

/** Age in whole years on `today` (UTC date) */
export function ageOn(birth: BirthDate, today: Date = new Date()): number {
    const y = today.getUTCFullYear(), m = today.getUTCMonth() + 1, d = today.getUTCDate();
    let age = y - birth.year;
    if (m < birth.month || (m === birth.month && d < birth.day)) age -= 1;
    return age;
}

export function isValidCountry(country: unknown): country is string {
    return typeof country === "string" && COUNTRIES.some((c) => c.value === country);
}

export type AgeCheck =
    | { ok: true; country: string }
    | { ok: false; reason: "invalid"; message: string }
    | { ok: false; reason: "under_age"; message: string };

/** The whole check, the same on the server and in the browser */
export function checkAge(birthInput: unknown, countryInput: unknown, today: Date = new Date()): AgeCheck {
    if (!isValidCountry(countryInput)) return { ok: false, reason: "invalid", message: "Please choose where you live." };
    const birth = parseBirthDate(birthInput, today);
    if (!birth) return { ok: false, reason: "invalid", message: "Please enter a valid date of birth." };
    if (ageOn(birth, today) < minAgeFor(countryInput)) {
        return { ok: false, reason: "under_age", message: underAgeMessage(countryInput) };
    }
    return { ok: true, country: countryInput };
}

/** Set-Cookie value for the one-day block (readable by the page, so it can show the message at once) */
export function ageBlockCookie(secure: boolean): string {
    return `${AGE_BLOCK_COOKIE}=1; Path=/; Max-Age=${AGE_BLOCK_SECONDS}; SameSite=Lax${secure ? "; Secure" : ""}`;
}

/** True when a Cookie header (server) or document.cookie (browser) has the block */
export function hasAgeBlock(cookieHeader: string | null | undefined): boolean {
    return (cookieHeader || "").split(/;\s*/).some((c) => c === `${AGE_BLOCK_COOKIE}=1`);
}
