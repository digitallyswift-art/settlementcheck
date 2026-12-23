/**
 * Outreach graph — prospect firm outreach pipeline (Phase 3).
 *
 * Nodes (plain-English stage spec):
 *   load_prospect       (code)   Load prospect + open leads.supply_gap + crm.coverage_changed handshakes for its areas.
 *   verify_sra_status   (code)   Reuse fetchSraRegisterStatus from the SRA practising watchdog.
 *   score_fit           (code)   Deterministic: area demand + practice areas + size.
 *   draft_message       (LLM)    Personalised initial or follow-up email. Facts only. No invented demand numbers.
 *   compliance_gate     (code)   sra-boundary-guard, cap-code-claims-guard, anti-ai-quality-guard + brand + EBIAP.
 *   human_approval      (interrupt) Owner approves, edits or rejects in /cockpit/outreach/prospects/[id]/.
 *   send_and_log        (code)   Server-side Resend, feature-flagged (OUTREACH_SEND_ENABLED). Writes outreach_messages.
 *   await_reply         (code)   Scheduled re-entry stub (cron re-fires graph for same prospect).
 *
 * Handshakes:
 *   consumes leads.supply_gap         (counts only, no employee PII)
 *   consumes crm.coverage_changed     (pause/resume areas)
 *   produces outreach.applied         (not here — produced by the solicitor_application webhook when a prospect applies)
 *
 * PII invariant: this graph never receives names, emails, phone numbers or free-text
 * case notes from Leads. Demand is always counts in a postcode area.
 */

import { END, START, StateGraph } from '@langchain/langgraph';
import {
  OutreachGraphState,
  type OutreachComplianceReport,
  type OutreachDraftMessage,
  type OutreachFitScore,
  type OutreachGraphStateType,
  type OutreachProspectRecord,
  type OutreachSendOutcome,
  type OutreachTraceEvent,
} from './state';
import { emitHandshake } from '@/lib/cockpit/handshakes';
import {
  auditRegulatoryAndAdversarialTraps,
  enforceSraRegulatoryBoundary,
  sanitizeAdvicePhrasing,
} from '../../guardrails/sra-boundary-guard';
import { auditClaimsAndSubstantiation } from '../../guardrails/cap-code-claims-guard';
import { AntiAiQualityGuard } from '../../guardrails/anti-ai-quality-guard';
import { fetchSraRegisterStatus } from '../../workers/sra-practising-watchdog-worker';

// Brand banned terms (keep in sync with .agents/rules/brand-standards.md §2.4).
const BRAND_BANNED_PHRASES = [
  "don't worry",
  'reach out',
  'touch base',
  'leverage',
  'essentially',
  'basically',
  'navigating the complexities',
  'tapestry',
  'delve',
  'please be advised',
  'going forward',
  "we're passionate about",
  'low-ball',
];

const BRAND_BANNED_US_WORDS = ['lawyer', 'attorney', 'layoff', 'severance package'];
const INVENTED_VOLUME_PATTERNS = [
  /\b\d{2,}\s+(employees?|clients?|enquiries?|cases?|leads?)\b/i,
  /\bthousands? of\b/i,
  /\bhundreds? of\b/i,
];

export interface OutreachGraphExecutionOutput {
  prospectId: string;
  stage: OutreachGraphStateType['terminalStage'];
  reason: string | null;
  fitScore: OutreachFitScore | null;
  complianceReport: OutreachComplianceReport | null;
  sendOutcome: OutreachSendOutcome | null;
  awaitingApproval: boolean;
  traceEvents: OutreachTraceEvent[];
}

