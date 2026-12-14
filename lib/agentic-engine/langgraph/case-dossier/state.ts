/**
 * Graph 4 — Case Dossier StateGraph: State Schema
 *
 * Stateless, sub-100ms deterministic LangGraph orchestrating the live Solicitor
 * Pre-Flight Dossier pipeline with:
 * - Per-worker fault isolation (non-critical workers degrade safely; statutory
 *   triage NEVER fabricates £0 on error).
 * - Mandatory `sra_compliance_gate` sanitizing all free-text dossier fields.
 * - Structured `traceEvents` for auditability and trajectory evals.
 *
 * GDPR Invariant: Graph 4 intentionally runs WITHOUT a persistent checkpointer so
 * live employee PII / Article 9 Special Category Data is never duplicated outside `leads`.
 */

import { Annotation } from '@langchain/langgraph';
import type {
  CaptiveThreatReport,
  ContractClauseAuditReport,
  EmployeeMatterContext,
  MarketBenchmarkReport,
  SolicitorPreFlightDossier,
  StatutoryFloorReport,
} from '../../types';

export interface CaseDossierTraceEvent {
  node: string;
  durationMs: number;
  status: 'OK' | 'DEGRADED' | 'FAILED';
  detail?: string;
  timestamp: string;
}

export const CaseDossierGraphState = Annotation.Root({
  dossierId: Annotation<string>(),
  context: Annotation<EmployeeMatterContext>(),

  // Parallel analysis outputs
  statutoryReport: Annotation<StatutoryFloorReport | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),
  statutoryError: Annotation<string | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),
  threatReport: Annotation<CaptiveThreatReport | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),
  clauseReport: Annotation<ContractClauseAuditReport | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),
  benchmarkReport: Annotation<MarketBenchmarkReport | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),

  // Fault-isolation & compliance tracking
  degradedWorkers: Annotation<string[]>({
    reducer: (left, right) => left.concat(right),
    default: () => [],
  }),
  sraSanitizedCount: Annotation<number>({
    reducer: (_, right) => right,
    default: () => 0,
  }),
  traceEvents: Annotation<CaseDossierTraceEvent[]>({
    reducer: (left, right) => left.concat(right),
    default: () => [],
  }),

  // Compiled & sanitized output
  rawDossier: Annotation<SolicitorPreFlightDossier | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),
  finalDossier: Annotation<SolicitorPreFlightDossier | null>({
    reducer: (_, right) => right,
    default: () => null,
  }),
});

export type CaseDossierGraphStateType = typeof CaseDossierGraphState.State;
