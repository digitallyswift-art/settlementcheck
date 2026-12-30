import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { verifyCockpitReader } from '@/lib/security/admin-auth';
import { GoogleSearchConsoleClient, GscDailyTimeseries } from '@/lib/agentic-engine/services/gsc-client';

export const dynamic = 'force-dynamic';

export interface OfferBandBucket {
  label: string;
  count: number;
  pct: number;
}

export interface CockpitMonitorResponse {
  success: boolean;
  timestamp: string;
  dateRange: {
    preset: string;
    startDate: string;
    endDate: string;
    priorStartDate: string;
    priorEndDate: string;
    telemetryEndDate: string;
    label: string;
    formatted: string;
    priorFormatted: string;
    daysCount: number;
    gscLagDays: number;
    source: 'GSC_LIVE_API' | 'LOCAL_ARCHIVE_FALLBACK' | 'UNAVAILABLE';
  };
  metrics: {
    totalImpressions: number;
    totalClicks: number;
    avgCtr: number;
    avgPosition: number;
    totalCalculations: number | null;
    totalLeads: number;
    totalGrossOffers: number;
    avgOffer: number;
  };
  priorMetrics: {
    totalImpressions: number;
    totalClicks: number;
    avgCtr: number;
    avgPosition: number;
  } | null;
  leadsDataSource: 'supabase' | 'unconfigured' | 'error' | 'restricted';
  calculationsSource: 'supabase_experiment_events' | 'unavailable';
  timeseries: GscDailyTimeseries[];
  verdictDistribution: {
    below_statutory: number;
    fair: number;
    high_risk: number;
    other: number;
  };
  offerBandDistribution: OfferBandBucket[];
  anonymizedFeed: Array<{
    id: string;
    verdict: string;
    offer_bucket: string;
    created_at: string;
    status: string;
  }>;
  complianceNotice: string;
}

const OFFER_BAND_ORDER = [
  'Under £10,000',
  '£10,000 - £30,000 (Tax-Free Band)',
  '£30,000 - £60,000',
  '£60,000 - £100,000',
  'Over £100,000',
  'Undisclosed',
];

function getOfferBucket(amount: number | null): string {
  if (!amount || amount <= 0) return 'Undisclosed';
  if (amount < 10000) return 'Under £10,000';
  if (amount < 30000) return '£10,000 - £30,000 (Tax-Free Band)';
  if (amount < 60000) return '£30,000 - £60,000';
  if (amount < 100000) return '£60,000 - £100,000';
  return 'Over £100,000';
}

function formatDateISO(d: Date): string {
  return d.toISOString().split('T')[0];
}

function formatUkDateRange(startStr: string, endStr: string): string {
  const start = new Date(`${startStr}T00:00:00Z`);
  const end = new Date(`${endStr}T00:00:00Z`);
  const sameYear = start.getUTCFullYear() === end.getUTCFullYear();
  const startFmt = start.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
    timeZone: 'UTC',
  });
  const endFmt = end.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return `${startFmt} - ${endFmt}`;
}