type Workers = {
  loadProspect: (
    prospectId: string
  ) => Promise<{
    prospect: OutreachProspectRecord | null;
    demandSignals: OutreachGraphStateType['demandSignals'];
    coverageHoldAreas: string[];
  }>;
  checkSra: (sraNumber: string) => Promise<{
    status: 'unknown' | 'authorised' | 'lapsed' | 'intervened';
    detail?: string;
  }>;
  draftMessage: (
    prospect: OutreachProspectRecord,
    demandSignals: OutreachGraphStateType['demandSignals'],
    sequenceStep: 'initial' | 'follow_up_1' | 'follow_up_2'
  ) => Promise<OutreachDraftMessage>;
  sendEmail: (
    message: OutreachDraftMessage
  ) => Promise<{ sent: boolean; resendMessageId?: string; reason?: string }>;
};

function traceEvent(
  node: string,
  startedAtMs: number,
  status: OutreachTraceEvent['status'],
  detail?: string
): OutreachTraceEvent {
  return {
    node,
    durationMs: Date.now() - startedAtMs,
    status,
    detail,
    timestamp: new Date().toISOString(),
  };
}

function scoreFit(
  prospect: OutreachProspectRecord,
  demand: OutreachGraphStateType['demandSignals']
): OutreachFitScore {
  const demandByArea = new Map<string, number>();
  for (const d of demand) {
    demandByArea.set(d.postcodeArea, (demandByArea.get(d.postcodeArea) ?? 0) + d.count);
  }

  let areaDemandScore = 0;
  const rationale: string[] = [];
  for (const area of prospect.postcodeAreas) {
    const count = demandByArea.get(area) ?? 0;
    if (count > 0) {
      areaDemandScore += Math.min(40, count * 2);
      rationale.push(`${area}: ${count} unmatched leads in window`);
    }
  }
  areaDemandScore = Math.min(areaDemandScore, 40);

  const EMPLOYMENT_SIGNALS = ['employment', 'settlement', 'redundancy', 'tribunal', 'unfair dismissal'];
  const matchingPractice = prospect.practiceAreas.filter((area) =>
    EMPLOYMENT_SIGNALS.some((sig) => area.toLowerCase().includes(sig))
  );
  const practiceAreasScore = Math.min(40, matchingPractice.length * 15);
  if (matchingPractice.length > 0) {
    rationale.push(`Practice areas match: ${matchingPractice.join(', ')}`);
  }

  let sizeScore = 0;
  const size = (prospect.firmSize ?? '').toLowerCase();
  if (size.includes('sole') || size.includes('1')) sizeScore = 10;
  else if (size.includes('small') || size.includes('2-10')) sizeScore = 20;
  else if (size.includes('mid') || size.includes('11-50')) sizeScore = 15;
  else sizeScore = 5;
  if (sizeScore > 0) {
    rationale.push(`Firm size '${prospect.firmSize ?? 'unknown'}' scored ${sizeScore}/20`);
  }

  return {
    total: areaDemandScore + practiceAreasScore + sizeScore,
    areaDemand: areaDemandScore,
    practiceAreas: practiceAreasScore,
    size: sizeScore,
    rationale,
  };
}

