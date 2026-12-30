import React from 'react';
import { pageMetadata } from '@/lib/site';
import Link from 'next/link';
import { Cookie, Settings } from 'lucide-react';

export const metadata = pageMetadata({
  title: 'Cookie Policy',
  description: 'Information about how Math Quest uses cookies and similar technologies.',
  path: '/cookie-policy',
});

export default function CookiePolicyPage() {
  return (
    <div className="bg-slate-50 flex flex-col">
      {/* Header Section */}
      <section className="bg-white border-b border-slate-200 py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center mb-4">
            <Cookie className="h-8 w-8 text-slate-600 mr-3" />
            <h1 className="font-serif text-4xl md:text-5xl font-semibold text-slate-800 tracking-tight">
              Cookie Policy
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
              This Cookie Policy explains how M&amp;B Math LLC, the operator of Math Quest (&quot;M&amp;B Math&quot;, "we", "us", or "our"), uses cookies and similar technologies to recognize you when you visit Math Quest. It explains what these technologies are and why we use them, as well as your rights to control our use of them.
            </p>

            <div>
              <h2 className="font-serif text-2xl font-bold text-slate-800 mb-4">1. What are cookies?</h2>
              <p>
                Cookies are small data files that a website places on your computer or phone when you visit it. Cookies set by the website you are visiting (here, Math Quest) are called &quot;first-party cookies&quot;. Cookies set by another company are called &quot;third-party cookies&quot;.
              </p>
            </div>

            <div>
              <h2 className="font-serif text-2xl font-bold text-slate-800 mb-4">2. The cookies we use</h2>
              <p>
                Math Quest uses only cookies that are needed for the site to work. We do not use advertising cookies, and we do not use analytics or tracking cookies.
              </p>
              <ul className="list-disc list-inside mt-2 space-y-2">
                <li><strong>Sign-in cookies (first-party):</strong> keep you signed in, protect forms against forged requests, and remember which page to return to after you sign in. If you tick &quot;Keep me signed in&quot;, the sign-in cookie lasts longer; otherwise you are signed out sooner.</li>
                <li><strong>Security check (third-party):</strong> on the sign-in and sign-up pages, Cloudflare Turnstile checks that you are a person and not an automated program. Cloudflare may use its own cookies or similar technology for this.</li>
                <li><strong>Google sign-in (third-party):</strong> if you choose &quot;Continue with Google&quot;, Google uses its own cookies on its sign-in pages.</li>
              </ul>
            </div>

            <div>
              <h2 className="font-serif text-2xl font-bold text-slate-800 mb-4">3. Local storage</h2>
              <p>
                Your browser&apos;s local storage keeps a few things on your own device: drafts of solutions you have not submitted yet, an answer you typed on a public problem page before signing in (so it can be filled in for you, kept up to 7 days), and display choices such as which fields your statistics page shows. This stays in your browser; you can delete it by clearing your browser&apos;s site data.
              </p>
            </div>

            <div>
              <h2 className="font-serif text-2xl font-bold text-slate-800 mb-4">4. How can I control cookies?</h2>
              <p>
                Because the cookies above are needed for signing in and for security, there is no setting to turn them off on Math Quest. You can block or delete cookies in your web browser&apos;s settings; if you do, you can still read the public pages, but you will not be able to sign in.
              </p>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-6 mt-8 flex items-start">
              <Settings className="h-6 w-6 text-slate-600 mr-4 flex-shrink-0 mt-1" />
              <div>
                <h2 className="font-serif text-xl font-bold text-slate-800 mb-2">5. Updates and Contact</h2>
                <p className="text-slate-700">
                  We may update this Cookie Policy from time to time in order to reflect, for example, changes to the cookies we use or for other operational, legal, or regulatory reasons. Please therefore re-visit this Cookie Policy regularly to stay informed.
                </p>
                <p className="mt-4 text-slate-700">
                  If you have any questions about our use of cookies or other technologies, please email us at:
                </p>
                <p className="mt-2 text-slate-800 font-medium">
                  <a href="mailto:noi.lab.8128@gmail.com" className="underline">noi.lab.8128@gmail.com</a>
                </p>
              </div>
            </div>

          </div>
        </div>
      </section>
    </div>
  );
}
