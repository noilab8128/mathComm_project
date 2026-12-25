// 404 inside the info pages (e.g. /ladders/<unknown or hidden ladder>). The info layout already draws the header
// and footer, so this shows only the body. Everywhere else src/app/not-found.tsx is used.
import type { Metadata } from "next";
import { getServerSession } from "next-auth";
import NotFoundContent from "@/components/NotFoundContent";
import { authOptions } from "@/lib/auth";

export const metadata: Metadata = {
    title: "Page not found",
    robots: { index: false, follow: true },
};

export default async function InfoNotFound() {
    const session = await getServerSession(authOptions);
    return <NotFoundContent signedIn={!!session?.user} />;
}