function runComplianceGate(
  draft: OutreachDraftMessage,
  demandSignals: OutreachGraphStateType['demandSignals']
): OutreachComplianceReport {
  const text = `${draft.subject}\n\n${draft.body}`;

  const sraAudit = auditRegulatoryAndAdversarialTraps(text);
  const sraOk = sraAudit.isCompliant;

  const capAudit = auditClaimsAndSubstantiation(text);
  const capOk = capAudit.isCompliant;

  const burstiness = AntiAiQualityGuard.calculateBurstiness(draft.body);
  const antiAiFindings: string[] = [];
  if (/—/.test(text)) antiAiFindings.push('Em dash detected (banned by brand standard §2.1)');
  if (burstiness.score < 0.25) antiAiFindings.push(`Burstiness ${burstiness.score.toFixed(2)} below 0.25 threshold`);

  const brandFindings: string[] = [];
  const lower = text.toLowerCase();
  for (const phrase of BRAND_BANNED_PHRASES) {
    if (lower.includes(phrase)) brandFindings.push(`Banned phrase: "${phrase}"`);
  }
  for (const word of BRAND_BANNED_US_WORDS) {
    if (new RegExp(`\\b${word}\\b`, 'i').test(text)) brandFindings.push(`US/banned term: "${word}"`);
  }
  if (!/\b(unsubscribe|opt out|opt-out|stop receiving|reply (?:with )?stop|remove your firm)\b/i.test(text)) {
    brandFindings.push('Missing unsubscribe line');
  }

  const ebiapFindings: string[] = [];
  const allowedCounts = new Set(
    demandSignals.flatMap((d) => [String(d.count), `${d.count}`, `${d.count}+`])
  );
  for (const re of INVENTED_VOLUME_PATTERNS) {
    const match = text.match(re);
    if (match) {
      const matchedNumber = match[0].match(/\d+/)?.[0];
      if (!matchedNumber || !allowedCounts.has(matchedNumber)) {
        ebiapFindings.push(`Unverified volume claim: "${match[0]}"`);
      }
    }
  }

  const blockingReasons: string[] = [];
  if (!sraOk) blockingReasons.push(...sraAudit.violations.map((v) => `SRA: ${v.rule}`));
  if (!capOk) blockingReasons.push(...capAudit.violations.map((v) => `CAP: ${v.capCodeRule}`));
  if (antiAiFindings.length > 0) blockingReasons.push(...antiAiFindings.map((f) => `QUALITY: ${f}`));
  if (brandFindings.length > 0) blockingReasons.push(...brandFindings.map((f) => `BRAND: ${f}`));
  if (ebiapFindings.length > 0) blockingReasons.push(...ebiapFindings.map((f) => `EBIAP: ${f}`));

  return {
    status: blockingReasons.length === 0 ? 'PASS' : 'BLOCK',
    sraBoundary: { ok: sraOk, findings: sraAudit.violations.map((v) => v.rule) },
    capCode: { ok: capOk, findings: capAudit.violations.map((v) => v.capCodeRule) },
    antiAiQuality: { ok: antiAiFindings.length === 0, findings: antiAiFindings },
    brand: { ok: brandFindings.length === 0, findings: brandFindings },
    ebiap: { ok: ebiapFindings.length === 0, findings: ebiapFindings },
    blockingReasons,
  };
}

