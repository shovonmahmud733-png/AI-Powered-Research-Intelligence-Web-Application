'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ShieldCheck,
  Sparkles,
  Network,
  Table,
  FileSearch,
  Lock,
  Layers,
  CheckCircle2,
  GitCompare,
} from 'lucide-react';

export default function LandingPage() {
  const pillars = [
    {
      icon: FileSearch,
      title: 'Page-Aware PDF Ingestion & Grounded RAG',
      description:
        'Extract academic manuscripts with section and page preservation. Every AI response is strictly scoped to your selected paper or project with verbatim citations.',
    },
    {
      icon: ShieldCheck,
      title: 'Evidence Engine & Claim Verification',
      description:
        'Verify empirical assertions against indexed manuscripts with explicit Supported, Partially Supported, Contradicted, or Insufficient Evidence verdicts.',
    },
    {
      icon: Table,
      title: 'Literature Matrix & Multi-Paper Comparison',
      description:
        'Synthesize datasets, architectures, metrics, and limitations across studies in editable comparison tables with CSV and citation bundle exports.',
    },
    {
      icon: Network,
      title: 'Knowledge Graph & Research Gap Synthesis',
      description:
        'Visualize cross-paper entities, authors, models, contradictions, and exploratory research gaps directly from your verified SQLite database.',
    },
    {
      icon: GitCompare,
      title: 'PRISMA Review & Experiment Tracker',
      description:
        'Screen candidate papers through structured inclusion criteria and track ML hyperparameters and benchmark results linked to primary literature.',
    },
    {
      icon: Lock,
      title: 'Multi-Tenant Isolation & Governance',
      description:
        'Server-enforced RBAC (USER and ADMIN roles), private workspace isolation, encrypted credentials, rate limiting, and immutable audit logs.',
    },
  ];

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-[#090d16] text-zinc-900 dark:text-zinc-100 flex flex-col">
      {/* Top Navigation */}
      <header className="h-16 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white/95 dark:bg-[#0c101a]/95 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-zinc-900 dark:bg-zinc-100 flex items-center justify-center text-white dark:text-zinc-950 font-mono text-xs font-bold">
              RI
            </div>
            <span className="text-sm font-semibold tracking-tight">Research Intelligence OS</span>
          </div>

          <nav className="hidden md:flex items-center space-x-6 text-xs font-medium text-zinc-600 dark:text-zinc-400">
            <a href="#capabilities" className="hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors">
              Capabilities
            </a>
            <a href="#workflow" className="hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors">
              Workflow
            </a>
            <a href="#security" className="hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors">
              Security & Rigor
            </a>
          </nav>

          <div className="flex items-center space-x-2.5">
            <Link
              href="/login"
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-colors"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1">
        <section className="max-w-5xl mx-auto px-4 sm:px-6 pt-16 pb-20 text-center space-y-6">
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0f1422] text-xs font-mono text-zinc-600 dark:text-zinc-300">
            <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>Evidence-Grounded Scientific Inquiry Operating System</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 leading-tight max-w-3xl mx-auto">
            Accelerate academic discovery without compromising scientific rigor.
          </h1>

          <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400 max-w-2xl mx-auto leading-relaxed">
            An end-to-end research intelligence SaaS for reading manuscripts, extracting structured empirical tables, verifying claims against exact page citations, detecting contradictions, and managing multi-paper literature reviews.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link
              href="/"
              className="w-full sm:w-auto px-6 py-3 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-semibold hover:opacity-90 transition flex items-center justify-center space-x-2"
            >
              <span>Open Research Workspace</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/register"
              className="w-full sm:w-auto px-6 py-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0f1422] text-zinc-800 dark:text-zinc-200 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-900 transition"
            >
              Create Researcher Account
            </Link>
          </div>
        </section>

        {/* Capabilities Grid */}
        <section id="capabilities" className="max-w-6xl mx-auto px-4 sm:px-6 py-14 border-t border-zinc-200/80 dark:border-zinc-800/80">
          <div className="mb-10 max-w-2xl">
            <p className="text-xs font-mono uppercase tracking-wider text-blue-600 dark:text-blue-400 font-semibold">
              Research Infrastructure
            </p>
            <h2 className="text-2xl font-bold tracking-tight mt-1">
              Every stage of scholarly synthesis in one unified platform
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {pillars.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="p-5 rounded-2xl bg-white dark:bg-[#0f1422] border border-zinc-200 dark:border-zinc-800 space-y-3"
                >
                  <div className="w-9 h-9 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-blue-600 dark:text-blue-400">
                    <Icon className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{item.title}</h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">{item.description}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 5-Stage Workflow */}
        <section id="workflow" className="max-w-6xl mx-auto px-4 sm:px-6 py-14 border-t border-zinc-200/80 dark:border-zinc-800/80">
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-4">
            {[
              { step: '01', name: 'Discover', desc: 'Crossref search, DOI lookup & transparent relevance signals' },
              { step: '02', name: 'Understand', desc: 'PDF parsing, 13-dimension analysis & reproducibility audits' },
              { step: '03', name: 'Investigate', desc: 'Evidence engine, claim verifier, contradictions & gaps' },
              { step: '04', name: 'Build', desc: 'Literature matrix, side-by-side comparison & ML experiments' },
              { step: '05', name: 'Synthesize', desc: 'Research notes, 7-style citations, PRISMA & Socratic inquiry' },
            ].map((s) => (
              <div
                key={s.step}
                className="p-4 rounded-xl bg-white dark:bg-[#0f1422] border border-zinc-200 dark:border-zinc-800 space-y-2"
              >
                <span className="text-[11px] font-mono font-bold text-blue-600 dark:text-blue-400">PHASE {s.step}</span>
                <h3 className="text-sm font-semibold">{s.name}</h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Epistemic Rigor & Security */}
        <section id="security" className="max-w-6xl mx-auto px-4 sm:px-6 py-14 border-t border-zinc-200/80 dark:border-zinc-800/80">
          <div className="rounded-2xl bg-white dark:bg-[#0f1422] border border-zinc-200 dark:border-zinc-800 p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="flex items-center space-x-2 text-xs font-mono uppercase text-emerald-600 dark:text-emerald-400 font-semibold">
                <Layers className="w-4 h-4" />
                <span>Epistemic Integrity Guarantee</span>
              </div>
              <h2 className="text-xl font-bold">Zero fabricated citations. Full document isolation.</h2>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                {[
                  'Strict per-user & per-project data isolation',
                  'Server-verified USER and ADMIN RBAC',
                  'Distinguishes verified text from AI suggestions',
                  'Works deterministically offline or with OpenAI/LLMs',
                ].map((pt) => (
                  <li key={pt} className="flex items-center space-x-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
            <Link
              href="/login"
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap transition"
            >
              Sign In to Workspace
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-200 dark:border-zinc-800 py-6 text-center text-xs text-zinc-500">
        Research Intelligence OS · Academic Inquiry, Evidence Verification & Knowledge Governance
      </footer>
    </div>
  );
}
