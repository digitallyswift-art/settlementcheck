#!/usr/bin/env tsx
/**
 * SettlementCheck LangGraph SEO Intelligence Digest Emailer
 *
 * Sends a mobile-first, editorial HTML report via Resend combining:
 * 1. Live rolling 28-day vs prior 28-day Google Search Console performance
 * 2. LangGraph 2-Agent + Deterministic Gate execution scorecard & AI Gateway telemetry
 * 3. Stage 2 Smart Select funnel + per-opportunity decision cards
 * 4. Honest Auto-PR / staging status (never contradicts itself)
 *
 * Usage:
 *   npx tsx scripts/sentinel/send-digest-email.ts
 *   npx tsx scripts/sentinel/send-digest-email.ts --to=you@example.com
 */

import dns from 'dns';
import fs from 'fs';
import path from 'path';
import { Resend } from 'resend';
import { GoogleSearchConsoleClient, type GscRangeMetrics } from '../../lib/agentic-engine/services/gsc-client';
import type { LangGraphRunTelemetry, LangGraphSelectionDetail } from '../../lib/agentic-engine/langgraph';
import type { AutonomousSeoActionPackage } from '../../lib/agentic-engine/types';

dns.setDefaultResultOrder('ipv4first');

function loadLocalEnv(): void {
  const envPath = path.resolve('.env.local');
  if (!fs.existsSync(envPath)) return;
  try {
    const content = fs.readFileSync(envPath, 'utf-8');
    const regex = /^\s*([\w.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^#\r\n]+))/gm;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(content)) !== null) {
      const key = match[1];
      const val =
        match[2] !== undefined
          ? match[2]
          : match[3] !== undefined
            ? match[3]
            : match[4].trim();
      if (!process.env[key]) process.env[key] = val;
    }
  } catch {
    // Non-fatal in CI where secrets come from env
  }
}

interface PrSummaryAction {
  query: string;
  priority?: string;
  type?: string;
  detail?: string;
  file?: string;
}

interface PrSummaryHeld {
  query: string;
  reason: string;
}

interface StructuredPrSummary {
  runTimestamp: string;
  packagesEvaluated: number;
  appliedCount: number;
  alreadyUpToDateCount: number;
  needsAttentionCount: number;
  appliedActions: PrSummaryAction[];
  alreadyUpToDate: Array<{ query: string; reason: string }>;
  needsAttention: PrSummaryHeld[];
}

function escapeHtml(str: unknown): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addUtcDays(base: Date, deltaDays: number): Date {
  const d = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate()));
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d;
}

function formatUkShortDate(isoDate: string): string {
  try {
    const d = new Date(`${isoDate}T00:00:00Z`);
    return d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  } catch {
    return isoDate;
  }
}

function formatUkDateRange(startDate: string, endDate: string): string {
  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  const sameYear = start.getUTCFullYear() === end.getUTCFullYear();
  const startStr = start.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
    timeZone: 'UTC',
  });
  const endStr = formatUkShortDate(endDate);
  return `${startStr} - ${endStr}`;
}

function formatDiagnosisLabel(diagnosis?: string): string {
  switch (diagnosis) {
    case 'EDGE_OF_PAGE_1':
      return 'EDGE OF PAGE 1';
    case 'SNIPPET_UNDERPERFORMER':
      return 'LOW CTR SNIPPET';
    case 'STRIKING_DISTANCE':
      return 'STRIKING DISTANCE';
    case 'ZERO_CLICK_SERP':
      return 'ZERO-CLICK SERP';
    default:
      return diagnosis ? diagnosis.replace(/_/g, ' ') : 'OPPORTUNITY';
  }
}

function formatExclusionReason(reason: string): string {
  const map: Record<string, string> = {
    HEALTHY_NO_ACTION_NEEDED: 'healthy CTR',
    BELOW_QUALITY_FLOOR: 'below quality floor',
    COOLDOWN_28D: '28d cooldown',
    BRAND_QUERY: 'brand query',
    BANNED_US_TERM: 'US term',
    NOINDEX_PAGE: 'noindex',
    LOCKED_TITLE_CONFLICT: 'locked title',
    CORE_MONEY_PAGE_CAP: 'core page cap',
    POSITION_OUT_OF_RANGE: 'pos > 20',
  };
  return map[reason] || reason.toLowerCase().replace(/_/g, ' ');
}

function formatPctDelta(curr: number, prev: number): { label: string; isPositive: boolean } {
  if (prev <= 0) {
    return { label: curr > 0 ? 'New vs prior 28d' : 'Flat vs prior 28d', isPositive: curr > 0 };
  }
  const pct = ((curr - prev) / prev) * 100;
  const sign = pct >= 0 ? '+' : '';
  return {
    label: `${sign}${pct.toFixed(1)}% vs prior 28d`,
    isPositive: pct >= 0,
  };
}

function formatCtrDelta(currCtr: number, prevCtr: number): { label: string; isPositive: boolean } {
  const diff = currCtr - prevCtr;
  const sign = diff >= 0 ? '+' : '';
  return {
    label: `${sign}${diff.toFixed(2)}pp vs prior 28d`,
    isPositive: diff >= 0,
  };
}

