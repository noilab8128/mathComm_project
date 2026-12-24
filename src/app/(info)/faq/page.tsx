import React from 'react';
import { pageMetadata } from '@/lib/site';
import JsonLd from '@/components/JsonLd';
import Link from 'next/link';
import { HelpCircle, ChevronRight, BookOpen, User, CreditCard, Shield } from 'lucide-react';

export const metadata = pageMetadata({
  title: 'Frequently Asked Questions (FAQ)',
  description: 'Find answers to common questions about Math Quest, account setup, pricing, security, and more.',
  path: '/faq',
});

export default function FAQPage() {
  const categories = [
    {
      title: 'General',
      icon: <BookOpen className="h-5 w-5 text-slate-600" />,
      faqs: [
        {
          question: 'What is Math Quest?',
          answer: 'Math Quest is a collaborative platform designed for students, educators, and researchers to share, solve, and discuss mathematics. We focus on enhancing mathematical communication through interactive tools and active community engagement.'
        },
        {
          question: 'How do I report an incorrect math problem?',
          answer: 'Write a post in Community, choose "Site problem" and pick the problem from the list (it shows the problems you have opened but not solved yet), then say what looks wrong (for example, a typo or a wrong answer). For any other problem, email noi.lab.8128@gmail.com with the problem title. We will check it and fix the problem.'
        },
        {
          question: 'Can I use Math Quest for free?',
          answer: 'Yes! Math Quest offers a comprehensive free tier that allows access to standard math problem sets, community discussions, and personal progress tracking.'
        }
      ]
    },
    {
      title: 'Account & Profile',
      icon: <User className="h-5 w-5 text-slate-600" />,
      faqs: [
        {
          question: 'I forgot my password. How can I reset it?',
          answer: 'Password reset by email is not available yet. If you signed up with Google, sign in with the Google button instead. Otherwise, email noi.lab.8128@gmail.com from the address of your account and we will help you.'
        },
        {
          question: 'How is my ranking calculated?',
          answer: 'Your tier (Bronze III up to Master) comes from your Rating points (RP). You earn RP and XP the first time you answer a problem correctly, and harder problems give more; the first three solvers of a problem get 50% more RP. Wrong answers, solving a problem again, posts and streaks give no points. XP raises your Level, and the Top Solvers list ranks students by XP. For the full table, open “How points work” on the Statistics page.'
        }
      ]
    },
    {
      title: 'Privacy & Security',
      icon: <Shield className="h-5 w-5 text-slate-600" />,
      faqs: [
        {
          question: 'Is my data secure on Math Quest?',
          answer: 'Absolutely. We prioritize your privacy and implement industry-standard encryption protocols. Your personal information is never sold, and you have full control over what profile data is displayed publicly.'
        },
        {
          question: 'Where can I read the full Privacy Policy?',
          answer: 'You can view our complete privacy guidelines on the Privacy Policy page at the bottom of the footer, which aligns with GDPR and standard global regulations.'
        }
      ]
    }
  ];

  // FAQPage structured data, built from the same questions shown below.
  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: categories.flatMap((c) =>
      c.faqs.map((f) => ({ '@type': 'Question', name: f.question, acceptedAnswer: { '@type': 'Answer', text: f.answer } })),
    ),
  };

  return (
    <div className="bg-slate-50 flex flex-col">
      <JsonLd data={faqJsonLd} />
      {/* Header Section */}
      <section className="bg-white border-b border-slate-200 py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center mb-4">
            <HelpCircle className="h-8 w-8 text-slate-600 mr-3" />
            <h1 className="font-serif text-4xl md:text-5xl font-semibold text-slate-800 tracking-tight">
              FAQ & Help Center
            </h1>
          </div>
          <p className="text-xl text-slate-500 max-w-2xl leading-relaxed">
            Have questions about Math Quest? Find answers to frequently asked questions and learn how to get the most out of our platform.
          </p>
        </div>
      </section>

      {/* FAQ Accordion Section */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 flex-grow w-full">
        <div className="space-y-12">
          {categories.map((category, idx) => (
            <div key={idx} className="space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
                {category.icon}
                <h2 className="font-serif text-xl font-bold text-slate-800">{category.title}</h2>
              </div>
              <div className="space-y-4">
                {category.faqs.map((faq, faqIdx) => (
                  <div 
                    key={faqIdx}
                    className="bg-white p-6 rounded-lg border border-slate-200"
                  >
                    <h3 className="text-lg font-semibold text-slate-800 mb-2 flex items-start gap-2">
                      <span className="text-slate-600 font-bold">Q.</span>
                      <span>{faq.question}</span>
                    </h3>
                    <div className="text-base font-normal text-slate-600 pl-6 leading-relaxed">
                      {faq.answer}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Still Have Questions Box */}
        <div className="mt-16 bg-white p-8 rounded-lg border border-slate-200 text-center">
          <h3 className="text-xl font-bold text-slate-800 mb-2">
            Still have questions?
          </h3>
          <p className="text-slate-500 mb-6 max-w-md mx-auto">
            If you couldn't find the answer you were looking for, please contact our support team directly.
          </p>
          <Link 
            href="/contact"
            className="inline-flex items-center justify-center bg-slate-900 text-white font-medium py-2.5 px-6 rounded-md hover:bg-slate-800 transition-colors "
          >
            Contact Support
            <ChevronRight className="ml-2 h-4 w-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