export async function GET(req: NextRequest) {
  const { error: authError, role } = await verifyCockpitReader(req);
  if (authError) return authError;

  try {
    const { searchParams } = new URL(req.url);
    const preset = searchParams.get('preset') || searchParams.get('range') || '28d';
    const customStartDate = searchParams.get('startDate');
    const customEndDate = searchParams.get('endDate');

    // Align with digest emailer: GSC API typically lags by 2 days
    const GSC_LAG_DAYS = 2;
    const now = new Date();
    const gscLatestDate = new Date(now.getTime() - GSC_LAG_DAYS * 24 * 60 * 60 * 1000);
    const telemetryTodayStr = formatDateISO(now);

    let startDate: string;
    let endDate: string;
    let label: string;

    if (preset === '7d') {
      endDate = formatDateISO(gscLatestDate);
      startDate = formatDateISO(new Date(gscLatestDate.getTime() - 6 * 24 * 60 * 60 * 1000));
      label = 'Last 7 days';
    } else if (preset === '30d') {
      endDate = formatDateISO(gscLatestDate);
      startDate = formatDateISO(new Date(gscLatestDate.getTime() - 29 * 24 * 60 * 60 * 1000));
      label = 'Last 30 days';
    } else if (preset === '90d') {
      endDate = formatDateISO(gscLatestDate);
      startDate = formatDateISO(new Date(gscLatestDate.getTime() - 89 * 24 * 60 * 60 * 1000));
      label = 'Last 3 months';
    } else if (preset === 'custom' && customStartDate && customEndDate) {
      let s = customStartDate;
      let e = customEndDate;
      if (s > e) {
        const tmp = s;
        s = e;
        e = tmp;
      }
      startDate = s;
      endDate = e;
      label = 'Custom range';
    } else {
      endDate = formatDateISO(gscLatestDate);
      startDate = formatDateISO(new Date(gscLatestDate.getTime() - 27 * 24 * 60 * 60 * 1000));
      label = 'Last 28 days';
    }

    const sDateObj = new Date(`${startDate}T00:00:00Z`);
    const eDateObj = new Date(`${endDate}T00:00:00Z`);
    const daysCount = Math.max(
      1,
      Math.round((eDateObj.getTime() - sDateObj.getTime()) / (24 * 60 * 60 * 1000)) + 1
    );

    const priorEndObj = new Date(sDateObj.getTime() - 24 * 60 * 60 * 1000);
    const priorStartObj = new Date(priorEndObj.getTime() - (daysCount - 1) * 24 * 60 * 60 * 1000);
    const priorStartDate = formatDateISO(priorStartObj);
    const priorEndDate = formatDateISO(priorEndObj);

    const formatted = formatUkDateRange(startDate, endDate);
    const priorFormatted = formatUkDateRange(priorStartDate, priorEndDate);

    // 1. Fetch current and prior GSC performance windows in parallel
    const [gscPerformance, priorGscPerformance] = await Promise.all([
      GoogleSearchConsoleClient.fetchPerformanceRange(startDate, endDate),
      GoogleSearchConsoleClient.fetchPerformanceRange(priorStartDate, priorEndDate),
    ]);

    // 2. Fetch real leads & calculator completions from Supabase (zero fabrication)
    let totalLeadsCount = 0;
    let totalGrossOffers = 0;
    let leadsDataSource: CockpitMonitorResponse['leadsDataSource'] = 'unconfigured';
    let totalCalculations: number | null = null;
    let calculationsSource: 'supabase_experiment_events' | 'unavailable' = 'unavailable';

    const verdictCounts = {
      below_statutory: 0,
      fair: 0,
      high_risk: 0,
      other: 0,
    };
    const offerBandCounts = new Map<string, number>();
    const anonymizedFeed: CockpitMonitorResponse['anonymizedFeed'] = [];

    if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      try {
        const [leadsRes, calcRes] = await Promise.all([
          // Not read for viewers. With few enquiries, moving the dates reveals one person's figures,
          // so even the totals are for the owner only.
          role !== 'admin' ? null : supabase
            .from('leads')
            .select('id, verdict, offer_amount, created_at, status', { count: 'exact' })
            .gte('created_at', `${startDate}T00:00:00.000Z`)
            .lte('created_at', `${telemetryTodayStr}T23:59:59.999Z`)
            .order('created_at', { ascending: false })
            .limit(200),
          supabase
            .from('experiment_events')
            .select('id', { count: 'exact', head: true })
            .eq('event_type', 'completed')
            .gte('created_at', `${startDate}T00:00:00.000Z`)
            .lte('created_at', `${telemetryTodayStr}T23:59:59.999Z`),
        ]);

        if (!leadsRes) {
          leadsDataSource = 'restricted';
        } else if (leadsRes.error) {
          console.error('[cockpit/monitor] Supabase leads query error:', leadsRes.error);
          leadsDataSource = 'error';
        } else {
          leadsDataSource = 'supabase';
          const rows = leadsRes.data || [];
          totalLeadsCount = leadsRes.count ?? rows.length;

          rows.forEach((row: any) => {
            const v = (row.verdict || '').toLowerCase();
            if (v.includes('below')) verdictCounts.below_statutory++;
            else if (v.includes('fair') || v.includes('within') || v.includes('above')) verdictCounts.fair++;
            else if (v.includes('risk') || v.includes('dispute')) verdictCounts.high_risk++;
            else verdictCounts.other++;

            const offer = Number(row.offer_amount) || 0;
            totalGrossOffers += offer;

            const band = getOfferBucket(row.offer_amount !== null ? offer : null);
            offerBandCounts.set(band, (offerBandCounts.get(band) || 0) + 1);

            if (anonymizedFeed.length < 25) {
              anonymizedFeed.push({
                id: `case_${String(row.id).slice(0, 8)}`,
                verdict: row.verdict || 'Evaluation',
                offer_bucket: band,
                created_at: row.created_at,
                status: row.status || 'new',
              });
            }
          });
        }

        if (calcRes.error) {
          console.error('[cockpit/monitor] Supabase experiment_events query error:', calcRes.error);
        } else if (typeof calcRes.count === 'number') {
          totalCalculations = calcRes.count;
          calculationsSource = 'supabase_experiment_events';
        }
      } catch (err) {
        console.error('[cockpit/monitor] Supabase query exception:', err);
        leadsDataSource = 'error';
      }
    }

    const avgOffer = totalLeadsCount > 0 ? Math.round(totalGrossOffers / totalLeadsCount) : 0;
    const offerBandDistribution: OfferBandBucket[] = OFFER_BAND_ORDER.map(band => {
      const count = offerBandCounts.get(band) || 0;
      return {
        label: band,
        count,
        pct: totalLeadsCount > 0 ? Math.round((count / totalLeadsCount) * 100) : 0,
      };
    }).filter(b => b.count > 0);

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      dateRange: {
        preset,
        startDate,
        endDate,
        priorStartDate,
        priorEndDate,
        telemetryEndDate: telemetryTodayStr,
        label,
        formatted,
        priorFormatted,
        daysCount,
        gscLagDays: GSC_LAG_DAYS,
        source: gscPerformance.source,
      },
      metrics: {
        totalImpressions: gscPerformance.totalImpressions,
        totalClicks: gscPerformance.totalClicks,
        avgCtr: gscPerformance.avgCtr,
        avgPosition: gscPerformance.avgPosition,
        totalCalculations,
        totalLeads: totalLeadsCount,
        totalGrossOffers,
        avgOffer,
      },
      priorMetrics:
        priorGscPerformance.source === 'UNAVAILABLE'
          ? null
          : {
              totalImpressions: priorGscPerformance.totalImpressions,
              totalClicks: priorGscPerformance.totalClicks,
              avgCtr: priorGscPerformance.avgCtr,
              avgPosition: priorGscPerformance.avgPosition,
            },
      leadsDataSource,
      calculationsSource,
      timeseries: gscPerformance.timeseries,
      verdictDistribution: verdictCounts,
      offerBandDistribution,
      anonymizedFeed,
      complianceNotice:
        'UK GDPR Art. 32 & SRA Confidentiality Compliant: Raw PII (names, contact details, notes) is strictly scrubbed at source.',
    } satisfies CockpitMonitorResponse);
  } catch (error: any) {
    console.error('[cockpit/monitor GET] Unhandled error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch cockpit monitor telemetry' },
      { status: 500 }
    );
  }
}