function formatPosDelta(currPos: number, prevPos: number): { label: string; isPositive: boolean } {
  // Lower rank number is better
  const gain = prevPos - currPos;
  if (Math.abs(gain) < 0.05) {
    return { label: 'Unchanged vs prior 28d', isPositive: true };
  }
  return gain > 0
    ? { label: `+${gain.toFixed(1)} places better`, isPositive: true }
    : { label: `${Math.abs(gain).toFixed(1)} places lower`, isPositive: false };
}

function readJsonSafe<T>(filePath: string): T | null {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
  } catch {
    return null;
  }
}

const FONT_SERIF = "'Source Serif 4', Georgia, 'Times New Roman', serif";
const FONT_SANS =
  "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const FONT_MONO = "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

function renderKpiCell(params: {
  label: string;
  value: string;
  deltaLabel: string;
  isPositive: boolean;
  rightBorder?: boolean;
}): string {
  const deltaColor = params.isPositive ? '#0B1F3A' : '#D9603B';
  const borderRight = params.rightBorder ? 'border-right:1px solid #E5DFD3;' : '';
  return `
    <td width="50%" valign="top" style="padding:16px 16px;${borderRight}">
      <div style="font-family:${FONT_SANS};font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#64748B;margin-bottom:6px;">
        ${escapeHtml(params.label)}
      </div>
      <div style="font-family:${FONT_MONO};font-size:24px;font-weight:700;line-height:1.15;color:#0B1F3A;font-variant-numeric:tabular-nums;margin-bottom:4px;">
        ${escapeHtml(params.value)}
      </div>
      <div style="font-family:${FONT_SANS};font-size:12px;font-weight:600;color:${deltaColor};">
        ${escapeHtml(params.deltaLabel)}
      </div>
    </td>
  `;
}

function renderScorecardRow(params: {
  step: string;
  title: string;
  metric: string;
  detail: string;
  highlightCoral?: boolean;
  isLast?: boolean;
}): string {
  const borderBottom = params.isLast ? '' : 'border-bottom:1px solid #E5DFD3;';
  const badgeBg = params.highlightCoral ? '#FDF2EE' : '#F7F4EE';
  const badgeColor = params.highlightCoral ? '#D9603B' : '#0B1F3A';
  const badgeBorder = params.highlightCoral ? '1px solid #F3C4B5' : '1px solid #E5DFD3';

  return `
    <tr>
      <td style="padding:14px 16px;${borderBottom}">
        <table width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr>
            <td width="34" valign="top" style="padding-top:2px;">
              <span style="display:inline-block;font-family:${FONT_MONO};font-size:11px;font-weight:700;color:#0B1F3A;background:#F7F4EE;border:1px solid #E5DFD3;border-radius:4px;padding:2px 6px;">
                ${escapeHtml(params.step)}
              </span>
            </td>
            <td valign="top" style="padding-left:10px;">
              <div style="font-family:${FONT_SANS};font-size:13px;font-weight:700;color:#0B1F3A;margin-bottom:3px;">
                ${escapeHtml(params.title)}
              </div>
              <div style="font-family:${FONT_SANS};font-size:12.5px;line-height:1.45;color:#475569;">
                ${escapeHtml(params.detail)}
              </div>
            </td>
            <td valign="top" align="right" style="padding-left:10px;white-space:nowrap;">
              <span style="display:inline-block;font-family:${FONT_MONO};font-size:11px;font-weight:700;color:${badgeColor};background:${badgeBg};border:${badgeBorder};border-radius:4px;padding:3px 8px;">
                ${escapeHtml(params.metric)}
              </span>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  `;
}

