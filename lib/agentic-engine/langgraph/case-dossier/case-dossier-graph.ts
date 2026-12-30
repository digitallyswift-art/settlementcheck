/**
 * Graph 4 — Case Dossier StateGraph (Stateless, Deterministic, Fault-Tolerant)
 *
 * Topology:
 *   START
 *     ├─► triage_statutory          (critical: never fabricates £0 on failure)
 *     ├─► detect_captive_threat     (isolated: safe degraded fallback)
 *     ├─► audit_contract_clauses    (isolated: safe degraded fallback)
 *     └─► compute_market_benchmark  (isolated: safe degraded fallback)
 *            │ (fan-in)
 *            ▼
 *     compile_and_lock_territory
 *            │
 *            ▼
 *     sra_compliance_gate           (mandatory SRA boundary sanitization)
 *            │
 *            ├─► emit_supply_gap     (only when no panel firm matched; counts-only payload)
 *            │       │
 *            ▼       ▼
 *     emit_verified_handshake       (always; one leads.verified per lead)
 *            │
 *            ▼
 *           END
 */

import { END, START, StateGraph } from '@langchain/langgraph';
import { emitHandshake } from '@/lib/cockpit/handshakes';
import { toPostcodeArea, UNKNOWN_POSTCODE_AREA } from '@/lib/postcodes';
import {
  enforceSraRegulatoryBoundary,
  sanitizeAdvicePhrasing,
} from '../../guardrails/sra-boundary-guard';
import type {
  CaptiveThreatReport,
  ContractClauseAuditReport,
  EmployeeMatterContext,
  MarketBenchmarkReport,
  SolicitorPreFlightDossier,
  StatutoryFloorReport,
} from '../../types';
import { benchmarkWorker } from '../../workers/benchmark-worker';
import { captiveThreatWorker } from '../../workers/captive-threat-worker';
import { clauseRiskWorker } from '../../workers/clause-risk-worker';
import { crmDispatchWorker, type CrmDispatchInput } from '../../workers/crm-dispatch-worker';
import { triageWorker } from '../../workers/triage-worker';
import {
  CaseDossierGraphState,
  type CaseDossierGraphStateType,
  type CaseDossierTraceEvent,
} from './state';

export interface CaseDossierWorkerOverrides {
  triage?: (ctx: EmployeeMatterContext) => Promise<StatutoryFloorReport>;
  captiveThreat?: (ctx: EmployeeMatterContext) => Promise<CaptiveThreatReport>;
  clauseRisk?: (ctx: EmployeeMatterContext) => Promise<ContractClauseAuditReport>;
  benchmark?: (ctx: EmployeeMatterContext) => Promise<MarketBenchmarkReport>;
  crmDispatch?: (
    input: CrmDispatchInput,
    ctx: EmployeeMatterContext
  ) => Promise<SolicitorPreFlightDossier>;
}

export interface CaseDossierExecutionOutput {
  dossier: SolicitorPreFlightDossier;
  degradedWorkers: string[];
  sraSanitizedCount: number;
  traceEvents: CaseDossierTraceEvent[];
}

function buildDegradedThreatReport(): CaptiveThreatReport {
  return {
    hasCaptiveSteering: false,
    severity: 'none',
    counterNoticeRequired: false,
    legalGrounds: [],
  };
}

function buildDegradedClauseReport(): ContractClauseAuditReport {
  return {
    clausesAuditedCount: 0,
    s203ChecklistStatus: {
      inWriting: false,
      relatesToParticularProceedings: false,
      relevantIndependentAdviserIdentified: false,
      adviserInsuranceInForce: false,
      adviserConditionsStated: false,
    },
    redFlags: [],
    draftS203CertificateReady: false,
  };
}

function buildDegradedBenchmarkReport(context: EmployeeMatterContext): MarketBenchmarkReport {
  const offer = Number.isFinite(context.employerOffer) ? context.employerOffer : 0;
  return {
    sampleSize: 0,
    medianSettlementMultiplier: 0,
    upperQuartileMultiplier: 0,
    typicalSettlementRange: {
      low: offer,
      high: offer,
      uncapped: Boolean(context.isDiscrimination),
    },
    recommendedCounterOffer: {
      targetExGratia: offer,
      targetTotalPayout: offer,
      recommendedLegalFeeContribution: context.employerOfferedLegalFee ?? 500,
    },
    tacticalNegotiationPoints: [
      'Market benchmark worker degraded during pre-flight; solicitor to verify market comparators directly during initial consultation.',
    ],
  };
}

