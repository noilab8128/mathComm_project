import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabase-admin';

// PUT /api/admin/problems/[id]/login-sample  { show: boolean } -> { show }
// Picks (or drops) a problem for the login page's random sample (src/lib/loginSample.ts). Admins only.
// Changes only problems.show_on_login: no updated_at, so the problem's review and change history are untouched.
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
    // Checks user_roles in the database; the role inside the session token is not trusted.
    if (!(await requireAdmin())) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const { id } = await params;
    const body = await req.json().catch(() => null);
    if (typeof body?.show !== 'boolean') {
        return NextResponse.json({ error: '"show" must be true or false' }, { status: 400 });
    }

    const { data, error } = await supabaseAdmin
        .from('problems')
        .update({ show_on_login: body.show })
        .eq('id', id)
        .select('id')
        .maybeSingle();
    if (error) {
        // 42703: the column is missing until supabase/sql/login_sample.sql has run
        const missing = error.code === '42703' || /show_on_login/.test(error.message);
        if (!missing) console.error('Login sample pick failed:', error.message);
        return NextResponse.json(
            { error: missing ? 'Run supabase/sql/login_sample.sql in Supabase first.' : 'Could not save' },
            { status: missing ? 409 : 500 },
        );
    }
    if (!data) return NextResponse.json({ error: 'Problem not found' }, { status: 404 });
    return NextResponse.json({ show: body.show });
}
