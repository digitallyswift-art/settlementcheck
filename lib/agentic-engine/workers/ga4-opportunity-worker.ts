/**
 * GA4 Conversion Opportunity Worker
 *
 * Scans reconciled GA4 telemetry against Supabase ground truth.
 * Evaluates drop-off friction, gates hypotheses through the StatisticalValidator,
 * and stages Conversion Improvement Packages (CIPs) for human review in the Cockpit.
 */

import { supabase } from '@/lib/supabase';
import { AgenticWorker, ConversionImprovementPackage } from '../types';
import { TelemetryReconciliationBridge, FunnelGroundTruth } from '../services/telemetry-reconciliation';
import { GoogleAnalytics4Client } from '../services/ga4-client';
import { AdversarialCroAgent, FunnelAuditTarget } from '../agents/adversarial-cro-agent';

export interface Ga4AuditContext {
  startDate: string;
  endDate: string;
  targetRoutes?: string[];
}

export interface Ga4AuditReport {
  reconciliation: FunnelGroundTruth;
  stagedPackages: ConversionImprovementPackage[];
  evaluatedHypothesesCount: number;
  dataSourcesUsed?: string[];
  timestamp: string;
}

export const ga4OpportunityWorker: AgenticWorker<Ga4AuditContext, Ga4AuditReport> = {
  name: 'GA4 Conversion Opportunity Worker',
  description: 'Audits funnel decay from live telemetry, tests statistical significance, and generates adversarial conversion improvement packages.',
  permittedTools: [],
  execute: async (context: Ga4AuditContext): Promise<Ga4AuditReport> => {
    // 1. Reconcile Ground Truth with 48h settlement window
    const reconciliation = await TelemetryReconciliationBridge.reconcile(
      context.startDate,
      context.endDate
    );

    const candidates: FunnelAuditTarget[] = [];
    const dataSourcesUsed: string[] = [];

    // 2. Source A: Live Supabase A/B Experiment Events (experiment_events)
    if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      try {
        const { data: expRows, error: expErr } = await supabase
          .from('experiment_events')
          .select('variant, event_type')
          .gte('created_at', `${context.startDate}T00:00:00.000Z`)
          .lte('created_at', `${reconciliation.endDate}T23:59:59.999Z`)
          .limit(5000);

        if (!expErr && Array.isArray(expRows) && expRows.length > 0) {
          dataSourcesUsed.push('supabase:experiment_events');
          const counts = {
            sequential: { enrolled: 0, completed: 0, lead_submitted: 0 },
            thematic: { enrolled: 0, completed: 0, lead_submitted: 0 },
          };

          for (const row of expRows) {
            const v = row.variant === 'thematic' ? 'thematic' : row.variant === 'sequential' ? 'sequential' : null;
            if (!v) continue;
            if (row.event_type === 'enrolled') counts[v].enrolled += 1;
            if (row.event_type === 'completed') counts[v].completed += 1;
            if (row.event_type === 'lead_submitted') counts[v].lead_submitted += 1;
          }

          if (counts.sequential.enrolled > 0 && counts.thematic.enrolled > 0) {
            candidates.push({
              targetRoute: '/calculator/',
              targetComponent: 'SteppedCalculator',
              stepName: 'Calculator Completion (Sequential vs Thematic)',
              category: 'FUNNEL_STEP_DECAY',
              controlSuccesses: Math.min(counts.sequential.completed, counts.sequential.enrolled),
              controlTotal: counts.sequential.enrolled,
              variantSuccesses: Math.min(counts.thematic.completed, counts.thematic.enrolled),
              variantTotal: counts.thematic.enrolled,
              currentCopySnippet: 'Check your statutory settlement position in 2 minutes',
            });

            candidates.push({
              targetRoute: '/get-matched/',
              targetComponent: 'InlineSolicitorIntakeCard',
              stepName: 'Lead Submission (Sequential vs Thematic)',
              category: 'PRIVACY_FRICTION_REDUCTION',
              controlSuccesses: Math.min(counts.sequential.lead_submitted, counts.sequential.enrolled),
              controlTotal: counts.sequential.enrolled,
              variantSuccesses: Math.min(counts.thematic.lead_submitted, counts.thematic.enrolled),
              variantTotal: counts.thematic.enrolled,
              currentCopySnippet: 'Match privately with an independent SRA-regulated employment solicitor',
            });
          }
        }
      } catch (err) {
        reconciliation.diagnosticNotes.push(
          `Supabase experiment_events read notice: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    }

    // 3. Source B: Live Google Analytics 4 Funnel & Guide Engagement
    if (GoogleAnalytics4Client.isConfigured()) {
      try {
        const ga4Report = await GoogleAnalytics4Client.getCroFunnelReport(28);
        dataSourcesUsed.push('ga4:data_api_28d');

        // Compare Desktop vs Mobile /calculator/ -> /results/ keyEvents or sessions
        const calcDesktop = ga4Report.funnelPagesByDevice.find(
          (r) => r.pagePath === '/calculator/' && r.deviceCategory === 'desktop'
        );
        const calcMobile = ga4Report.funnelPagesByDevice.find(
          (r) => r.pagePath === '/calculator/' && r.deviceCategory === 'mobile'
        );
        const resDesktop = ga4Report.funnelPagesByDevice.find(
          (r) => r.pagePath === '/results/' && r.deviceCategory === 'desktop'
        );
        const resMobile = ga4Report.funnelPagesByDevice.find(
          (r) => r.pagePath === '/results/' && r.deviceCategory === 'mobile'
        );

        if (calcDesktop && calcMobile && calcDesktop.sessions > 0 && calcMobile.sessions > 0) {
          const desktopResults = Math.min(resDesktop?.sessions ?? calcDesktop.keyEvents, calcDesktop.sessions);
          const mobileResults = Math.min(resMobile?.sessions ?? calcMobile.keyEvents, calcMobile.sessions);
          candidates.push({
            targetRoute: '/calculator/',
            targetComponent: 'SteppedCalculator',
            stepName: 'Mobile vs Desktop Calculator-to-Results Progression',
            category: 'MOBILE_VIEWPORT_RECOVERY',
            controlSuccesses: desktopResults,
            controlTotal: calcDesktop.sessions,
            variantSuccesses: mobileResults,
            variantTotal: calcMobile.sessions,
            currentCopySnippet: 'Review your statutory redundancy and tax figures',
          });
        }

        // Compare top 2 guide routes by sessions -> keyEvents
        const guideRows = ga4Report.topPagesByDevice.filter(
          (r) => r.pagePath.startsWith('/guides/') && r.sessions > 0
        );
        const byGuide = new Map<string, { sessions: number; keyEvents: number }>();
        for (const r of guideRows) {
          const cur = byGuide.get(r.pagePath) || { sessions: 0, keyEvents: 0 };
          cur.sessions += r.sessions;
          cur.keyEvents += r.keyEvents;
          byGuide.set(r.pagePath, cur);
        }
        const sortedGuides = Array.from(byGuide.entries()).sort((a, b) => b[1].sessions - a[1].sessions);
        if (sortedGuides.length >= 2) {
          const [topPath, topStats] = sortedGuides[0];
          const [, secondStats] = sortedGuides[1];
          candidates.push({
            targetRoute: topPath,
            targetComponent: 'InContentCallout',
            stepName: `Guide Conversion Comparison (${topPath})`,
            category: 'LEAKY_BUCKET_CONVERSION',
            controlSuccesses: Math.min(topStats.keyEvents, topStats.sessions),
            controlTotal: topStats.sessions,
            variantSuccesses: Math.min(secondStats.keyEvents, secondStats.sessions),
            variantTotal: secondStats.sessions,
            currentCopySnippet: 'Check where your settlement offer stands against April 2026 UK rates',
          });
        }
      } catch (err) {
        reconciliation.diagnosticNotes.push(
          `GA4 funnel report read notice: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    }

    // 4. Gate every real candidate through StatisticalValidator (N >= 250, p < 0.05)
    const stagedPackages: ConversionImprovementPackage[] = [];
    for (const target of candidates) {
      const pkg = await AdversarialCroAgent.evaluateAndSynthesize(target);
      if (pkg) {
        stagedPackages.push(pkg);
      }
    }

    if (candidates.length === 0) {
      reconciliation.diagnosticNotes.push(
        'Zero live A/B or GA4 cohort observations met candidate telemetry criteria; no synthetic CRO proposals were generated.'
      );
    } else if (stagedPackages.length === 0) {
      reconciliation.diagnosticNotes.push(
        `Evaluated ${candidates.length} live funnel cohort(s); statistical power gate (N >= 250 per arm, p < 0.05) silenced proposals to avoid noise.`
      );
    }

    return {
      reconciliation,
      stagedPackages,
      evaluatedHypothesesCount: candidates.length,
      dataSourcesUsed,
      timestamp: new Date().toISOString(),
    };
  },
};
