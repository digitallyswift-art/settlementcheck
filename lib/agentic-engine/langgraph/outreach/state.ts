/**
 * Outreach graph state. Owns prospect firm progression from load to send/await_reply.
 *
 * PII invariant: this graph receives demand counts via leads.supply_gap handshakes,
 * never the underlying employee records. It handles only public business contact
 * details for prospect firms (SRA-registered partners / sole practitioners).
 */

import { Annotation } from '@langchain/langgraph';

export type OutreachStage =
  | 'new'
  | 'researching'
  | 'ineligible'
  | 'drafted'
  | 'awaiting_approval'
  | 'approved'
  | 'sent'
  | 'replied'
  | 'followed_up'
  | 'applied'
  | 'closed';

export interface OutreachProspectRecord {
  id: string;
  sraNumber: string;
  firmName: string;
  tradingName?: string | null;
  websiteUrl?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  postcodeAreas: string[];
  practiceAreas: string[];
  firmSize?: string | null;
  stage: OutreachStage;
  source?: string | null;
}

export interface OutreachDemandSignal {
  postcodeArea: string;
  caseType?: string;
  count: number;
  windowStart: string;
  windowEnd: string;
}

export interface OutreachFitScore {
  total: number;
  areaDemand: number;
  practiceAreas: number;
  size: number;
  rationale: string[];
}

export interface OutreachComplianceReport {
  status: 'PASS' | 'BLOCK';
  sraBoundary: { ok: boolean; findings: string[] };
  capCode: { ok: boolean; findings: string[] };
  antiAiQuality: { ok: boolean; findings: string[] };
  brand: { ok: boolean; findings: string[] };
  ebiap: { ok: boolean; findings: string[] };
  blockingReasons: string[];
}

export interface OutreachDraftMessage {
  subject: string;
  body: string;
  fromIdentity: string;
  toAddress: string;
  unsubscribeLine: string;
  sequenceStep: 'initial' | 'follow_up_1' | 'follow_up_2';
}

export interface OutreachTraceEvent {
  node: string;
  durationMs: number;
  status: 'OK' | 'BLOCKED' | 'INELIGIBLE' | 'SUPPRESSED' | 'FAILED';
  detail?: string;
  timestamp: string;
}

export interface OutreachSendOutcome {
  sent: boolean;
  reason?: string;
  messageId?: string;
  resendMessageId?: string;
  featureFlagState: string;
}

export const OutreachGraphState = Annotation.Root({
  prospectId: Annotation<string>(),
  sequenceStep: Annotation<'initial' | 'follow_up_1' | 'follow_up_2'>({
    reducer: (_, right) => right,
    default: () => 'initial',
  }),

  prospect: Annotation<OutreachProspectRecord | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),
  demandSignals: Annotation<OutreachDemandSignal[]>({
    reducer: (_, right) => right,
    default: () => [],
  }),
  coverageHoldAreas: Annotation<string[]>({
    reducer: (_, right) => right,
    default: () => [],
  }),

  sraStatus: Annotation<'unknown' | 'authorised' | 'lapsed' | 'intervened'>({
    reducer: (_, right) => right,
    default: () => 'unknown',
  }),
  sraDetail: Annotation<string | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),

  fitScore: Annotation<OutreachFitScore | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),

  draftMessage: Annotation<OutreachDraftMessage | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),
  complianceReport: Annotation<OutreachComplianceReport | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),

  awaitingApproval: Annotation<boolean>({
    reducer: (_, right) => right,
    default: () => false,
  }),
  approvedBy: Annotation<string | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),
  approvedAt: Annotation<string | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),
  humanEditedBody: Annotation<string | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),

  sendOutcome: Annotation<OutreachSendOutcome | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),

  terminalStage: Annotation<OutreachStage | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),
  terminalReason: Annotation<string | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),

  traceEvents: Annotation<OutreachTraceEvent[]>({
    reducer: (left, right) => [...left, ...right],
    default: () => [],
  }),
});

export type OutreachGraphStateType = typeof OutreachGraphState.State;
