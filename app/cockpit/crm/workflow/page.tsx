import VisualWorkflowDiagram, {
  type VisualWorkflowStage,
} from '@/app/cockpit/components/VisualWorkflowDiagram';
import { CRM_WORKER_STAGES } from '@/lib/crm/workflow-stages';

export const metadata = { robots: { index: false, follow: false } };

export default function CrmWorkflowPage() {
  const stages: VisualWorkflowStage[] = CRM_WORKER_STAGES.map((s) => ({
    id: s.id,
    stepNumber: s.stepNumber,
    title: s.title,
    subtitle: s.subtitle,
    kind: 'code',
    reads: s.reads,
    writes: s.writes,
    handsOffTo: s.handsOffTo,
    plainEnglish: s.plainEnglish,
    badgeText:
      s.produces.length > 0
        ? `Emits ${s.produces.join(', ')}`
        : s.consumes.length > 0
          ? `Consumes ${s.consumes.join(', ')}`
          : undefined,
  }));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-serif text-2xl font-bold text-ink leading-h2">CRM worker set</h1>
        <p className="mt-1 text-body-sm text-muted">
          Five deterministic workers. No LangGraph, no model calls. Each runs on its own cron or
          in response to a handshake.
        </p>
      </div>
      <VisualWorkflowDiagram
        heading="CRM workers"
        subheading="Deterministic: panel firm lifecycle, SLA, coverage. Hand-authored stages; drift test keeps this diagram honest."
        stages={stages}
      />
      <section className="rounded-lg border border-rule bg-card p-4 sm:p-5">
        <h2 className="font-serif text-lg font-bold text-ink">Handshakes</h2>
        <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold text-ink-2">Consumed from other segments</dt>
            <dd className="text-body-sm text-ink">leads.verified, outreach.applied</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-ink-2">Produced to other segments</dt>
            <dd className="text-body-sm text-ink">crm.claim_outcome, crm.coverage_changed</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