function renderOpportunityCard(params: {
  pkg: AutonomousSeoActionPackage;
  selectionDetail?: LangGraphSelectionDetail;
  execTrace?: NonNullable<LangGraphRunTelemetry['execution']>['perPackage'][number];
  heldReason?: string;
  appliedDetail?: string;
}): string {
  const { pkg, selectionDetail, execTrace, heldReason, appliedDetail } = params;
  const route =
    execTrace?.canonicalRoute ||
    (pkg.seoTechnicalBrief?.targetCanonicalUrl || '').replace('https://settlementcheck.co.uk', '') ||
    '/';
  const pos = selectionDetail?.weightedPosition ?? pkg.seoTechnicalBrief?.currentMetrics?.position ?? 0;
  const impr = selectionDetail?.totalImpressions ?? pkg.seoTechnicalBrief?.currentMetrics?.impressions ?? 0;
  const obsCtr = selectionDetail?.observedCtrPct ?? pkg.seoTechnicalBrief?.currentMetrics?.ctr ?? 0;
  const expCtr = selectionDetail?.expectedCtrPct;
  const diagnosisLabel = formatDiagnosisLabel(selectionDetail?.diagnosis);

  const isValidated = pkg.status === 'VALIDATED';
  const scopeShort =
    pkg.actuationScope === 'FULL_META_AND_FAQ' ? 'FULL META + FAQ' : 'ADDITIVE';
  const riskLabel = (pkg.deploymentRisk || 'LOW_RISK').replace(/_/g, ' ');
  const antiAi = pkg.antiAiQuality?.authenticityScore ?? 0;

  const liveSnap = pkg.seoTechnicalBrief?.livePageSnapshot;
  const h2Count = execTrace?.livePageH2Count ?? liveSnap?.h2Headings?.length ?? 0;
  const faqCount = execTrace?.livePageFaqCount ?? liveSnap?.existingFaqQuestions?.length ?? 0;
  const liveSummary =
    liveSnap?.exists || h2Count > 0 || faqCount > 0
      ? `Live page read: ${h2Count} H2s, ${faqCount} existing FAQs`
      : 'Live page context: canonical fallback';

  const criticVerdict = execTrace?.criticVerdict || pkg.adversarialReview?.verdict || 'APPROVED_AS_IS';
  const criticSummary =
    execTrace?.criticSummary ||
    pkg.adversarialReview?.executiveSummary ||
    'Passed deterministic statutory and blast-radius gates.';
  const revisions = execTrace?.revisions ?? 0;
  const stepCount = execTrace?.steps?.length ?? 4;

  const statusPillBg = isValidated ? '#0B1F3A' : '#FDF2EE';
  const statusPillColor = isValidated ? '#FFFFFF' : '#D9603B';
  const statusPillBorder = isValidated ? '1px solid #0B1F3A' : '1px solid #F3C4B5';

  const dispositionBanner = appliedDetail
    ? `<div style="margin-top:10px;padding:8px 10px;background:#F7F4EE;border-left:3px solid #0B1F3A;font-family:${FONT_SANS};font-size:12px;color:#0B1F3A;"><strong>Auto-PR Applied:</strong> ${escapeHtml(appliedDetail)}</div>`
    : heldReason
      ? `<div style="margin-top:10px;padding:8px 10px;background:#FDF2EE;border-left:3px solid #D9603B;font-family:${FONT_SANS};font-size:12px;color:#7C2D12;"><strong>Held for Review:</strong> ${escapeHtml(heldReason)}</div>`
      : `<div style="margin-top:10px;padding:8px 10px;background:#F7F4EE;border-left:3px solid #94A3B8;font-family:${FONT_SANS};font-size:12px;color:#334155;"><strong>Staged in Cockpit:</strong> Ready for review at settlementcheck.co.uk/cockpit/</div>`;

  return `
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FFFFFF;border:1px solid #E5DFD3;border-radius:8px;margin-bottom:14px;">
      <tr>
        <td style="padding:16px 18px;">
          <!-- Card Header -->
          <div style="font-family:${FONT_SERIF};font-size:16px;font-weight:700;line-height:1.3;color:#0B1F3A;margin-bottom:4px;">
            "${escapeHtml(pkg.query)}"
          </div>
          <div style="font-family:${FONT_MONO};font-size:11.5px;color:#D9603B;margin-bottom:10px;word-break:break-all;">
            ${escapeHtml(route)}
          </div>

          <!-- Compact Pills -->
          <div style="margin-bottom:10px;line-height:1.9;">
            <span style="display:inline-block;font-family:${FONT_MONO};font-size:10.5px;font-weight:700;color:${statusPillColor};background:${statusPillBg};border:${statusPillBorder};border-radius:4px;padding:2px 7px;margin-right:5px;">
              ${escapeHtml(pkg.status)}
            </span>
            <span style="display:inline-block;font-family:${FONT_MONO};font-size:10.5px;font-weight:600;color:#0B1F3A;background:#F7F4EE;border:1px solid #E5DFD3;border-radius:4px;padding:2px 7px;margin-right:5px;">
              ${escapeHtml(diagnosisLabel)}
            </span>
            <span style="display:inline-block;font-family:${FONT_MONO};font-size:10.5px;font-weight:600;color:#334155;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:4px;padding:2px 7px;margin-right:5px;">
              ${escapeHtml(riskLabel)} · ${escapeHtml(scopeShort)}
            </span>
            <span style="display:inline-block;font-family:${FONT_MONO};font-size:10.5px;font-weight:600;color:#0B1F3A;background:#F7F4EE;border:1px solid #E5DFD3;border-radius:4px;padding:2px 7px;">
              ${antiAi}% ANTI-AI
            </span>
          </div>

          <!-- Search & Live Page Signals -->
          <div style="font-family:${FONT_SANS};font-size:12px;line-height:1.5;color:#475569;margin-bottom:12px;">
            Pos <strong style="color:#0B1F3A;">${pos.toFixed(1)}</strong> ·
            <strong style="color:#0B1F3A;">${impr.toLocaleString('en-GB')}</strong> impr ·
            CTR <strong style="color:#0B1F3A;">${obsCtr}%</strong>${expCtr !== undefined ? ` (exp ${expCtr}%)` : ''} ·
            ${escapeHtml(liveSummary)}
          </div>

          <!-- Proposed Output Inset -->
          <div style="background:#F7F4EE;border:1px solid #E5DFD3;border-radius:6px;padding:12px 14px;">
            <div style="font-family:${FONT_SANS};font-size:10.5px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#64748B;margin-bottom:3px;">
              Proposed Title (${pkg.copyPackage.calibratedTitle.length} chars)
            </div>
            <div style="font-family:${FONT_SANS};font-size:13px;font-weight:600;line-height:1.4;color:#0B1F3A;margin-bottom:10px;">
              ${escapeHtml(pkg.copyPackage.calibratedTitle)}
            </div>

            <div style="font-family:${FONT_SANS};font-size:10.5px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#64748B;margin-bottom:3px;">
              New Non-Duplicate FAQ
            </div>
            <div style="font-family:${FONT_SANS};font-size:12.5px;line-height:1.45;color:#1E293B;margin-bottom:10px;">
              ${escapeHtml(pkg.copyPackage.answerFirstFaq.question)}
            </div>

            <div style="font-family:${FONT_SANS};font-size:10.5px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#64748B;margin-bottom:3px;">
              Agent #2 Critic (${escapeHtml(criticVerdict.replace(/_/g, ' '))} · ${stepCount} graph steps${revisions > 0 ? `, ${revisions} self-correction` : ''})
            </div>
            <div style="font-family:${FONT_SANS};font-size:12px;line-height:1.45;color:#475569;">
              ${escapeHtml(criticSummary)}
            </div>
          </div>

          ${dispositionBanner}
        </td>
      </tr>
    </table>
  `;
}

