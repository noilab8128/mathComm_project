/**
 * Facebook sign-in is off (2026-12-24): the Facebook app is inactive, so the button only led to Facebook's
 * "app not active" page, and no account had ever signed in with Facebook. To turn it back on after the app is
 * active again in Meta for Developers, set NEXT_PUBLIC_FACEBOOK_LOGIN=on on Netlify (and in .env.local) and redeploy:
 * the login page shows the button and src/lib/auth.ts adds the provider.
 * Shared by the server and the login page: no server-only imports here.
 */
export const FACEBOOK_LOGIN = process.env.NEXT_PUBLIC_FACEBOOK_LOGIN === "on";
