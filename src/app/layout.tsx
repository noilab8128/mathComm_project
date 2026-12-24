
// Import Next.js types and Google Fonts
import type { Metadata } from "next";
import { Geist, Geist_Mono, Source_Serif_4 } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from "@/lib/site";

// Configure Geist Sans font for body text and headings
const geistSans = Geist({
  variable: "--font-geist-sans", // CSS variable name for Tailwind CSS
  subsets: ["latin"], // Only load Latin character subset
});

// Configure Geist Mono font for code blocks and monospace text
const geistMono = Geist_Mono({
  variable: "--font-geist-mono", // CSS variable name for Tailwind CSS
  subsets: ["latin"], // Only load Latin character subset
});

// Serif for problem statements (Tailwind `font-serif`)
const sourceSerif = Source_Serif_4({
  variable: "--font-serif",
  subsets: ["latin"],
});

// Search-engine and share-card defaults for every page (src/lib/site.ts). Public pages set their own
// title, description and canonical link; signed-in pages are kept out of search results in next.config.ts.
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_TITLE, template: `%s | ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  category: "education",
  openGraph: { type: "website", siteName: SITE_NAME, locale: "en_US", title: SITE_TITLE, description: SITE_DESCRIPTION },
  twitter: { card: "summary_large_image", title: SITE_TITLE, description: SITE_DESCRIPTION },
  // Search Console / Bing Webmaster ownership codes, set in Netlify once the domain is final.
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.BING_SITE_VERIFICATION ? { "msvalidate.01": process.env.BING_SITE_VERIFICATION } : undefined,
  },
};

// Root layout component that wraps all pages
export default function RootLayout({
  children, // All page content will be passed as children
}: Readonly<{
  children: React.ReactNode; // TypeScript type for React children
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${sourceSerif.variable} font-sans antialiased`}
      >
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}
