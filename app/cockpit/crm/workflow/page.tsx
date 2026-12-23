import VisualJourneyCard, {
  type BucketConnection,
  type JourneyStep,
} from '@/app/cockpit/components/VisualJourneyCard';
import type { VisualWorkflowStage } from '@/app/cockpit/components/VisualWorkflowDiagram';
import { CRM_WORKER_STAGES } from '@/lib/crm/workflow-stages';

export const metadata = { robots: { index: false, follow: false } };

const CRM_JOURNEY_STEPS: JourneyStep[] = [
  {
    number: '1',
    title: 'Receive verified enquiry',
    shortCue: 'Picks up newly verified employee leads and starts tracking their firm hold.',
    actor: 'Automatic',
    whatHappens:
      'When Leads confirms an OTP-verified enquiry, CRM records the active solicitor hold or offer and places it on your monitoring board.',
    whyItProtectsYou:
      'Zero manual spreadsheet entry. Every enquiry has a single, auditable timeline from verification to solicitor instruction.',
    realExample:
      'New verified enquiry in M1 arrives in CRM with a 4 working-hour hold assigned to your Manchester panel firm.',
    technicalNodes: 'Worker 1 (Lead intake & claim tracking)',
  },
  {
    number: '2',
    title: 'Watch hold & SLA timers',
    shortCue: 'Alerts you before a firm hold expires so no employee is left waiting.',
    actor: 'Automatic',
    whatHappens:
      'Background timers track UK working-hour holds and response SLAs. Any open hold or offer expiring within 24 hours surfaces straight onto your Action Inbox.',
    whyItProtectsYou:
      'Prevents leads going cold when a firm is slow to respond, giving you time to reassign or follow up before the employee drops off.',
    realExample:
      'A hold approaches expiry without firm confirmation and pops up as "1 open hold expiring in 24h" on your Inbox.',
    technicalNodes: 'Workers 2 to 3 (Expiry watchdog & SLA monitor)',
  },
  {
    number: '3',
    title: 'Track solicitor outcomes',
    shortCue: 'Records acceptance, client contact, instruction, and completion.',
    actor: 'You decide',
    highlight: true,
    whatHappens:
      'As panel firms accept, contact, or complete matters (or if you update a lead manually), CRM logs each milestone and keeps introduction fee records clean.',
    whyItProtectsYou:
      'Gives you complete visibility into which panel firms actually convert enquiries and respond fast, rather than guessing.',
    realExample:
      'Firm confirms client contact and instruction; CRM marks the lead Instructed and records the outcome.',
    technicalNodes: 'Workers 4 to 5 (Outcome ledger & firm compliance)',
    cta: { label: 'Open Panel Firms →', href: '/cockpit/crm/' },
  },
  {
    number: '4',
    title: 'Keep postcode coverage fresh',
    shortCue: 'Notifies Outreach automatically when a firm joins, pauses, or leaves an area.',
    actor: 'Automatic',
    whatHappens:
      'Whenever you approve a new panel firm or pause an existing firm in a postcode area, CRM updates your territory map and tells Outreach whether that area still needs prospecting.',
    whyItProtectsYou:
      'Stops Outreach emailing firms in postcodes you already have covered, and automatically restarts prospecting if coverage drops.',
    realExample:
      'You onboard a Leeds firm; CRM marks LS as Covered and signals Outreach to pause Leeds prospecting.',
    technicalNodes: 'Workers 6 to 7 (Coverage updater & handshake emitter)',
  },
];

const CRM_CONNECTIONS: BucketConnection[] = [
  {
    direction: 'Receives from Leads',
    title: 'Verified employee enquiries',
    detail: 'Every verified enquiry enters CRM automatically for hold and outcome tracking.',
    href: '/cockpit/leads/',
  },
  {
    direction: 'Receives from Outreach',
    title: 'New solicitor panel applications',
    detail: 'Prospect firms that apply via /for-solicitors/ arrive ready for SRA compliance onboarding.',
    href: '/cockpit/outreach/',
  },
  {
    direction: 'Sends to Outreach',
    title: 'Postcode coverage changes',
    detail: 'Pauses or resumes regional prospecting automatically when your panel coverage shifts.',
    href: '/cockpit/crm/territories/',
  },
];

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
    <div className="space-y-6">
      <header className="space-y-1">
        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[#A64120]">
          CRM · How It Works
        </span>
        <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#0B1F3A]">
          CRM Workflow
        </h1>
        <p className="text-xs sm:text-sm text-[#475569]">
          How SettlementCheck manages panel solicitor firms, working-hour holds, SLAs, and postcode coverage.
        </p>
      </header>

      <VisualJourneyCard
        heading="From verified enquiry to solicitor outcome"
        scheduleNote="100% deterministic code · zero AI calls"
        steps={CRM_JOURNEY_STEPS}
        connections={CRM_CONNECTIONS}
        technicalDiagram={{
          toggleLabel: `technical pipeline (${stages.length} deterministic workers)`,
          heading: 'CRM worker set',
          subheading: 'Panel firm lifecycle, SLA watchdogs, and coverage handoffs.',
          stages,
        }}
      />
    </div>
  );
}