export function buildOutreachGraph(workers: Workers) {
  const g = new StateGraph(OutreachGraphState)
    .addNode('load_prospect', async (state: OutreachGraphStateType) => {
      const startedAt = Date.now();
      const loaded = await workers.loadProspect(state.prospectId);
      if (!loaded.prospect) {
        return {
          terminalStage: 'closed' as const,
          terminalReason: `prospect ${state.prospectId} not found`,
          traceEvents: [traceEvent('load_prospect', startedAt, 'FAILED', 'prospect not found')],
        };
      }
      const held = loaded.prospect.postcodeAreas.some((a) =>
        loaded.coverageHoldAreas.includes(a)
      );
      if (held) {
        return {
          prospect: loaded.prospect,
          demandSignals: loaded.demandSignals,
          coverageHoldAreas: loaded.coverageHoldAreas,
          terminalStage: 'closed' as const,
          terminalReason: 'crm.coverage_changed hold on all prospect areas',
          traceEvents: [traceEvent('load_prospect', startedAt, 'SUPPRESSED', 'coverage hold')],
        };
      }
      return {
        prospect: loaded.prospect,
        demandSignals: loaded.demandSignals,
        coverageHoldAreas: loaded.coverageHoldAreas,
        traceEvents: [traceEvent('load_prospect', startedAt, 'OK')],
      };
    })
    .addNode('verify_sra_status', async (state: OutreachGraphStateType) => {
      const startedAt = Date.now();
      if (!state.prospect) {
        return { traceEvents: [traceEvent('verify_sra_status', startedAt, 'FAILED', 'no prospect')] };
      }
      const check = await workers.checkSra(state.prospect.sraNumber);
      if (check.status === 'lapsed' || check.status === 'intervened') {
        return {
          sraStatus: check.status,
          sraDetail: check.detail ?? null,
          terminalStage: 'ineligible' as const,
          terminalReason: `SRA ${check.status}`,
          traceEvents: [traceEvent('verify_sra_status', startedAt, 'INELIGIBLE', check.status)],
        };
      }
      return {
        sraStatus: check.status,
        sraDetail: check.detail ?? null,
        traceEvents: [traceEvent('verify_sra_status', startedAt, 'OK', check.status)],
      };
    })
    .addNode('score_fit', (state: OutreachGraphStateType) => {
      const startedAt = Date.now();
      if (!state.prospect) {
        return { traceEvents: [traceEvent('score_fit', startedAt, 'FAILED', 'no prospect')] };
      }
      const fit = scoreFit(state.prospect, state.demandSignals);
      return {
        fitScore: fit,
        traceEvents: [traceEvent('score_fit', startedAt, 'OK', `total=${fit.total}`)],
      };
    })
    .addNode('draft_message', async (state: OutreachGraphStateType) => {
      const startedAt = Date.now();
      if (!state.prospect) {
        return { traceEvents: [traceEvent('draft_message', startedAt, 'FAILED', 'no prospect')] };
      }
      const raw = await workers.draftMessage(state.prospect, state.demandSignals, state.sequenceStep);
      const sanitizedBody = enforceSraRegulatoryBoundary(sanitizeAdvicePhrasing(raw.body)).sanitizedText;
      const sanitizedSubject = enforceSraRegulatoryBoundary(sanitizeAdvicePhrasing(raw.subject)).sanitizedText;
      return {
        draftMessage: { ...raw, body: sanitizedBody, subject: sanitizedSubject },
        traceEvents: [traceEvent('draft_message', startedAt, 'OK')],
      };
    })
    .addNode('compliance_gate', (state: OutreachGraphStateType) => {
      const startedAt = Date.now();
      if (!state.draftMessage) {
        return { traceEvents: [traceEvent('compliance_gate', startedAt, 'FAILED', 'no draft')] };
      }
      const report = runComplianceGate(state.draftMessage, state.demandSignals);
      if (report.status === 'BLOCK') {
        return {
          complianceReport: report,
          terminalStage: 'drafted' as const,
          terminalReason: `compliance BLOCK: ${report.blockingReasons.slice(0, 3).join('; ')}`,
          traceEvents: [
            traceEvent('compliance_gate', startedAt, 'BLOCKED', report.blockingReasons.join('; ')),
          ],
        };
      }
      return {
        complianceReport: report,
        traceEvents: [traceEvent('compliance_gate', startedAt, 'OK')],
      };
    })
    .addNode('human_approval', (state: OutreachGraphStateType) => {
      const startedAt = Date.now();
      // human_approval is an interrupt: the graph pauses here. The /cockpit/outreach/prospects/[id]/
      // page calls approveOutreachDraft() which resumes the graph with approvedBy/approvedAt set.
      if (!state.approvedBy) {
        return {
          awaitingApproval: true,
          terminalStage: 'awaiting_approval' as const,
          traceEvents: [traceEvent('human_approval', startedAt, 'SUPPRESSED', 'awaiting owner')],
        };
      }
      return {
        awaitingApproval: false,
        traceEvents: [
          traceEvent('human_approval', startedAt, 'OK', `approved by ${state.approvedBy}`),
        ],
      };
    })
    .addNode('send_and_log', async (state: OutreachGraphStateType) => {
      const startedAt = Date.now();
      const flag = process.env.OUTREACH_SEND_ENABLED ?? 'false';
      const flagOn = flag === 'true';
      if (!state.draftMessage || !state.prospect) {
        return { traceEvents: [traceEvent('send_and_log', startedAt, 'FAILED', 'no draft')] };
      }
      const finalMessage: OutreachDraftMessage = state.humanEditedBody
        ? { ...state.draftMessage, body: state.humanEditedBody }
        : state.draftMessage;

      if (!flagOn) {
        return {
          sendOutcome: {
            sent: false,
            reason: 'OUTREACH_SEND_ENABLED is not true',
            featureFlagState: flag,
          },
          terminalStage: 'approved' as const,
          terminalReason: 'feature flag off; message approved and logged without send',
          traceEvents: [traceEvent('send_and_log', startedAt, 'SUPPRESSED', 'flag off')],
        };
      }

      const outcome = await workers.sendEmail(finalMessage);
      return {
        sendOutcome: { ...outcome, featureFlagState: flag },
        terminalStage: outcome.sent ? ('sent' as const) : ('approved' as const),
        terminalReason: outcome.sent ? 'sent' : outcome.reason ?? 'send failed',
        traceEvents: [
          traceEvent('send_and_log', startedAt, outcome.sent ? 'OK' : 'FAILED', outcome.reason),
        ],
      };
    })
    .addNode('await_reply', (state: OutreachGraphStateType) => {
      const startedAt = Date.now();
      // await_reply is a re-entry point: the cron fires this graph again with a new sequenceStep.
      // The node itself is terminal for one run; the cron handles timing.
      return {
        terminalStage: (state.terminalStage ?? 'sent') as OutreachGraphStateType['terminalStage'],
        terminalReason: state.terminalReason ?? 'awaiting scheduled follow-up',
        traceEvents: [traceEvent('await_reply', startedAt, 'OK', 'scheduled re-entry')],
      };
    });

  g.addEdge(START, 'load_prospect' as never);
  g.addConditionalEdges('load_prospect' as never, (s) =>
    s.terminalStage ? END : 'verify_sra_status'
  );
  g.addConditionalEdges('verify_sra_status' as never, (s) =>
    s.terminalStage === 'ineligible' ? END : 'score_fit'
  );
  g.addEdge('score_fit' as never, 'draft_message' as never);
  g.addEdge('draft_message' as never, 'compliance_gate' as never);
  g.addConditionalEdges('compliance_gate' as never, (s) =>
    s.complianceReport?.status === 'BLOCK' ? END : 'human_approval'
  );
  g.addConditionalEdges('human_approval' as never, (s) =>
    s.awaitingApproval ? END : 'send_and_log'
  );
  g.addEdge('send_and_log' as never, 'await_reply' as never);
  g.addEdge('await_reply' as never, END);

  return g.compile();
}

