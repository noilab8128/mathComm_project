import React from 'react';
import { pageMetadata } from '@/lib/site';
import Link from 'next/link';
import { Lock, Eye } from 'lucide-react';

export const metadata = pageMetadata({
  title: 'Privacy Policy',
  description: 'How Math Quest collects, uses, and protects your data.',
  path: '/privacy',
});

export default function PrivacyPage() {
  return (
    <div className="bg-slate-50 flex flex-col">
      {/* Header Section */}
      <section className="bg-white border-b border-slate-200 py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center mb-4">
            <Lock className="h-8 w-8 text-slate-600 mr-3" />
            <h1 className="font-serif text-4xl md:text-5xl font-semibold text-slate-800 tracking-tight">
              Privacy Policy
            </h1>
          </div>
          <p className="text-slate-500">Last Updated: December 26, 2026</p>
        </div>
      </section>

      {/* Content Section */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 flex-grow w-full">
        <div className="bg-white rounded-lg border border-slate-100 p-8 md:p-12">
          <div className="prose prose-lg max-w-none text-slate-600 space-y-8">
            
            <p>
              At Math Quest, we take your privacy seriously. This Privacy Policy describes how M&amp;B Math LLC, the operator of Math Quest (&quot;M&amp;B Math&quot;, "we", "us", or "our"), collects, uses, and shares your personal information when you use our website, mobile applications, and services (collectively, the "Service").
            </p>

            <div>
              <h2 className="font-serif text-2xl font-bold text-slate-800 mb-4">1. Information We Collect</h2>
              <p>We collect information to provide better services to all our users. The types of information we collect include:</p>
              <ul className="list-disc list-inside mt-2 space-y-2">
                <li><strong>Account information:</strong> your email address and password when you sign up with email (we store only a scrambled form of the password, called a hash, never the password itself). If you sign in with Google, we receive your name, email address and profile picture from Google.</li>
                <li><strong>Age check:</strong> your date of birth and country when you sign up (see Section 6; the date of birth is not kept).</li>
                <li><strong>Profile information you choose to give:</strong> your nickname, and optionally your gender and language, and your answers during setup (for example whether you are a student, teacher or parent, and your goals).</li>
                <li><strong>What you do on Math Quest:</strong> the problems you open, the answers and written solutions you submit, the feedback and scores you receive, your progress, XP, Ranking Points and streaks, the problems you like, and what you post in the community (including pictures you upload). If you use a Share button, we count which problem was shared and where (with your account if you are signed in); visits that come from a shared link are counted without identifying the visitor.</li>
                <li><strong>Device and usage information:</strong> like most websites, our hosting provider receives your IP address, browser type, operating system and the pages you visit when your browser loads the site.</li>
                <li><strong>Stored on your own device:</strong> we use cookies to keep you signed in, and your browser&apos;s local storage to keep drafts of solutions you have not submitted yet. See our <Link href="/cookie-policy" className="underline">Cookie Policy</Link>.</li>
              </ul>
            </div>

            <div>
              <h2 className="font-serif text-2xl font-bold text-slate-800 mb-4">2. How We Use Information</h2>
              <p>We use the information we collect for various purposes, including to:</p>
              <ul className="list-disc list-inside mt-2 space-y-2">
                <li>Provide, maintain, and improve our Service.</li>
                <li>Personalize your learning experience and recommend appropriate math problems.</li>
                <li>Check your answers, and give feedback and a score on written solutions with the help of an AI model (see Section 3).</li>
                <li>Calculate your ranking, streaks, and achievements on the platform.</li>
                <li>Communicate with you, including sending technical notices, updates, security alerts, and support messages.</li>
                <li>Monitor and analyze trends, usage, and activities in connection with our Service.</li>
                <li>Detect, investigate, and prevent fraudulent transactions and other illegal activities.</li>
              </ul>
            </div>

            <div>
              <h2 className="font-serif text-2xl font-bold text-slate-800 mb-4">3. Sharing of Information</h2>
              <p>We do not sell your personal data. We may share your information in the following circumstances:</p>
              <ul className="list-disc list-inside mt-2 space-y-2">
                <li><strong>With your consent:</strong> We may share data when you explicitly authorize us to do so.</li>
                <li>
                  <strong>Service Providers:</strong> We use these companies to run the Service. They receive only what they need to do their task for us:
                  <ul className="list-disc list-inside ml-6 mt-2 space-y-1">
                    <li><strong>Netlify</strong> hosts the website.</li>
                    <li><strong>Supabase</strong> stores our database and the pictures you upload.</li>
                    <li><strong>OpenAI</strong> reads a written solution when you submit one for feedback. We send the problem and the text of your solution only, not your name or email address.</li>
                    <li><strong>Cloudflare Turnstile</strong> runs the security check on the sign-in and sign-up pages, to keep out automated sign-ups.</li>
                    <li><strong>Google</strong> signs you in if you choose &quot;Continue with Google&quot;.</li>
                    <li><strong>jsDelivr</strong> delivers the files that draw math formulas, so your browser contacts it when a page shows math.</li>
                  </ul>
                </li>
                <li><strong>For Legal Reasons:</strong> We may disclose your information if required to do so by law or in response to valid requests by public authorities.</li>
              </ul>
              <h3 className="font-serif text-xl font-bold text-slate-800 mt-6 mb-2">What other people can see</h3>
              <ul className="list-disc list-inside mt-2 space-y-2">
                <li><strong>Leaderboard:</strong> signed-in members can see ranked students&apos; nickname, profile picture, level, tier, Rating points and number of problems solved; a short top-players list (nickname, XP and streak) may also be shown without an account. If you have not set a nickname, you are shown as &quot;Anonymous Mathlete&quot;. Your real name and email address are never shown there. Staff accounts are not ranked.</li>
                <li><strong>Community:</strong> signed-in members can see your posts and comments with your nickname and profile picture. If you have not set a nickname, you are shown as &quot;Member&quot;; your real name and email address are not shown. You can set a nickname at any time in Settings.</li>
              </ul>
            </div>

            <div>
              <h2 className="font-serif text-2xl font-bold text-slate-800 mb-4">4. Global Data Transfers</h2>
              <p>
                Your information, including Personal Data, may be transferred to — and maintained on — computers located outside of your state, province, country, or other governmental jurisdiction where the data protection laws may differ from those from your jurisdiction. By consenting to this Privacy Policy, you agree to that transfer.
              </p>
            </div>

            <div>
              <h2 className="font-serif text-2xl font-bold text-slate-800 mb-4">5. Your Data Protection Rights</h2>
              <p>
                Depending on your location (e.g., under GDPR or CCPA), you may have the following rights regarding your personal data:
              </p>
              <ul className="list-disc list-inside mt-2 space-y-2">
                <li>The right to access, update, or delete the information we have on you.</li>
                <li>The right of rectification if your information is inaccurate or incomplete.</li>
                <li>The right to object to or restrict our processing of your personal data.</li>
                <li>The right to data portability.</li>
              </ul>
              <p className="mt-4">
                You can change your nickname and profile in Settings. To get a copy of your data, or to delete your account and the data linked to it, email us from the address on your account using the information in Section 8.
              </p>
            </div>

            <div>
              <h2 className="font-serif text-2xl font-bold text-slate-800 mb-4">6. Children's Privacy</h2>
              <p>
                You must be at least 13 years old to create a Math Quest account (at least 14 if you live in South Korea). When you sign up, we ask for your date of birth and where you live to check this. We use your date of birth only for this check and do not keep it; we keep the country in your profile. If you are too young, no account is created (if you used Google, the account that was just made is deleted), and you cannot try again from the same browser for a day. Anyone can read the public pages without an account.
              </p>
              <p className="mt-4">
                We do not knowingly collect personal information from children under 13 (under 14 in South Korea). If you are a parent or guardian and believe your child has an account anyway, email us using the information in Section 8, and we will delete the account and the information linked to it.
              </p>
            </div>

            <div>
              <h2 className="font-serif text-2xl font-bold text-slate-800 mb-4">7. Changes to This Privacy Policy</h2>
              <p>
                We may update our Privacy Policy from time to time. We will notify you of any changes by posting the new Privacy Policy on this page and updating the "Last Updated" date at the top. You are advised to review this Privacy Policy periodically for any changes.
              </p>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-6 mt-8 flex items-start">
              <Eye className="h-6 w-6 text-slate-600 mr-4 flex-shrink-0 mt-1" />
              <div>
                <h2 className="font-serif text-xl font-bold text-slate-800 mb-2">8. Contact Us</h2>
                <p className="text-slate-700">
                  If you have any questions or concerns about this Privacy Policy or our data practices, please contact our Data Protection Officer:
                </p>
                <ul className="mt-2 text-slate-700 font-medium">
                  <li>Email: <a href="mailto:noi.lab.8128@gmail.com" className="underline">noi.lab.8128@gmail.com</a></li>
                  {/* TODO: add "<li>Address: …</li>" once there is a company address (hidden 2026-12-23: it was empty) */}
                </ul>
              </div>
            </div>

          </div>
        </div>
      </section>
    </div>
  );
}
