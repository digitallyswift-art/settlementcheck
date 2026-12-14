/**
 * SettlementCheck Master Agentic Orchestrator Engine
 * Delegates to Graph 4 (`case-dossier-graph.ts`) to generate fault-tolerant,
 * SRA-sanitized instruction-ready Pre-Flight Dossiers for UK employment solicitors.
 */

import { EmployeeMatterContext, SolicitorPreFlightDossier } from '../types';
import {
  executeCaseDossierGraph,
  type CaseDossierExecutionOutput,
  type CaseDossierWorkerOverrides,
} from '../langgraph/case-dossier/case-dossier-graph';

export class AgenticOrchestrator {
  /**
   * Executes Graph 4 (stateless, deterministic Case Dossier StateGraph)
   * and returns the exact `SolicitorPreFlightDossier` contract.
   */
  public static async executeCaseDossier(
    context: EmployeeMatterContext
  ): Promise<SolicitorPreFlightDossier> {
    const output = await executeCaseDossierGraph(context);
    return output.dossier;
  }

  /**
   * Executes Graph 4 and returns the dossier alongside structured node trace events,
   * degraded-worker flags, and SRA sanitization counts.
   */
  public static async executeCaseDossierWithTrace(
    context: EmployeeMatterContext,
    overrides?: CaseDossierWorkerOverrides
  ): Promise<CaseDossierExecutionOutput> {
    return executeCaseDossierGraph(context, overrides);
  }
}
