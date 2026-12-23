import VisualWorkflowDiagram from '@/app/cockpit/components/VisualWorkflowDiagram';
import { SEO_WORKFLOW_STAGES, SEO_WORKFLOW_HEADING, SEO_WORKFLOW_SUBHEADING } from './stages';

export const metadata = { robots: { index: false, follow: false } };

export default function SeoWorkflowPage() {
  return (
    <div className="space-y-6">
      <header>
        <span className="font-mono text-[10px] font-bold uppercase tracking-eyebrow text-coral">
          SEO Segment · Workflow
        </span>
        <h1 className="font-serif text-2xl font-bold text-ink">SEO workflow</h1>
        <p className="text-xs sm:text-sm text-muted mt-0.5">
          How existing-page optimisations move from raw GSC data to a reviewable package.
        </p>
      </header>

      <section className="rounded-2xl bg-card border border-rule p-4 sm:p-5 space-y-3">
        <h2 className="font-serif text-lg font-bold text-ink">What this workflow does</h2>
        <dl className="space-y-3 text-xs sm:text-sm text-ink">
          <div>
            <dt className="font-semibold text-ink">What it does</dt>
            <dd className="text-muted mt-0.5">
              Reads live Google Search Console query and page data for existing guides, drafts calibrated
              title, meta and FAQ changes, runs them through a deterministic safety gate and an adversarial
              critic, and stages the result for human approval.
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-ink">Why it exists</dt>
            <dd className="text-muted mt-0.5">
              Keeps the striking-distance work on-brief: every change is grounded in live search data and
              checked against SERP budgets, brand voice and protected-route rules before a human ever sees it.
              Nothing ships without an approval.
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-ink">How it supports settlementcheck.co.uk</dt>
            <dd className="text-muted mt-0.5">
              Protects root-domain authority by preserving transactional calculator intent (AGENTS.md
              anti-decoupling law), keeps statutory figures sourced from lib/statutory-rates.ts, and surfaces
              gaps where a query has impressions but no matching guide page.
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-ink">What it hands to and receives from other segments</dt>
            <dd className="text-muted mt-0.5">
              Emits <code className="font-mono text-[11px]">seo.gap_topic</code> to Content when a query has
              demand and no page. Consumes <code className="font-mono text-[11px]">content.published</code>{' '}
              from Content to record a Day 0 GSC baseline on every new guide, and
              <code className="font-mono text-[11px]"> seo.page_commercial_value</code> from Leads to feed
              cohort priority with verified-lead counts.
            </dd>
          </div>
        </dl>
      </section>

      <VisualWorkflowDiagram
        heading={SEO_WORKFLOW_HEADING}
        subheading={SEO_WORKFLOW_SUBHEADING}
        stages={SEO_WORKFLOW_STAGES}
      />

      <section className="rounded-2xl bg-paper border border-rule p-4 text-xs text-muted">
        <p>
          The stage descriptions above are the single source of truth for both the diagram and{' '}
          <code className="font-mono text-[11px]">docs/cockpit/seo-workflow.md</code> (generated Mermaid).
          A unit test fails if a node in the compiled SEO graph has no matching stage description here.
        </p>
      </section>
    </div>
  );
}
