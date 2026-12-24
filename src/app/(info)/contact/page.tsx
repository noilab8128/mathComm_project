import React from 'react';
import { pageMetadata } from '@/lib/site';
import Link from 'next/link';
import { Mail, MessageSquare, HelpCircle } from 'lucide-react';

export const metadata = pageMetadata({
  title: 'Contact & Support',
  description: 'Get in touch with the Math Quest team for support, inquiries, or feedback.',
  path: '/contact',
});

export default function ContactPage() {
  return (
    <div className="bg-slate-50 flex flex-col">
      {/* Header Section */}
      <section className="bg-white border-b border-slate-200 py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center mb-4">
            <Mail className="h-8 w-8 text-slate-600 mr-3" />
            <h1 className="font-serif text-4xl md:text-5xl font-semibold text-slate-800 tracking-tight">
              Contact & Support
            </h1>
          </div>
          <p className="text-xl text-slate-500 max-w-2xl leading-relaxed">
            We are here to help. Whether you have a question about a problem, need technical assistance, or want to partner with us, reach out!
          </p>
        </div>
      </section>

      {/* Content Section */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 flex-grow w-full">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          
          {/* Card 1: General Inquiries */}
          <div className="bg-white rounded-lg border border-slate-100 p-8">
            <div className="flex items-center mb-6">
              <div className="bg-slate-50 p-3 rounded-lg mr-4">
                <Mail className="h-6 w-6 text-slate-600" />
              </div>
              <h2 className="font-serif text-2xl font-bold text-slate-800">Email Us</h2>
            </div>
            <p className="text-slate-600 mb-6">
              For general questions, partnerships, or business inquiries, please send us an email. We aim to respond within 24-48 hours.
            </p>
            <div className="space-y-3">
              <div className="flex flex-col">
                <span className="text-sm font-medium text-slate-500 uppercase tracking-wider">General inquiries and support</span>
                <a href="mailto:noi.lab.8128@gmail.com" className="text-lg font-medium text-slate-600 hover:underline">noi.lab.8128@gmail.com</a>
              </div>
            </div>
          </div>

          {/* Card 2: Community & Feedback */}
          <div className="bg-white rounded-lg border border-slate-100 p-8">
            <div className="flex items-center mb-6">
              <div className="bg-slate-50 p-3 rounded-lg mr-4">
                <MessageSquare className="h-6 w-6 text-slate-600" />
              </div>
              <h2 className="font-serif text-2xl font-bold text-slate-800">Community Feedback</h2>
            </div>
            <p className="text-slate-600 mb-6">
              Found a bug? Have an idea for a new feature? Join our community discussions or submit a feedback form directly to our development team.
            </p>
            <div className="space-y-4">
              {/* The "Submit Feedback Form" and "Join our Discord Server" buttons did nothing; hidden 2026-12-23.
                  TODO: add them back when a feedback form or a Discord server exists. */}
              <Link
                href="/dashboard?page=community"
                className="block w-full bg-slate-900 hover:bg-slate-800 text-white text-center font-medium py-2 px-4 rounded-lg transition-colors"
              >
                Post in Community
              </Link>
            </div>
          </div>

          {/* Card 3: FAQ */}
          <div className="bg-white rounded-lg border border-slate-100 p-8 md:col-span-2">
            <div className="flex items-center mb-6">
              <div className="bg-slate-50 p-3 rounded-lg mr-4">
                <HelpCircle className="h-6 w-6 text-slate-600" />
              </div>
              <h2 className="font-serif text-2xl font-bold text-slate-800">Frequently Asked Questions</h2>
            </div>
            
            <div className="space-y-6">
              {/* FAQ Item 1 */}
              <div>
                <h3 className="text-lg font-semibold text-slate-800 mb-2">How do I report an incorrect math problem?</h3>
                <p className="text-slate-600">
                  Write a post in Community, choose &quot;Site problem&quot; and pick the problem from the list (it shows the problems you have opened but not solved yet), then say what looks wrong (for example, a typo or a wrong answer). For any other problem, email <a href="mailto:noi.lab.8128@gmail.com" className="underline">noi.lab.8128@gmail.com</a> with the problem title. We will check it and fix the problem.
                </p>
              </div>
              {/* FAQ Item 2 */}
              <div>
                <h3 className="text-lg font-semibold text-slate-800 mb-2">I forgot my password. How can I reset it?</h3>
                <p className="text-slate-600">
                  Password reset by email is not available yet. If you signed up with Google, sign in with the Google button instead. Otherwise, email noi.lab.8128@gmail.com from the address of your account and we will help you.
                </p>
              </div>
              {/* FAQ Item 3 */}
              <div>
                <h3 className="text-lg font-semibold text-slate-800 mb-2">How is my ranking calculated?</h3>
                <p className="text-slate-600">
                  Your tier (Bronze III up to Master) comes from your Rating points (RP). You earn RP and XP the first time you answer a problem correctly, and harder problems give more; the first three solvers of a problem get 50% more RP. Wrong answers, solving a problem again, posts and streaks give no points. XP raises your Level, and the Top Solvers list ranks students by XP. For the full table, open &quot;How points work&quot; on the Statistics page.
                </p>
              </div>
            </div>
          </div>

        </div>
      </section>
    </div>
  );
}