/**
 * Default graph compiled with no-op workers, used by diagram + drift tooling only.
 * Production code calls buildOutreachGraph() with real workers from ./workers.ts.
 */
const defaultOutreachGraph = buildOutreachGraph({
  loadProspect: async () => ({ prospect: null, demandSignals: [], coverageHoldAreas: [] }),
  checkSra: async () => ({ status: 'unknown' as const }),
  draftMessage: async () => ({
    subject: '',
    body: '',
    fromIdentity: '',
    toAddress: '',
    unsubscribeLine: '',
    sequenceStep: 'initial' as const,
  }),
  sendEmail: async () => ({ sent: false, reason: 'default graph stub' }),
});

export async function getOutreachMermaidDiagram(): Promise<string> {
  const drawable = await defaultOutreachGraph.getGraphAsync();
  return drawable.drawMermaid();
}

export const OUTREACH_NODES = [
  'load_prospect',
  'verify_sra_status',
  'score_fit',
  'draft_message',
  'compliance_gate',
  'human_approval',
  'send_and_log',
  'await_reply',
] as const;

export type OutreachNodeId = (typeof OUTREACH_NODES)[number];

export async function emitOutreachAppliedHandshake(params: {
  prospectId: string;
  sraNumber: string;
  firmName: string;
  applicationId: string;
}): Promise<void> {
  await emitHandshake({
    kind: 'outreach.applied',
    payload: {
      prospectId: params.prospectId,
      sraNumber: params.sraNumber,
      firmName: params.firmName,
    },
    idempotencyKey: `outreach.applied:${params.applicationId}`,
  });
}