function skippedEmitTrace(node: 'emit_verified_handshake' | 'emit_supply_gap', startedAt: number) {
  return {
    node,
    durationMs: Date.now() - startedAt,
    status: 'OK' as const,
    detail: 'skipped: test, demo or read-only run',
    timestamp: new Date().toISOString(),
  };
}

/**
 * Compiles Graph 4 (`CaseDossierGraphState`) WITHOUT any checkpointer.
 * Keeping Graph 4 stateless avoids UK GDPR Article 9 data duplication and keeps
 * live lead-submission latency sub-100ms.
 */
export function buildCaseDossierGraph(overrides: CaseDossierWorkerOverrides = {}) {
  const runTriage = overrides.triage ?? ((ctx) => triageWorker.execute(ctx, ctx));
  const runThreat = overrides.captiveThreat ?? ((ctx) => captiveThreatWorker.execute(ctx, ctx));
  const runClause = overrides.clauseRisk ?? ((ctx) => clauseRiskWorker.execute(ctx, ctx));
  const runBenchmark = overrides.benchmark ?? ((ctx) => benchmarkWorker.execute(ctx, ctx));
  const runCrmDispatch =
    overrides.crmDispatch ?? ((input, ctx) => crmDispatchWorker.execute(input, ctx));

  async function triageStatutoryNode(
    state: CaseDossierGraphStateType
  ): Promise<Partial<CaseDossierGraphStateType>> {
    const startedAt = Date.now();
    try {
      const report = await runTriage(state.context);
      return {
        statutoryReport: report,
        statutoryError: null,
        traceEvents: [
          {
            node: 'triage_statutory',
            durationMs: Date.now() - startedAt,
            status: 'OK',
            detail: `statutoryMinimumTotal=£${report.statutoryMinimumTotal}, deficit=${report.isOfferBelowStatutoryMinimum}`,
            timestamp: new Date().toISOString(),
          },
        ],
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      // NEVER fabricate £0 statutory minimum on error
      return {
        statutoryReport: null,
        statutoryError: msg,
        degradedWorkers: ['triage_statutory'],
        traceEvents: [
          {
            node: 'triage_statutory',
            durationMs: Date.now() - startedAt,
            status: 'FAILED',
            detail: `Statutory triage failed (fail-closed, zero £0 fabrication): ${msg}`,
            timestamp: new Date().toISOString(),
          },
        ],
      };
    }
  }

  async function detectCaptiveThreatNode(
    state: CaseDossierGraphStateType
  ): Promise<Partial<CaseDossierGraphStateType>> {
    const startedAt = Date.now();
    try {
      const report = await runThreat(state.context);
      return {
        threatReport: report,
        traceEvents: [
          {
            node: 'detect_captive_threat',
            durationMs: Date.now() - startedAt,
            status: 'OK',
            detail: `severity=${report.severity}`,
            timestamp: new Date().toISOString(),
          },
        ],
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        threatReport: buildDegradedThreatReport(),
        degradedWorkers: ['detect_captive_threat'],
        traceEvents: [
          {
            node: 'detect_captive_threat',
            durationMs: Date.now() - startedAt,
            status: 'DEGRADED',
            detail: `Fallback applied: ${msg}`,
            timestamp: new Date().toISOString(),
          },
        ],
      };
    }
  }

  async function auditContractClausesNode(
    state: CaseDossierGraphStateType
  ): Promise<Partial<CaseDossierGraphStateType>> {
    const startedAt = Date.now();
    try {
      const report = await runClause(state.context);
      return {
        clauseReport: report,
        traceEvents: [
          {
            node: 'audit_contract_clauses',
            durationMs: Date.now() - startedAt,
            status: 'OK',
            detail: `redFlags=${report.redFlags.length}`,
            timestamp: new Date().toISOString(),
          },
        ],
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        clauseReport: buildDegradedClauseReport(),
        degradedWorkers: ['audit_contract_clauses'],
        traceEvents: [
          {
            node: 'audit_contract_clauses',
            durationMs: Date.now() - startedAt,
            status: 'DEGRADED',
            detail: `Fallback applied: ${msg}`,
            timestamp: new Date().toISOString(),
          },
        ],
      };
    }
  }

  async function computeMarketBenchmarkNode(
    state: CaseDossierGraphStateType
  ): Promise<Partial<CaseDossierGraphStateType>> {
    const startedAt = Date.now();
    try {
      const report = await runBenchmark(state.context);
      return {
        benchmarkReport: report,
        traceEvents: [
          {
            node: 'compute_market_benchmark',
            durationMs: Date.now() - startedAt,
            status: 'OK',
            detail: `targetTotalPayout=£${report.recommendedCounterOffer.targetTotalPayout}`,
            timestamp: new Date().toISOString(),
          },
        ],
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        benchmarkReport: buildDegradedBenchmarkReport(state.context),
        degradedWorkers: ['compute_market_benchmark'],
        traceEvents: [
          {
            node: 'compute_market_benchmark',
            durationMs: Date.now() - startedAt,
            status: 'DEGRADED',
            detail: `Fallback applied: ${msg}`,
            timestamp: new Date().toISOString(),
          },
        ],
      };
    }
  }

  async function compileAndLockTerritoryNode(
    state: CaseDossierGraphStateType
  ): Promise<Partial<CaseDossierGraphStateType>> {
    const startedAt = Date.now();
    if (!state.statutoryReport) {
      throw new Error(
        `Graph 4 fail-closed: statutory triage unavailable (${state.statutoryError || 'unknown error'})`
      );
    }

    const rawDossier = await runCrmDispatch(
      {
        dossierId: state.dossierId,
        statutory: state.statutoryReport,
        threat: state.threatReport ?? buildDegradedThreatReport(),
        clauseRisk: state.clauseReport ?? buildDegradedClauseReport(),
        benchmark: state.benchmarkReport ?? buildDegradedBenchmarkReport(state.context),
      },
      state.context
    );

    return {
      rawDossier,
      traceEvents: [
        {
          node: 'compile_and_lock_territory',
          durationMs: Date.now() - startedAt,
          status: state.degradedWorkers.length > 0 ? 'DEGRADED' : 'OK',
          detail: `verdict=${rawDossier.matterSummary.strategicVerdict}, degraded=${state.degradedWorkers.length}`,
          timestamp: new Date().toISOString(),
        },
      ],
    };
  }

  async function sraComplianceGateNode(
    state: CaseDossierGraphStateType
  ): Promise<Partial<CaseDossierGraphStateType>> {
    const startedAt = Date.now();
    if (!state.rawDossier) {
      throw new Error('Graph 4 sra_compliance_gate received null rawDossier.');
    }

    const dossier: SolicitorPreFlightDossier = structuredClone(state.rawDossier);
    let sanitizedCount = 0;

    if (dossier.threatAssessment.counterNoticeDraft) {
      const checked = enforceSraRegulatoryBoundary(dossier.threatAssessment.counterNoticeDraft);
      if (checked.isModified || checked.sanitizedText !== dossier.threatAssessment.counterNoticeDraft) {
        sanitizedCount += 1;
      }
      dossier.threatAssessment.counterNoticeDraft = checked.sanitizedText;
    }

    if (dossier.threatAssessment.legalGrounds?.length) {
      dossier.threatAssessment.legalGrounds = dossier.threatAssessment.legalGrounds.map((g) => {
        const clean = sanitizeAdvicePhrasing(g);
        if (clean !== g) sanitizedCount += 1;
        return clean;
      });
    }

    if (dossier.marketNegotiationBrief.tacticalNegotiationPoints?.length) {
      dossier.marketNegotiationBrief.tacticalNegotiationPoints =
        dossier.marketNegotiationBrief.tacticalNegotiationPoints.map((pt) => {
          const clean = sanitizeAdvicePhrasing(pt);
          if (clean !== pt) sanitizedCount += 1;
          return clean;
        });
    }

    if (dossier.contractAudit.redFlags?.length) {
      dossier.contractAudit.redFlags = dossier.contractAudit.redFlags.map((flag) => {
        const cleanIssue = sanitizeAdvicePhrasing(flag.issueDescription);
        const cleanAmend = sanitizeAdvicePhrasing(flag.recommendedAmendment);
        if (cleanIssue !== flag.issueDescription) sanitizedCount += 1;
        if (cleanAmend !== flag.recommendedAmendment) sanitizedCount += 1;
        return {
          ...flag,
          issueDescription: cleanIssue,
          recommendedAmendment: cleanAmend,
        };
      });
    }

    return {
      finalDossier: dossier,
      sraSanitizedCount: sanitizedCount,
      traceEvents: [
        {
          node: 'sra_compliance_gate',
          durationMs: Date.now() - startedAt,
          status: 'OK',
          detail: `sraSanitizedCount=${sanitizedCount}`,
          timestamp: new Date().toISOString(),
        },
      ],
    };
  }

  /**
   * Terminal emit node — leads.verified (Leads → CRM).
   *
   * Fires for every lead that reaches sra_compliance_gate (OTP-verified lead
   * with a complete dossier). Idempotency key is `leads.verified:${leadId}`,
   * so re-invoking the graph for the same lead is a no-op in the outbox.
   *
   * Payload is counts-and-codes only: lead id, outward postcode code, case
   * type. No name, email, phone or free text (PII hard rule, inventory §9).
   */
  async function emitVerifiedHandshakeNode(
    state: CaseDossierGraphStateType
  ): Promise<Partial<CaseDossierGraphStateType>> {
    const startedAt = Date.now();
    // Test, demo, unsaved and read-only runs must not create work for the CRM.
    if (state.context.skipLockInsert) {
      return { traceEvents: [skippedEmitTrace('emit_verified_handshake', startedAt)] };
    }
    const leadId = state.context.leadId || state.dossierId;
    const postcodeArea = toPostcodeArea(state.context.postcode);
    const caseType = state.context.disputeReason || 'other';

    try {
      const result = await emitHandshake({
        kind: 'leads.verified',
        payload: { leadId, postcodeArea, caseType },
        idempotencyKey: `leads.verified:${leadId}`,
      });
      return {
        traceEvents: [
          {
            node: 'emit_verified_handshake',
            durationMs: Date.now() - startedAt,
            status: result.ok && postcodeArea !== UNKNOWN_POSTCODE_AREA ? 'OK' : 'DEGRADED',
            detail: result.ok && result.retired
              ? 'skipped: introductions are closed'
              : result.ok
              ? `duplicate=${result.duplicate}, postcodeArea=${postcodeArea}, caseType=${caseType}${
                  postcodeArea === UNKNOWN_POSTCODE_AREA ? ', needs_manual_review=postcode_missing' : ''
                }`
              : `validation_failed: ${result.error}`,
            timestamp: new Date().toISOString(),
          },
        ],
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[case-dossier] emit_verified_handshake failed (non-fatal to dossier):', msg);
      return {
        traceEvents: [
          {
            node: 'emit_verified_handshake',
            durationMs: Date.now() - startedAt,
            status: 'DEGRADED',
            detail: `emit_failed: ${msg}`,
            timestamp: new Date().toISOString(),
          },
        ],
      };
    }
  }

  /**
   * Terminal emit node — leads.supply_gap (Leads → Outreach).
   *
   * Fires when the compiled dossier has no matched panel firm (no firm in
   * area, nationwide-offer or truly unmatched). Payload is COUNTS ONLY:
   * postcode area, case type, count=1 for this live emit, window dates for
   * the day it was recorded. Never includes a lead id, name, email or phone.
   *
   * Idempotency key is `leads.supply_gap:${postcodeArea}:${caseType}:${windowEnd}`,
   * so multiple leads in the same area + case type + day collapse to one
   * outbox row. That matches the aggregation pattern the no-match-followup
   * cron uses for stale unmatched leads, so Outreach sees a single demand
   * signal per segment × day rather than per lead.
   *
   * Hard rule (§9): Outreach receives no employee PII.
   */
  async function emitSupplyGapNode(
    state: CaseDossierGraphStateType
  ): Promise<Partial<CaseDossierGraphStateType>> {
    const startedAt = Date.now();
    if (state.context.skipLockInsert) {
      return { traceEvents: [skippedEmitTrace('emit_supply_gap', startedAt)] };
    }
    const postcodeArea = toPostcodeArea(state.context.postcode);
    const caseType = state.context.disputeReason || 'other';
    const now = new Date();
    const windowEnd = now.toISOString().slice(0, 10); // YYYY-MM-DD
    const windowStart = windowEnd;

    try {
      const result = await emitHandshake({
        kind: 'leads.supply_gap',
        payload: {
          postcodeArea,
          caseType,
          count: 1,
          windowStart,
          windowEnd,
        },
        idempotencyKey: `leads.supply_gap:${postcodeArea}:${caseType}:${windowEnd}`,
      });
      return {
        traceEvents: [
          {
            node: 'emit_supply_gap',
            durationMs: Date.now() - startedAt,
            status: result.ok ? 'OK' : 'DEGRADED',
            detail: result.ok && result.retired
              ? 'skipped: introductions are closed'
              : result.ok
              ? `duplicate=${result.duplicate}, postcodeArea=${postcodeArea}, caseType=${caseType}`
              : `validation_failed: ${result.error}`,
            timestamp: new Date().toISOString(),
          },
        ],
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[case-dossier] emit_supply_gap failed (non-fatal to dossier):', msg);
      return {
        traceEvents: [
          {
            node: 'emit_supply_gap',
            durationMs: Date.now() - startedAt,
            status: 'DEGRADED',
            detail: `emit_failed: ${msg}`,
            timestamp: new Date().toISOString(),
          },
        ],
      };
    }
  }

  /**
   * Route selector after sra_compliance_gate. Both branches always run
   * `emit_verified_handshake` (every OTP-verified lead is a demand signal the
   * CRM must know about). Leads with no matched firm also run
   * `emit_supply_gap`, so Outreach gets a counts-only demand signal per area.
   */
  function routeAfterSraGate(
    state: CaseDossierGraphStateType
  ): 'emit_verified_handshake' | 'emit_both' {
    const matched = state.finalDossier?.territorialRouting?.matchedFirmId;
    return matched ? 'emit_verified_handshake' : 'emit_both';
  }

  return new StateGraph(CaseDossierGraphState)
    .addNode('triage_statutory', triageStatutoryNode)
    .addNode('detect_captive_threat', detectCaptiveThreatNode)
    .addNode('audit_contract_clauses', auditContractClausesNode)
    .addNode('compute_market_benchmark', computeMarketBenchmarkNode)
    .addNode('compile_and_lock_territory', compileAndLockTerritoryNode)
    .addNode('sra_compliance_gate', sraComplianceGateNode)
    .addNode('emit_verified_handshake', emitVerifiedHandshakeNode)
    .addNode('emit_supply_gap', emitSupplyGapNode)
    .addEdge(START, 'triage_statutory')
    .addEdge(START, 'detect_captive_threat')
    .addEdge(START, 'audit_contract_clauses')
    .addEdge(START, 'compute_market_benchmark')
    .addEdge(
      [
        'triage_statutory',
        'detect_captive_threat',
        'audit_contract_clauses',
        'compute_market_benchmark',
      ],
      'compile_and_lock_territory'
    )
    .addEdge('compile_and_lock_territory', 'sra_compliance_gate')
    .addConditionalEdges('sra_compliance_gate', routeAfterSraGate, {
      emit_verified_handshake: 'emit_verified_handshake',
      emit_both: 'emit_supply_gap',
    })
    .addEdge('emit_supply_gap', 'emit_verified_handshake')
    .addEdge('emit_verified_handshake', END)
    .compile();
}

const defaultCaseDossierGraph = buildCaseDossierGraph();

export async function executeCaseDossierGraph(
  context: EmployeeMatterContext,
  overrides?: CaseDossierWorkerOverrides
): Promise<CaseDossierExecutionOutput> {
  const dossierId =
    context.matterId || `dossier_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const graph = overrides ? buildCaseDossierGraph(overrides) : defaultCaseDossierGraph;
  const finalState = await graph.invoke({ dossierId, context });

  if (!finalState.finalDossier) {
    throw new Error('Graph 4 completed without producing a finalDossier.');
  }

  return {
    dossier: finalState.finalDossier,
    degradedWorkers: finalState.degradedWorkers,
    sraSanitizedCount: finalState.sraSanitizedCount,
    traceEvents: finalState.traceEvents,
  };
}

/**
 * Canonical node list for Graph 4, in topology order. Mirrors the edges
 * declared in `buildCaseDossierGraph` and is used by the workflow-diagram
 * drift test under scripts/evals/.
 */
export const CASE_DOSSIER_NODES = [
  'triage_statutory',
  'detect_captive_threat',
  'audit_contract_clauses',
  'compute_market_benchmark',
  'compile_and_lock_territory',
  'sra_compliance_gate',
  'emit_supply_gap',
  'emit_verified_handshake',
] as const;

/**
 * Returns a Mermaid flowchart definition of the compiled Graph 4 workflow,
 * rendered via the LangGraph runtime (no hand-maintained diagram). The same
 * compiled graph serves /cockpit/leads/workflow/ and the drift test.
 */
export async function getCaseDossierMermaidDiagram(): Promise<string> {
  const drawable = await defaultCaseDossierGraph.getGraphAsync();
  return drawable.drawMermaid();
}
