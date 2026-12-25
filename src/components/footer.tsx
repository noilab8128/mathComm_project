"use client";

import React from "react";
import Link from "next/link";


// Inside the signed-in app (compact) the footer is one short line; the public pages keep the full one.
// The social icons were removed on 2026-12-22: they only opened x.com, github.com etc., not real Math Quest accounts.
const APP_LINKS = [
    { href: "/about", label: "About" },
    { href: "/faq", label: "FAQ" },
    { href: "/contact", label: "Contact" },
    { href: "/terms", label: "Terms" },
    { href: "/privacy", label: "Privacy" },
    { href: "/community-guidelines", label: "Community Guidelines" },
];

// The full footer (public pages). One link per page, in the same order as the compact line.
// Removed on 2026-12-23: duplicate links (Help Center / Support Community / Contact Us all went to /contact,
// "Our Vision" and "Our Mission" both to /vision) and "Our Team" (/team has placeholder text until it is written).
const FULL_GROUPS = [
    {
        title: "About",
        links: [
            { href: "/about", label: "About Math Quest" },
            { href: "/partners", label: "Partners" },
            { href: "/careers", label: "Careers" },
        ],
    },
    {
        title: "Contact & Support",
        links: [
            { href: "/faq", label: "FAQ & Help Center" },
            { href: "/contact", label: "Contact Us" },
        ],
    },
    {
        title: "Vision & Mission",
        links: [
            { href: "/vision", label: "Vision & Mission" },
            { href: "/social-impact", label: "Social Impact" },
            { href: "/roadmap", label: "Roadmap" },
        ],
    },
    {
        title: "Terms & Privacy",
        links: [
            { href: "/terms", label: "Terms of Service" },
            { href: "/privacy", label: "Privacy Policy" },
            { href: "/cookie-policy", label: "Cookie Policy" },
            { href: "/community-guidelines", label: "Community Guidelines" },
        ],
    },
];

const Footer = ({ compact = false }: { compact?: boolean }) => {
    if (compact) {
        return (
            <footer className="w-full border-t border-slate-200 bg-white">
                <div className="flex flex-col gap-2 px-4 py-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                    <span>© {new Date().getFullYear()} M&amp;B Math LLC</span>
                    <nav aria-label="Footer">
                        <ul className="flex flex-wrap gap-x-4 gap-y-1">
                            {APP_LINKS.map((l) => (
                                <li key={l.href}>
                                    <Link href={l.href} className="inline-block py-1 transition-colors hover:text-slate-900">{l.label}</Link>
                                </li>
                            ))}
                        </ul>
                    </nav>
                </div>
            </footer>
        );
    }
    return (
        <footer className="mt-auto w-full border-t border-slate-200 bg-white">
            <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
                <div className="grid grid-cols-2 gap-6 lg:grid-cols-4">
                    {FULL_GROUPS.map((g) => (
                        <div key={g.title}>
                            <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">{g.title}</h3>
                            <ul className="space-y-2">
                                {g.links.map((l) => (
                                    <li key={l.href}>
                                        <Link
                                            href={l.href}
                                            className="flex items-center gap-2 text-sm text-slate-600 transition-colors hover:text-slate-900"
                                        >
                                            {l.label}
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}
                </div>

                {/* Divider */}
                <div className="mt-8 border-t border-slate-200 pt-5">
                    <div className="flex flex-col md:flex-row justify-between items-center gap-4">
                        {/* Logo and Copyright */}
                        <div className="flex items-center gap-3">
                            <div className="relative h-6 w-6">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                    src="/noilab_logo.png"
                                    alt="noi.lab Logo"
                                    className="object-contain w-full h-full mix-blend-multiply"
                                />
                            </div>
                            <div className="text-xs text-slate-500">
                                © {new Date().getFullYear()} M&amp;B Math LLC. All rights reserved.
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </footer>
    );
};

export default Footer;
