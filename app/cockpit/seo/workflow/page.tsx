import Link from 'next/link';
import SeoJourneyClient from './SeoJourneyClient';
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
          A simple 4-step journey showing how SettlementCheck spots Google opportunities, checks them for safety, and waits for your approval.
        </p>
      </header>

      <SeoJourneyClient
        technicalHeading={SEO_WORKFLOW_HEADING}
        technicalSubheading={SEO_WORKFLOW_SUBHEADING}
        technicalStages={SEO_WORKFLOW_STAGES}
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
