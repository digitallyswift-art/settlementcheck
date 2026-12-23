import VisualWorkflowDiagram from '@/app/cockpit/components/VisualWorkflowDiagram';
import {
  OUTREACH_WORKFLOW_STAGES,
  OUTREACH_WORKFLOW_HEADING,
  OUTREACH_WORKFLOW_SUBHEADING,
} from './stages';

export const metadata = { robots: { index: false, follow: false } };

export default function OutreachWorkflowPage() {
  return (
    <div className="space-y-6">
      <header>
        <span className="font-mono text-[10px] font-bold uppercase tracking-eyebrow text-coral">
          Outreach Segment · Workflow
        </span>
        <h1 className="font-serif text-2xl font-bold text-ink">Outreach workflow</h1>
        <p className="text-xs sm:text-sm text-muted mt-0.5">
          How a prospect firm moves from demand signal to a reviewed, approved outreach email.
        </p>
      </header>

      <section className="rounded-2xl bg-card border border-rule p-4 sm:p-5 space-y-3">
        <h2 className="font-serif text-lg font-bold text-ink">What this workflow does</h2>
        <dl className="space-y-3 text-xs sm:text-sm text-ink">
          <div>
            <dt className="font-semibold text-ink">What it does</dt>
            <dd className="text-muted mt-0.5">
              Progresses an SRA-regulated prospect firm from a demand signal (unmatched leads in an
              area, or a panel firm leaving) through a compliance-gated draft to an owner-approved
              outreach email. Sending is held behind a feature flag until the owner confirms.
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-ink">Why it exists</dt>
            <dd className="text-muted mt-0.5">
              Panel coverage is the supply side of the business. When Leads signals that verified
              enquiries in a postcode area have no matching panel firm, this workflow turns that
              signal into a short, compliant outreach email without inventing volumes and without
              revealing any employee PII.
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-ink">How it supports settlementcheck.co.uk</dt>
            <dd className="text-muted mt-0.5">
              Feeds <code>/for-solicitors/</code> applications. A prospect that submits the panel
              application form fires an outreach.applied handshake into CRM, where onboarding takes
              over. No public routes are touched by this workflow directly.
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-ink">Handshakes</dt>
            <dd className="text-muted mt-0.5">
              Consumes <code>leads.supply_gap</code> (counts only) and{' '}
              <code>crm.coverage_changed</code> (pause / resume areas). Produces{' '}
              <code>outreach.applied</code> when a prospect submits the panel application form.
            </dd>
          </div>
        </dl>
      </section>

      <VisualWorkflowDiagram
        heading={OUTREACH_WORKFLOW_HEADING}
        subheading={OUTREACH_WORKFLOW_SUBHEADING}
        stages={OUTREACH_WORKFLOW_STAGES}
      />
    </div>
  );
}
