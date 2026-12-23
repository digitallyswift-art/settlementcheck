import VisualJourneyCard, {
  type BucketConnection,
  type JourneyStep,
} from '@/app/cockpit/components/VisualJourneyCard';
import {
  OUTREACH_WORKFLOW_STAGES,
  OUTREACH_WORKFLOW_HEADING,
  OUTREACH_WORKFLOW_SUBHEADING,
} from './stages';

export const metadata = { robots: { index: false, follow: false } };

const OUTREACH_JOURNEY_STEPS: JourneyStep[] = [
  {
    number: '1',
    title: 'Spot a postcode coverage gap',
    shortCue: 'Triggers only when verified demand exists in an uncovered UK area.',
    actor: 'Automatic',
    whatHappens:
      'Outreach listens for counts-only supply gap signals from Leads (or a panel firm leaving in CRM) so prospecting focuses strictly on postcodes where employees actually need a solicitor.',
    whyItProtectsYou:
      'Never spams random law firms and never sees employee names, emails, or personal details. Only real regional demand triggers prospecting.',
    realExample:
      'Leads flags 3 unmatched enquiries in Bristol (BS); Outreach prioritises Bristol employment law firms.',
    technicalNodes: 'Nodes 1 to 2 (Demand intake & prospect discovery)',
  },
  {
    number: '2',
    title: 'Verify SRA & PECR eligibility',
    shortCue: 'Checks SRA authorisation, corporate entity rules, and suppression lists.',
    actor: 'Automatic',
    whatHappens:
      'Every prospect firm is checked against SRA registration, England & Wales employment focus, PECR corporate-subscriber rules (no sole practitioners or partnerships), and your permanent opt-out list.',
    whyItProtectsYou:
      'Protects your brand reputation and UK PECR/GDPR compliance automatically before a single word is drafted.',
    realExample:
      'Skips a sole practitioner automatically under PECR rules and shortlists an SRA-authorised LLP with a dedicated settlement page.',
    technicalNodes: 'Nodes 3 to 4 (Eligibility gate & fit scoring)',
  },
  {
    number: '3',
    title: 'Draft a short, compliant email',
    shortCue: 'Writes a concise, factual invitation with zero invented volumes.',
    actor: 'AI + Safety rules',
    whatHappens:
      'Drafts a plain-spoken email referencing the postcode area (never stating an exact count under 3 and never sharing employee data), then runs brand and compliance checks.',
    whyItProtectsYou:
      'No pushy sales language, no fabricated numbers, and a clear opt-out link in every draft.',
    realExample:
      'Drafts a 5-sentence note inviting the firm to review settlement enquiries in BS via /for-solicitors/.',
    technicalNodes: 'Nodes 5 to 6 (Draft email & compliance check)',
  },
  {
    number: '4',
    title: 'Your approval to send',
    shortCue: 'Every email waits in Prospects until you review and approve it.',
    actor: 'You decide',
    highlight: true,
    whatHappens:
      'Approved emails only send if live sending is switched on (otherwise they stay safely queued). When a firm applies on /for-solicitors/, CRM takes over onboarding automatically.',
    whyItProtectsYou:
      'Dual safety lock: human approval on every prospect plus a master sending switch so nothing ever goes out accidentally.',
    realExample:
      'You approve the draft in Prospects; the firm applies via /for-solicitors/ and appears in CRM Panel Firms.',
    technicalNodes: 'Nodes 7 to 8 (Owner approval gate & send/apply handoff)',
    cta: { label: 'Open Prospects queue →', href: '/cockpit/outreach/' },
  },
];

const OUTREACH_CONNECTIONS: BucketConnection[] = [
  {
    direction: 'Receives from Leads',
    title: 'Regional supply gaps',
    detail: 'Counts-only postcode demand (zero personal data) shows where new panel firms are needed.',
    href: '/cockpit/leads/unmatched/',
  },
  {
    direction: 'Receives from CRM',
    title: 'Coverage pause & resume',
    detail: 'Automatically pauses prospecting in postcodes where you already have panel coverage.',
    href: '/cockpit/crm/territories/',
  },
  {
    direction: 'Sends to CRM',
    title: 'New panel applications',
    detail: 'When a prospect applies via /for-solicitors/, CRM starts compliance onboarding.',
    href: '/cockpit/crm/',
  },
];

export default function OutreachWorkflowPage() {
  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[#A64120]">
          Outreach · How It Works
        </span>
        <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#0B1F3A]">
          Outreach Workflow
        </h1>
        <p className="text-xs sm:text-sm text-[#475569]">
          How uncovered postcode demand turns into an SRA-checked, owner-approved invitation for UK employment law firms.
        </p>
      </header>

      <VisualJourneyCard
        heading="From postcode gap to panel application"
        scheduleNote="Owner approval + master send switch required"
        steps={OUTREACH_JOURNEY_STEPS}
        connections={OUTREACH_CONNECTIONS}
        technicalDiagram={{
          toggleLabel: `technical pipeline (${OUTREACH_WORKFLOW_STAGES.length} engineering nodes)`,
          heading: OUTREACH_WORKFLOW_HEADING,
          subheading: OUTREACH_WORKFLOW_SUBHEADING,
          stages: OUTREACH_WORKFLOW_STAGES,
        }}
      />
    </div>
  );
}
