import Link from 'next/link';
import VisualWorkflowDiagram from '@/app/cockpit/components/VisualWorkflowDiagram';
import { ChartLineIcon, CheckCircleIcon, ShieldIcon } from '@/app/cockpit/components/CockpitIcons';
import { SEO_WORKFLOW_STAGES, SEO_WORKFLOW_HEADING, SEO_WORKFLOW_SUBHEADING } from './stages';

export const metadata = { robots: { index: false, follow: false } };

export default function SeoWorkflowPage() {
  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[#A64120]">
          SEO · How It Works
        </span>
        <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#0B1F3A]">
          SEO Workflow
        </h1>
        <p className="text-xs sm:text-sm text-[#475569]">
          A plain-English map of how SettlementCheck finds Google opportunities, checks them for safety, and waits for your sign-off.
        </p>
      </header>

      {/* 3 Visual Pillars — Scannable at a glance (replaces 4-paragraph wall of text) */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-3.5" aria-label="SEO workflow overview">
        <div className="rounded-2xl bg-white border border-[#E5DFD3] p-5 space-y-2">
          <div className="w-8 h-8 rounded-xl bg-[#FDF2EE] border border-[#F3C4B5] text-[#A64120] flex items-center justify-center">
            <ChartLineIcon className="w-4 h-4" />
          </div>
          <h2 className="font-serif text-base font-bold text-[#0B1F3A]">1. Spots quick wins</h2>
          <p className="text-xs text-[#475569] leading-relaxed">
            Reads live Google Search Console data daily to find pages already close to page 1 where a clearer title or FAQ can lift clicks.
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-[#E5DFD3] p-5 space-y-2">
          <div className="w-8 h-8 rounded-xl bg-[#FDF2EE] border border-[#F3C4B5] text-[#A64120] flex items-center justify-center">
            <ShieldIcon className="w-4 h-4" />
          </div>
          <h2 className="font-serif text-base font-bold text-[#0B1F3A]">2. Safety checked first</h2>
          <p className="text-xs text-[#475569] leading-relaxed">
            Every suggestion is checked against UK statutory figures, Google title lengths, and your protected calculator pages before you see it.
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-[#E5DFD3] p-5 space-y-2">
          <div className="w-8 h-8 rounded-xl bg-[#FDF2EE] border border-[#F3C4B5] text-[#A64120] flex items-center justify-center">
            <CheckCircleIcon className="w-4 h-4" />
          </div>
          <h2 className="font-serif text-base font-bold text-[#0B1F3A]">3. You stay in control</h2>
          <p className="text-xs text-[#475569] leading-relaxed">
            Nothing publishes without your approval. Every approved change runs a 14-day trial with one-click undo if rankings dip.
          </p>
        </div>
      </section>

      {/* Interactive Step-by-Step Pipeline Diagram */}
      <VisualWorkflowDiagram
        heading={SEO_WORKFLOW_HEADING}
        subheading={SEO_WORKFLOW_SUBHEADING}
        stages={SEO_WORKFLOW_STAGES}
      />

      {/* Visual Connections to Other Buckets */}
      <section className="rounded-2xl bg-white border border-[#E5DFD3] p-5 space-y-3">
        <h2 className="font-serif text-base font-bold text-[#0B1F3A]">
          How SEO connects to the rest of your cockpit
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <Link
            href="/cockpit/content/queue/"
            className="rounded-xl bg-[#F7F4EE] hover:bg-[#EFEAE0] border border-[#E5DFD3] p-3.5 transition-colors block"
          >
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#A64120] block">
              Sends to Content
            </span>
            <strong className="text-[#0B1F3A] block mt-1">Missing guide topics</strong>
            <span className="text-[#475569] block mt-0.5">
              Searches with demand but no dedicated page go straight to your Topic Queue.
            </span>
          </Link>

          <Link
            href="/cockpit/content/published/"
            className="rounded-xl bg-[#F7F4EE] hover:bg-[#EFEAE0] border border-[#E5DFD3] p-3.5 transition-colors block"
          >
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#A64120] block">
              Receives from Content
            </span>
            <strong className="text-[#0B1F3A] block mt-1">Newly published guides</strong>
            <span className="text-[#475569] block mt-0.5">
              Starts Day 0 Google tracking automatically as soon as you approve a new guide.
            </span>
          </Link>

          <Link
            href="/cockpit/leads/"
            className="rounded-xl bg-[#F7F4EE] hover:bg-[#EFEAE0] border border-[#E5DFD3] p-3.5 transition-colors block"
          >
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#A64120] block">
              Receives from Leads
            </span>
            <strong className="text-[#0B1F3A] block mt-1">Commercial page value</strong>
            <span className="text-[#475569] block mt-0.5">
              Prioritises pages that generate verified employee enquiries over vanity traffic.
            </span>
          </Link>
        </div>
      </section>
    </div>
  );
}
