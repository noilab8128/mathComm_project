// Server side of the minimum-age check for accounts made with Google (src/lib/ageGate.ts).
// Email sign-ups are checked in /api/auth/register before the account exists. A Google account is made by
// NextAuth before we can ask, so onboarding asks first and the account is deleted if the person is too young.
import { supabaseAdmin } from "@/lib/supabase-admin";

export type AgeGateState = { exists: boolean; needed: boolean };

/**
 * The age question is needed for an account that has not finished onboarding, has no password (so it was made
 * with Google, not through the sign-up form) and has no staff role. Staff and onboarded accounts are never asked,
 * and so can never be deleted by this check.
 */
export async function ageGateState(userId: string): Promise<AgeGateState> {
    const [{ data: user, error: userError }, { data: roleRow, error: roleError }] = await Promise.all([
        supabaseAdmin.schema("next_auth").from("users").select("id, password_hash, is_onboarded").eq("id", userId).maybeSingle(),
        supabaseAdmin.from("user_roles").select("role").eq("user_id", userId).maybeSingle(),
    ]);
    if (userError || roleError) throw new Error(userError?.message || roleError?.message);
    if (!user) return { exists: false, needed: false };
    const u = user as { password_hash?: string | null; is_onboarded?: boolean | null };
    const staff = Boolean((roleRow as { role?: string } | null)?.role);
    return { exists: true, needed: !u.is_onboarded && !u.password_hash && !staff };
}

/** Deletes an account that turned out to be too young (accounts and sessions go with it: ON DELETE CASCADE) */
export async function deleteTooYoungAccount(userId: string): Promise<void> {
    const state = await ageGateState(userId);
    if (!state.needed) return; // never an onboarded, password or staff account
    const { error } = await supabaseAdmin.schema("next_auth").from("users").delete().eq("id", userId);
    if (error) console.error("Could not delete an under-age account:", userId, error.code, error.message);
}
