/**
 * Worker 5: CRM Integration & Pre-Flight Dossier Builder
 * Compiles all worker intelligence into an instruction-ready Clio/LEAP package.
 */

import { AgenticWorker, EmployeeMatterContext, SolicitorPreFlightDossier } from '../types';
import { syncPmsIntakeTool } from '../tools/pms-sync-tools';
import { matchAndLockTerritoryTool } from '../tools/territorial-tools';
import { toStrategicVerdict } from '@/lib/leads/calc-inputs';
import { SRA_COMPLIANCE_DISCLAIMER } from '../guardrails/sra-boundary-guard';

export interface CrmDispatchInput {
  dossierId: string;
  statutory: any;
  threat: any;
  clauseRisk: any;
  benchmark: any;
}

export const crmDispatchWorker: AgenticWorker<CrmDispatchInput, SolicitorPreFlightDossier> = {
  name: 'CRM Integration & Pre-Flight Dossier Builder',
  description: 'Assembles full pre-flight legal dossier and formats Clio/LEAP intake payload.',
  permittedTools: [syncPmsIntakeTool, matchAndLockTerritoryTool],
  execute: async (input: CrmDispatchInput, context: EmployeeMatterContext): Promise<SolicitorPreFlightDossier> => {
    const fullName = `${context.firstName || ''} ${context.lastName || ''}`.trim() || 'Client';
    const nameParts = fullName.split(/\s+/);
    const firstName = nameParts[0] || 'Client';
    const lastName = nameParts.slice(1).join(' ') || 'Matter';

    // 1. Resolve territorial routing & working-hours exclusivity hold
    let territorialRouting: any = undefined;
    if (context.postcode) {
      territorialRouting = await matchAndLockTerritoryTool.execute({
        postcode: context.postcode,
        partnerId: context.partnerId,
        dossierId: input.dossierId,
        leadId: context.leadId,
        skipLockInsert: context.skipLockInsert,
      });
    }

    // 2. Calibrate Strategic Verdict
    // The employee's own result. With no offer, or missing figures, there is nothing to judge.
    const strategicVerdict =
      context.figuresMissing || context.employerOffer <= 0 ? null : toStrategicVerdict(input.statutory.verdict);

    // 3. Build CRM Schema with calibrated verdict
    const crmResult: any = syncPmsIntakeTool.execute({
      firstName,
      lastName,
      email: context.email || '',
      phone: context.phone || '',
      postcode: context.postcode || '',
      salary: context.salary,
      monthsService: context.serviceMissing ? undefined : context.monthsOfService ?? context.yearsOfService * 12,
      employerOffer: context.employerOffer,
      statutoryMinimum: context.figuresMissing ? null : input.statutory.statutoryMinimumTotal,
      verdict: strategicVerdict,
      disputeReason: context.disputeReason,
      partnerId: territorialRouting?.matchedFirmId || context.partnerId,
      preFlightDossierId: input.dossierId,
    });

    const dossier: SolicitorPreFlightDossier = {
      dossierId: input.dossierId,
      compiledAt: new Date().toISOString(),
      matterSummary: {
        clientName: fullName,
        clientContact: {
          email: context.email || 'Unprovided',
          phone: context.phone || 'Unprovided',
          postcode: context.postcode || 'Unprovided',
        },
        keyFigures: {
          salary: context.salary,
          tenureYears: context.serviceMissing ? null : context.yearsOfService,
          noticeAssumed: Boolean(context.noticeAssumed),
          age: context.ageAssumed ? null : context.age,
          employerOffer: context.employerOffer,
          statutoryMinimum: context.figuresMissing ? null : input.statutory.statutoryMinimumTotal,
          targetSettlement: input.benchmark.recommendedCounterOffer.targetTotalPayout,
          employerLegalFeeOffered: context.employerOfferedLegalFee ?? null,
          recommendedLegalFeeDemand: input.benchmark.recommendedCounterOffer.recommendedLegalFeeContribution,
        },
        strategicVerdict,
      },
      statutoryAnalysis: input.statutory,
      threatAssessment: input.threat,
      contractAudit: input.clauseRisk,
      marketNegotiationBrief: input.benchmark,
      territorialRouting,
      crmPayload: {
        leadSource: 'SettlementCheck AI Engine',
        matterTitle: crmResult.matterTitle,
        clioMatterPayload: crmResult.clioMatterPayload,
      },
      sraComplianceStatement: SRA_COMPLIANCE_DISCLAIMER,
    };

    return dossier;
  },
};
