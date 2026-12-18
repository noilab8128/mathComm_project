/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { isRole } from '@/lib/roles';
import { supabaseAdmin } from '@/lib/supabase-admin';

export async function GET() {
    // Checks user_roles in the database; the role inside the session token is not trusted.
    if (!(await requireAdmin())) {
        return new NextResponse('Unauthorized', { status: 403 });
    }

    try {
        const { data: usersData, error: usersError } = await supabaseAdmin.schema('next_auth').from('users').select('*');
        if (usersError) throw usersError;

        const { data: rolesData, error: rolesError } = await supabaseAdmin.from('user_roles').select('*');
        if (rolesError) throw rolesError;

        const { data: statsData, error: statsError } = await supabaseAdmin.from('user_stats').select('*');
        if (statsError) throw statsError;

        // Social sign-ins (Google, Facebook) are rows in next_auth.accounts; email sign-in is a password on the user row.
        // If the table cannot be read the list still loads, without the sign-in column.
        const { data: accountsData } = await supabaseAdmin.schema('next_auth').from('accounts').select('userId, provider');

        const roleMap = new Map(rolesData.map((r: any) => [r.user_id, r.role]));
        const statsMap = new Map(statsData.map((s: any) => [s.user_id, s]));
        const providerMap = new Map<string, string[]>();
        for (const a of (accountsData || []) as any[]) {
            const list = providerMap.get(a.userId) || [];
            if (a.provider && !list.includes(a.provider)) list.push(a.provider);
            providerMap.set(a.userId, list);
        }

        const adminUsers = usersData.map((u: any) => {
            const stats = statsMap.get(u.id) || {};
            const signIn = [...(providerMap.get(u.id) || [])];
            if (u.password_hash) signIn.push('email'); // only whether a password exists; the hash never leaves the server
            return {
                id: u.id,
                // Same fallback as the admin header: nickname, name, then the part of the email before @
                name: u.nickname || u.name || (u.email ? String(u.email).split('@')[0] : 'Unknown'),
                email: u.email || '',
                image: u.image || '',
                role: roleMap.get(u.id) || 'user',
                // next_auth.users has no sign-up time; the stats row is created with the account. Unknown -> null ("—"),
                // never today's date.
                createdAt: u.created_at || stats.created_at || null,
                lastActive: stats.last_activity_date || null,
                signIn,
                onboarded: Boolean(u.is_onboarded),
                level: stats.current_level || 1,
                xp: stats.total_xp || 0,
                rp: stats.ranking_points || 0,
                tier: stats.tier || 'Bronze III',
                problems_solved: stats.problems_solved || 0,
                problems_attempted: stats.problems_attempted || 0,
                streak: stats.current_streak || 0,
                longest_streak: stats.longest_streak || 0,
            };
        }).sort((a: any, b: any) => b.xp - a.xp); // Sort by XP descending by default

        return NextResponse.json({ users: adminUsers });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

export async function POST(req: Request) {
    // Checks user_roles in the database; the role inside the session token is not trusted.
    const session = await requireAdmin();
    if (!session) {
        return new NextResponse('Unauthorized', { status: 403 });
    }

    try {
        // Roles: admin (everything), reviewer (problem reviews only), user (no row). See src/lib/roles.ts.
        const { userId, newRole } = await req.json();
        if (typeof userId !== 'string' || !userId || !isRole(newRole)) {
            return NextResponse.json({ error: 'userId and newRole ("admin", "reviewer" or "user") are required' }, { status: 400 });
        }
        // An admin cannot lower their own role, so the site never ends up without the admin who made the change.
        if (userId === session.user?.id && newRole !== 'admin') {
            return NextResponse.json({ error: 'You cannot remove your own admin role. Ask another admin.' }, { status: 400 });
        }

        if (newRole === 'user') {
            const { error } = await supabaseAdmin
                .from('user_roles')
                .delete()
                .eq('user_id', userId);
            if (error) throw error;
        } else {
            const { error } = await supabaseAdmin
                .from('user_roles')
                .upsert({ user_id: userId, role: newRole }, { onConflict: 'user_id' });
            if (error) throw error;
        }

        return NextResponse.json({ success: true, newRole });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
