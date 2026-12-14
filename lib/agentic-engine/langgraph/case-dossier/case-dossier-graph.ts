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
 *            ▼
 *           END
 */

import { END, START, StateGraph } from '@langchain/langgraph';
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

  return new StateGraph(CaseDossierGraphState)
    .addNode('triage_statutory', triageStatutoryNode)
    .addNode('detect_captive_threat', detectCaptiveThreatNode)
    .addNode('audit_contract_clauses', auditContractClausesNode)
    .addNode('compute_market_benchmark', computeMarketBenchmarkNode)
    .addNode('compile_and_lock_territory', compileAndLockTerritoryNode)
    .addNode('sra_compliance_gate', sraComplianceGateNode)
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
    .addEdge('sra_compliance_gate', END)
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
