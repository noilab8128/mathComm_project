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

const Footer = ({ compact = false }: { compact?: boolean }) => {
    if (compact) {
        return (
            <footer className="w-full border-t border-slate-200 bg-white">
                <div className="flex flex-col gap-2 px-4 py-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                    <span>© {new Date().getFullYear()} noi.lab</span>
                    <nav aria-label="Footer">
                        <ul className="flex flex-wrap gap-x-4 gap-y-1">
                            {APP_LINKS.map((l) => (
                                <li key={l.href}>
                                    <Link href={l.href} className="transition-colors hover:text-slate-900">{l.label}</Link>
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
                    {/* About Section */}
                    <div>
                        <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">About</h3>
                        <ul className="space-y-2">
                            <li>
                                <Link
                                    href="/about"
                                    className="flex items-center gap-2 text-sm text-slate-600 transition-colors hover:text-slate-900"
                                >
                                    About Math Quest
                                </Link>
                            </li>
                            <li>
                                <Link
                                    href="/team"
                                    className="flex items-center gap-2 text-sm text-slate-600 transition-colors hover:text-slate-900"
                                >
                                    Our Team
                                </Link>
                            </li>
                            <li>
                                <Link
                                    href="/partners"
                                    className="flex items-center gap-2 text-sm text-slate-600 transition-colors hover:text-slate-900"
                                >
                                    Partners
                                </Link>
                            </li>
                            <li>
                                <Link
                                    href="/careers"
                                    className="flex items-center gap-2 text-sm text-slate-600 transition-colors hover:text-slate-900"
                                >
                                    Careers
                                </Link>
                            </li>
                        </ul>
                    </div>

                    {/* Contact & Support Section */}
                    <div>
                        <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Contact & Support</h3>
                        <ul className="space-y-2">
                            <li>
                                <Link
                                    href="/contact"
                                    className="flex items-center gap-2 text-sm text-slate-600 transition-colors hover:text-slate-900"
                                >
                                    
                                    Help Center
                                </Link>
                            </li>
                            <li>
                                {/* TODO: 향후 디스코드(Discord) 등 전용 커뮤니티 서버가 개설되면 해당 URL로 교체 예정. 현재는 contact 페이지로 연동 */}
                                <Link
                                    href="/contact"
                                    className="flex items-center gap-2 text-sm text-slate-600 transition-colors hover:text-slate-900"
                                >
                                    
                                    Support Community
                                </Link>
                            </li>
                            <li>
                                <Link
                                    href="/contact"
                                    className="flex items-center gap-2 text-sm text-slate-600 transition-colors hover:text-slate-900"
                                >
                                    Contact Us
                                </Link>
                            </li>
                            <li>
                                <Link
                                    href="/faq"
                                    className="flex items-center gap-2 text-sm text-slate-600 transition-colors hover:text-slate-900"
                                >
                                    FAQ
                                </Link>
                            </li>
                        </ul>
                    </div>

                    {/* Vision & Mission Section */}
                    <div>
                        <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Vision & Mission</h3>
                        <ul className="space-y-2">
                            <li>
                                <Link
                                    href="/vision"
                                    className="flex items-center gap-2 text-sm text-slate-600 transition-colors hover:text-slate-900"
                                >
                                    
                                    Our Vision
                                </Link>
                            </li>
                            <li>
                                <Link
                                    href="/vision"
                                    className="flex items-center gap-2 text-sm text-slate-600 transition-colors hover:text-slate-900"
                                >
                                    Our Mission
                                </Link>
                            </li>
                            <li>
                                <Link
                                    href="/social-impact"
                                    className="flex items-center gap-2 text-sm text-slate-600 transition-colors hover:text-slate-900"
                                >
                                    Social Impact
                                </Link>
                            </li>
                            <li>
                                <Link
                                    href="/roadmap"
                                    className="flex items-center gap-2 text-sm text-slate-600 transition-colors hover:text-slate-900"
                                >
                                    Roadmap
                                </Link>
                            </li>
                        </ul>
                    </div>

                    {/* Terms & Privacy Section */}
                    <div>
                        <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Terms & Privacy</h3>
                        <ul className="space-y-2">
                            <li>
                                <Link
                                    href="/terms"
                                    className="flex items-center gap-2 text-sm text-slate-600 transition-colors hover:text-slate-900"
                                >
                                    
                                    Terms of Service
                                </Link>
                            </li>
                            <li>
                                <Link
                                    href="/privacy"
                                    className="flex items-center gap-2 text-sm text-slate-600 transition-colors hover:text-slate-900"
                                >
                                    
                                    Privacy Policy
                                </Link>
                            </li>
                            <li>
                                <Link
                                    href="/cookie-policy"
                                    className="flex items-center gap-2 text-sm text-slate-600 transition-colors hover:text-slate-900"
                                >
                                    Cookie Policy
                                </Link>
                            </li>
                            <li>
                                <Link
                                    href="/community-guidelines"
                                    className="flex items-center gap-2 text-sm text-slate-600 transition-colors hover:text-slate-900"
                                >
                                    Community Guidelines
                                </Link>
                            </li>
                        </ul>
                    </div>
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
                                © {new Date().getFullYear()} noi.lab. All rights reserved.
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </footer>
    );
};

export default Footer;