async function sendDigest(): Promise<void> {
  loadLocalEnv();

  const resendKey = process.env.RESEND_API_KEY;
  if (!resendKey) {
    console.error('RESEND_API_KEY is missing from .env.local');
    process.exit(1);
  }

  let recipients = ['support@digitallyswift.com', 'digitallyswift@gmail.com'];
  if (process.env.SEO_ALERT_EMAILS) {
    recipients = process.env.SEO_ALERT_EMAILS.split(',')
      .map(e => e.trim())
      .filter(Boolean);
  } else if (process.env.SEO_ALERT_EMAIL) {
    const envEmails = process.env.SEO_ALERT_EMAIL.split(',')
      .map(e => e.trim())
      .filter(Boolean);
    recipients = Array.from(new Set([...recipients, ...envEmails]));
  }

  const toArg = process.argv.find(a => a.startsWith('--to='));
  if (toArg) {
    recipients = toArg
      .split('=')[1]
      .split(',')
      .map(e => e.trim())
      .filter(Boolean);
  }

  console.log('================================================================');
  console.log(' Dispatching LangGraph SEO Intelligence Digest via Resend');
  console.log('================================================================\n');

  const stagingDir = path.resolve('data/serp-actions/staging');
  const packages =
    readJsonSafe<AutonomousSeoActionPackage[]>(path.join(stagingDir, 'latest-staged-actions.json')) ||
    [];
  const telemetry = readJsonSafe<LangGraphRunTelemetry>(
    path.join(stagingDir, 'latest-run-telemetry.json')
  );
  const prSummaryRaw = readJsonSafe<StructuredPrSummary>(
    path.join(stagingDir, 'latest-pr-summary.json')
  );

  // Only treat PR summary as belonging to this run when it is at least as recent as the run telemetry
  const hasFreshPrSummary = Boolean(
    prSummaryRaw &&
      (!telemetry?.timestamp ||
        new Date(prSummaryRaw.runTimestamp).getTime() >= new Date(telemetry.timestamp).getTime() - 5000)
  );

  const appliedActions = hasFreshPrSummary && prSummaryRaw ? prSummaryRaw.appliedActions : [];
  const heldActions = hasFreshPrSummary && prSummaryRaw ? prSummaryRaw.needsAttention : [];
  const appliedCount = appliedActions.length;
  const heldCount = heldActions.length;

  // Fetch live rolling 28-day vs prior 28-day GSC metrics (accounting for 2-day GSC API lag)
  const now = new Date();
  const currEnd = addUtcDays(now, -2);
  const currStart = addUtcDays(currEnd, -27);
  const prevEnd = addUtcDays(currStart, -1);
  const prevStart = addUtcDays(prevEnd, -27);

  const currStartIso = toIsoDate(currStart);
  const currEndIso = toIsoDate(currEnd);
  const prevStartIso = toIsoDate(prevStart);
  const prevEndIso = toIsoDate(prevEnd);

  let currentRange: GscRangeMetrics;
  let priorRange: GscRangeMetrics;
  try {
    [currentRange, priorRange] = await Promise.all([
      GoogleSearchConsoleClient.fetchPerformanceRange(currStartIso, currEndIso),
      GoogleSearchConsoleClient.fetchPerformanceRange(prevStartIso, prevEndIso),
    ]);
  } catch (err) {
    console.warn('Rolling 28-day GSC fetch failed, falling back to telemetry snapshot:', err);
    const fallbackClicks = telemetry?.gsc.totalClicks ?? 0;
    const fallbackImpr = telemetry?.gsc.totalImpressions ?? 0;
    const fallbackCtr =
      fallbackImpr > 0 ? Math.round((fallbackClicks / fallbackImpr) * 10000) / 100 : 0;
    currentRange = {
      source: 'LOCAL_ARCHIVE_FALLBACK',
      totalClicks: fallbackClicks,
      totalImpressions: fallbackImpr,
      avgCtr: fallbackCtr,
      avgPosition: 0,
      timeseries: [],
    };
    priorRange = { ...currentRange };
  }

  const gscRangeLabel = formatUkDateRange(currStartIso, currEndIso);
  const clicksDelta = formatPctDelta(currentRange.totalClicks, priorRange.totalClicks);
  const imprDelta = formatPctDelta(currentRange.totalImpressions, priorRange.totalImpressions);
  const ctrDelta = formatCtrDelta(currentRange.avgCtr, priorRange.avgCtr);
  const posDelta = formatPosDelta(currentRange.avgPosition, priorRange.avgPosition);

  // LangGraph Telemetry metrics
  const validatedCount =
    telemetry?.execution.validatedCount ?? packages.filter(p => p.status === 'VALIDATED').length;
  const rejectedCount =
    telemetry?.execution.rejectedCount ?? packages.length - validatedCount;
  const selfCorrections = telemetry?.execution.selfCorrections ?? 0;
  const counterPlans =
    telemetry?.execution.criticVerdicts.counterPlanRecommended ??
    packages.filter(p => p.adversarialReview?.verdict === 'COUNTER_PLAN_RECOMMENDED').length;
  const approvedAsIs =
    telemetry?.execution.criticVerdicts.approvedAsIs ??
    packages.filter(p => p.adversarialReview?.verdict === 'APPROVED_AS_IS').length;
  const livePagesRead =
    telemetry?.execution.livePagesRead ??
    packages.filter(p => Boolean(p.seoTechnicalBrief?.livePageSnapshot?.exists)).length;
  const totalTransitions = telemetry?.execution.totalTransitions ?? 0;
  const avgAntiAi =
    telemetry?.execution.avgAntiAiScore ??
    (packages.length > 0
      ? Math.round(
          (packages.reduce((acc, p) => acc + (p.antiAiQuality?.authenticityScore || 0), 0) /
            packages.length) *
            10
        ) / 10
      : 0);

  const gw = telemetry?.aiGateway ?? {
    liveCalls: 0,
    retries: 0,
    providerFailures: 0,
    mockFallbacks: 0,
    providerSuccesses: {},
  };
  const activeProvidersSummary =
    Object.entries(gw.providerSuccesses || {})
      .filter(([, count]) => count > 0)
      .map(([name, count]) => `${name} (${count})`)
      .join(', ') || 'none recorded';

  // Auto-PR / Stage verdict
  const autoPrUrl =
    process.env.AUTO_PR_URL || 'https://github.com/digitallyswift-art/settlementcheck/pulls';
  const autoMerged = process.env.AUTO_MERGED === 'true';
  const cockpitUrl = 'https://settlementcheck.co.uk/cockpit/';
  const actionsUrl =
    'https://github.com/digitallyswift-art/settlementcheck/actions/workflows/sentinel-cron.yml';

  let verdictEyebrow = 'LANGGRAPH 2-AGENT + GATE · STAGE 2 SMART SELECT';
  let verdictHeadline = `${validatedCount} of ${packages.length} SEO Opportunities Validated`;
  let verdictBody = `Agent #1 inspected ${livePagesRead}/${packages.length} live pages, Deterministic Safety Gate caught ${selfCorrections} draft issue(s), and Agent #2 tightened ${counterPlans} counter-plan(s).`;
  let primaryCtaLabel = 'Open SEO Cockpit ->';
  let primaryCtaUrl = cockpitUrl;

  if (autoMerged && appliedCount > 0) {
    verdictEyebrow = 'AUTO-DEPLOYED VIA LANGGRAPH PIPELINE';
    verdictHeadline = `${appliedCount} Low-Risk Update(s) Merged to Main`;
    verdictBody = `All 7 deterministic safety gates passed. ${validatedCount} opportunities were validated by LangGraph (${selfCorrections} auto-corrected, ${counterPlans} tightened by Critic) and ${appliedCount} low-risk edit(s) went live.`;
    primaryCtaLabel = 'View Merged Pull Request ->';
    primaryCtaUrl = autoPrUrl;
  } else if (appliedCount > 0) {
    verdictEyebrow = 'PULL REQUEST READY FOR REVIEW';
    verdictHeadline = `${appliedCount} Low-Risk Update(s) Ready in PR`;
    verdictBody = `LangGraph validated ${validatedCount}/${packages.length} opportunities (${selfCorrections} auto-corrected) and staged ${appliedCount} allowlisted edit(s) for review.`;
    primaryCtaLabel = 'Review Pull Request ->';
    primaryCtaUrl = autoPrUrl;
  } else if (hasFreshPrSummary && heldCount > 0) {
    verdictEyebrow = 'STAGED IN COCKPIT · PROTECTED ROUTES HELD';
    verdictHeadline = `${validatedCount} Validated · ${heldCount} Held for Review`;
    verdictBody = `All ${validatedCount} packages passed statutory and brand checks, and ${heldCount} edit(s) targeting protected core routes were held out of Auto-PR for manual review.`;
  }

  // Stage 2 Smart Select funnel summary
  const sel = telemetry?.selection;
  const topExclusions = sel
    ? Object.entries(sel.excludedByReason)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([reason, count]) => `${count} ${formatExclusionReason(reason)}`)
        .join(', ')
    : '';

  const funnelHtml = sel
    ? `
      <div style="background:#F7F4EE;border:1px solid #E5DFD3;border-radius:6px;padding:12px 14px;margin-bottom:14px;">
        <div style="font-family:${FONT_SANS};font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#64748B;margin-bottom:4px;">
          Stage 2 Smart Select Funnel (${sel.mode === 'smart_select' ? 'Portfolio Selector Active' : 'Legacy'})
        </div>
        <div style="font-family:${FONT_SANS};font-size:13px;line-height:1.5;color:#0B1F3A;">
          <strong>${sel.rawQueries.toLocaleString('en-GB')}</strong> queries rolled up to
          <strong>${sel.uniquePagesEvaluated}</strong> canonical pages ->
          <strong>${sel.qualifiedCandidates}</strong> qualified ->
          <strong style="color:#D9603B;">${sel.selectedCount} selected</strong>
          ${sel.excludedCount > 0 ? `(${sel.excludedCount} filtered${topExclusions ? `: ${escapeHtml(topExclusions)}` : ''})` : ''}
        </div>
      </div>
    `
    : '';

  // Map selection details & execution trace per package
  const selectionByRoute = new Map<string, LangGraphSelectionDetail>();
  for (const d of sel?.selectedDetails || []) {
    selectionByRoute.set(d.canonicalRoute, d);
  }
  const traceById = new Map<
    string,
    NonNullable<LangGraphRunTelemetry['execution']>['perPackage'][number]
  >();
  for (const t of telemetry?.execution.perPackage || []) {
    traceById.set(t.packageId, t);
  }
  const heldByQuery = new Map<string, string>();
  for (const h of heldActions) {
    heldByQuery.set(h.query, h.reason);
  }
  const appliedByQuery = new Map<string, string>();
  for (const a of appliedActions) {
    appliedByQuery.set(a.query, a.detail || a.type || 'Applied to source');
  }

  const opportunityCardsHtml = packages
    .slice(0, 6)
    .map(pkg => {
      const execTrace = traceById.get(pkg.id);
      const route =
        execTrace?.canonicalRoute ||
        (pkg.seoTechnicalBrief?.targetCanonicalUrl || '').replace(
          'https://settlementcheck.co.uk',
          ''
        ) ||
        '/';
      const selectionDetail = selectionByRoute.get(route);
      return renderOpportunityCard({
        pkg,
        selectionDetail,
        execTrace,
        heldReason: heldByQuery.get(pkg.query),
        appliedDetail: appliedByQuery.get(pkg.query),
      });
    })
    .join('');

  // Optional fresh PR Actions block (only when apply-staged-to-pr ran for this run)
  const prActionsSectionHtml =
    hasFreshPrSummary && (appliedCount > 0 || heldCount > 0)
      ? `
        <div style="margin-top:22px;">
          <div style="font-family:${FONT_SANS};font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#64748B;margin-bottom:10px;">
            Auto-PR Gate Summary
          </div>
          <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FFFFFF;border:1px solid #E5DFD3;border-radius:8px;">
            <tr>
              <td style="padding:14px 16px;">
                ${
                  appliedCount > 0
                    ? `<div style="font-family:${FONT_SANS};font-size:13px;font-weight:700;color:#0B1F3A;margin-bottom:6px;">Applied Automatically (${appliedCount})</div>
                       <ul style="margin:0 0 12px 0;padding-left:18px;font-family:${FONT_SANS};font-size:12.5px;line-height:1.5;color:#1E293B;">
                         ${appliedActions.map(a => `<li><strong>${escapeHtml(a.query)}</strong>: ${escapeHtml(a.detail || a.type || 'Updated')}</li>`).join('')}
                       </ul>`
                    : ''
                }
                ${
                  heldCount > 0
                    ? `<div style="font-family:${FONT_SANS};font-size:13px;font-weight:700;color:#D9603B;margin-bottom:6px;">Held on Protected Routes (${heldCount})</div>
                       <ul style="margin:0;padding-left:18px;font-family:${FONT_SANS};font-size:12.5px;line-height:1.5;color:#475569;">
                         ${heldActions.map(h => `<li><strong>${escapeHtml(h.query)}</strong>: ${escapeHtml(h.reason)}</li>`).join('')}
                       </ul>`
                    : ''
                }
              </td>
            </tr>
          </table>
        </div>
      `
      : '';

  const runDateLabel = formatUkShortDate(toIsoDate(now));
  const preheaderText = `${validatedCount}/${packages.length} opportunities validated by LangGraph (${selfCorrections} self-corrected, ${counterPlans} critic counter-plans) | 28d GSC: ${currentRange.totalClicks} clicks, ${currentRange.totalImpressions.toLocaleString('en-GB')} impressions.`;

  const html = `<!DOCTYPE html>
<html lang="en-GB">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>SettlementCheck LangGraph SEO Intelligence</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=JetBrains+Mono:wght@500;700&family=Source+Serif+4:wght@600;700&display=swap" rel="stylesheet" />
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=JetBrains+Mono:wght@500;700&family=Source+Serif+4:wght@600;700&display=swap');
  </style>
</head>
<body style="margin:0;padding:0;background-color:#F7F4EE;color:#0B1F3A;-webkit-font-smoothing:antialiased;">
  <!-- Hidden Inbox Preheader -->
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">
    ${escapeHtml(preheaderText)}
  </div>

  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F7F4EE;">
    <tr>
      <td align="center" style="padding:24px 12px 32px 12px;">
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:620px;width:100%;">

          <!-- 1. Editorial Masthead -->
          <tr>
            <td style="padding:0 4px 14px 4px;border-bottom:2px solid #0B1F3A;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="left" valign="bottom">
                    <span style="font-family:${FONT_SERIF};font-size:20px;font-weight:700;color:#0B1F3A;letter-spacing:-0.01em;">
                      SettlementCheck
                    </span>
                    <span style="font-family:${FONT_SANS};font-size:12px;font-weight:600;color:#D9603B;margin-left:8px;">
                      SEO Intelligence
                    </span>
                  </td>
                  <td align="right" valign="bottom">
                    <span style="font-family:${FONT_MONO};font-size:11px;color:#64748B;">
                      ${escapeHtml(runDateLabel)}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- 2. Executive Verdict Card -->
          <tr>
            <td style="padding-top:18px;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#0B1F3A;border-radius:10px;">
                <tr>
                  <td style="padding:22px 22px 24px 22px;">
                    <div style="font-family:${FONT_MONO};font-size:10.5px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#D9603B;margin-bottom:8px;">
                      ${escapeHtml(verdictEyebrow)}
                    </div>
                    <div style="font-family:${FONT_SERIF};font-size:22px;font-weight:700;line-height:1.25;color:#FFFFFF;margin-bottom:10px;">
                      ${escapeHtml(verdictHeadline)}
                    </div>
                    <p style="font-family:${FONT_SANS};font-size:13.5px;line-height:1.55;color:#E2E8F0;margin:0 0 18px 0;">
                      ${escapeHtml(verdictBody)}
                    </p>
                    <a href="${escapeHtml(primaryCtaUrl)}" style="display:inline-block;background:#D9603B;color:#FFFFFF;font-family:${FONT_SANS};font-size:13px;font-weight:700;text-decoration:none;padding:11px 18px;border-radius:6px;">
                      ${escapeHtml(primaryCtaLabel)}
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- 3. Live 28-Day Search Performance (2x2 Mobile-Safe Grid) -->
          <tr>
            <td style="padding-top:24px;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:10px;">
                <tr>
                  <td align="left">
                    <span style="font-family:${FONT_SANS};font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#64748B;">
                      Search Performance (Rolling 28 Days)
                    </span>
                  </td>
                  <td align="right">
                    <span style="font-family:${FONT_MONO};font-size:11px;color:#64748B;">
                      ${escapeHtml(gscRangeLabel)}
                    </span>
                  </td>
                </tr>
              </table>

              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FFFFFF;border:1px solid #E5DFD3;border-radius:8px;">
                <tr>
                  ${renderKpiCell({
                    label: 'Organic Clicks',
                    value: currentRange.totalClicks.toLocaleString('en-GB'),
                    deltaLabel: clicksDelta.label,
                    isPositive: clicksDelta.isPositive,
                    rightBorder: true,
                  })}
                  ${renderKpiCell({
                    label: 'Impressions',
                    value: currentRange.totalImpressions.toLocaleString('en-GB'),
                    deltaLabel: imprDelta.label,
                    isPositive: imprDelta.isPositive,
                  })}
                </tr>
                <tr>
                  <td colspan="2" style="border-top:1px solid #E5DFD3;padding:0;">
                    <table width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        ${renderKpiCell({
                          label: 'Average CTR',
                          value: `${currentRange.avgCtr.toFixed(2)}%`,
                          deltaLabel: ctrDelta.label,
                          isPositive: ctrDelta.isPositive,
                          rightBorder: true,
                        })}
                        ${renderKpiCell({
                          label: 'Average Position',
                          value: currentRange.avgPosition.toFixed(1),
                          deltaLabel: posDelta.label,
                          isPositive: posDelta.isPositive,
                        })}
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- 4. LangGraph Pipeline Scorecard -->
          <tr>
            <td style="padding-top:24px;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:10px;">
                <tr>
                  <td align="left">
                    <span style="font-family:${FONT_SANS};font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#64748B;">
                      How Your LangGraph Agents Performed
                    </span>
                  </td>
                  <td align="right">
                    <span style="font-family:${FONT_MONO};font-size:11px;color:#64748B;">
                      5-Node Graph · ${totalTransitions} transitions
                    </span>
                  </td>
                </tr>
              </table>

              ${funnelHtml}

              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FFFFFF;border:1px solid #E5DFD3;border-radius:8px;">
                ${renderScorecardRow({
                  step: '01',
                  title: 'Strategist & Writer (Agent #1)',
                  metric: `${livePagesRead}/${packages.length} live pages`,
                  detail: 'Read live H1, H2 headings, and existing FAQs before drafting calibrated titles and non-duplicate FAQs.',
                })}
                ${renderScorecardRow({
                  step: '02',
                  title: 'Deterministic Safety Gate',
                  metric: `${selfCorrections} self-corrected`,
                  detail: `Verified ERA 1996 / ITEPA 2003 caps, SRA boundaries, pixel widths, and blast radius. ${rejectedCount} rejected.`,
                  highlightCoral: selfCorrections > 0 || rejectedCount > 0,
                })}
                ${renderScorecardRow({
                  step: '03',
                  title: 'Adversarial Critic (Agent #2)',
                  metric: `${counterPlans} tightened · ${approvedAsIs} ok`,
                  detail: 'Reviewed every passing package independently and downgraded risky meta edits to safe additive scope.',
                })}
                ${renderScorecardRow({
                  step: '04',
                  title: 'AI Gateway & Copy Quality',
                  metric: `${avgAntiAi}% avg Anti-AI`,
                  detail: `Providers: ${activeProvidersSummary}. Retries: ${gw.retries}, Mock fallbacks: ${gw.mockFallbacks}.`,
                  highlightCoral: gw.mockFallbacks > 0,
                  isLast: true,
                })}
              </table>
            </td>
          </tr>

          <!-- 5. Opportunity Decision Cards -->
          <tr>
            <td style="padding-top:24px;">
              <div style="font-family:${FONT_SANS};font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#64748B;margin-bottom:10px;">
                Opportunity Decisions (${packages.length})
              </div>
              ${
                opportunityCardsHtml ||
                `<div style="background:#FFFFFF;border:1px solid #E5DFD3;border-radius:8px;padding:16px;font-family:${FONT_SANS};font-size:13px;color:#475569;">No opportunities were staged in this run.</div>`
              }
              ${prActionsSectionHtml}
            </td>
          </tr>

          <!-- 6. Footer -->
          <tr>
            <td style="padding-top:24px;border-top:1px solid #E5DFD3;margin-top:16px;">
              <div style="text-align:center;font-family:${FONT_SANS};font-size:12px;color:#475569;margin-bottom:8px;">
                <a href="${escapeHtml(cockpitUrl)}" style="color:#D9603B;font-weight:600;text-decoration:none;">Admin Cockpit</a>
                &nbsp;·&nbsp;
                <a href="${escapeHtml(autoPrUrl)}" style="color:#0B1F3A;font-weight:600;text-decoration:none;">Pull Requests</a>
                &nbsp;·&nbsp;
                <a href="${escapeHtml(actionsUrl)}" style="color:#0B1F3A;font-weight:600;text-decoration:none;">GitHub Actions</a>
              </div>
              <div style="text-align:center;font-family:${FONT_MONO};font-size:10.5px;color:#64748B;">
                Run: ${escapeHtml(telemetry?.runId || 'staged-local')} · GSC Source: ${escapeHtml(currentRange.source)}
              </div>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const subjectPrefix = autoMerged && appliedCount > 0
    ? `[Auto-Deployed ${appliedCount}]`
    : appliedCount > 0
      ? `[PR Ready ${appliedCount}]`
      : '[LangGraph SEO]';
  const subject = `${subjectPrefix} ${validatedCount}/${packages.length} Validated (${selfCorrections} Self-Corrected) | ${currentRange.totalClicks} Clicks (28d)`;

  const resend = new Resend(resendKey);
  console.log('Sending from: SettlementCheck Sentinel <notifications@settlementcheck.co.uk>');
  console.log(`Recipients (${recipients.length}): ${recipients.join(', ')}`);
  console.log(`GSC Window:   ${currStartIso}..${currEndIso} (${currentRange.source})`);
  console.log(`Subject:      ${subject}`);

  const res = await resend.emails.send({
    from: 'SettlementCheck Sentinel <notifications@settlementcheck.co.uk>',
    to: recipients,
    subject,
    html,
  });

  if (res.error) {
    throw new Error(`Resend API error: ${JSON.stringify(res.error)}`);
  }

  console.log('\n================================================================');
  console.log('Email Delivered Successfully via Resend!');
  console.log(`   Message ID:  ${res.data?.id}`);
  console.log(`   Recipients:  ${recipients.join(', ')}`);
  console.log('================================================================\n');
}

sendDigest().catch(err => {
  console.error('Failed to send digest email:', err);
  process.exit(1);
});
