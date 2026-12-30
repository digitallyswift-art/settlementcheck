'use client';

import React, { useState } from 'react';
import type { ApiErrorState, CockpitMonitorResponseData } from '../types';
import CockpitDateFilter from './CockpitDateFilter';
import CockpitPerformanceChart from './CockpitPerformanceChart';
import CockpitGa4RealtimeCard from './CockpitGa4RealtimeCard';
import CockpitConversionCard from './CockpitConversionCard';
import { AlertTriangleIcon, ShieldIcon } from './CockpitIcons';

interface PerformanceTabProps {
  monitorData: CockpitMonitorResponseData | null;
  isLoadingMonitor: boolean;
  monitorError: ApiErrorState | null;
  onSelectDateRange: (preset: string, customStart?: string, customEnd?: string) => void;
  onRetryMonitor: () => void;
}

function formatPctDelta(curr: number, prev: number): { label: string; isPositive: boolean } {
  if (prev <= 0) {
    return { label: curr > 0 ? 'New vs prior period' : 'Flat vs prior period', isPositive: curr > 0 };
  }
  const pct = ((curr - prev) / prev) * 100;
  const sign = pct >= 0 ? '+' : '';
  return {
    label: `${sign}${pct.toFixed(1)}% vs prior period`,
    isPositive: pct >= 0,
  };
}

function formatCtrDelta(currCtr: number, prevCtr: number): { label: string; isPositive: boolean } {
  const diff = currCtr - prevCtr;
  const sign = diff >= 0 ? '+' : '';
  return {
    label: `${sign}${diff.toFixed(2)}pp vs prior period`,
    isPositive: diff >= 0,
  };
}

function formatPosDelta(currPos: number, prevPos: number): { label: string; isPositive: boolean } {
  const gain = prevPos - currPos;
  if (Math.abs(gain) < 0.05) {
    return { label: 'Unchanged vs prior period', isPositive: true };
  }
  return gain > 0
    ? { label: `+${gain.toFixed(1)} places better`, isPositive: true }
    : { label: `${Math.abs(gain).toFixed(1)} places lower`, isPositive: false };
}

export default function PerformanceTab({
  monitorData,
  isLoadingMonitor,
  monitorError,
  onSelectDateRange,
  onRetryMonitor,
}: PerformanceTabProps) {
  const [leadSearch, setLeadSearch] = useState('');
  const [verdictFilter, setVerdictFilter] = useState('ALL');

  if (monitorError && !monitorData) {
    return (
      <div className="p-6 rounded-xl bg-white border border-[#A8341F]/30 text-center space-y-3">
        <AlertTriangleIcon className="w-6 h-6 text-[#A8341F] mx-auto" />
        <h3 className="font-serif text-lg font-bold text-[#0B1F3A]">
          Unable to Load Performance Telemetry (HTTP {monitorError.statusCode})
        </h3>
        <p className="text-xs text-[#475569] max-w-md mx-auto">{monitorError.message}</p>
        <button
          type="button"
          onClick={onRetryMonitor}
          className="px-4 py-2 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold"
        >
          Retry Sync
        </button>
      </div>
    );
  }

  const m = monitorData?.metrics;
  const pm = monitorData?.priorMetrics;
  const dr = monitorData?.dateRange;
  // Search metrics only: undefined when Search Console has no data, so tiles show '-' and not 0.
  const gsc = dr?.source === 'UNAVAILABLE' ? undefined : m;

  const clicksDelta = gsc && pm ? formatPctDelta(gsc.totalClicks, pm.totalClicks) : null;
  const imprDelta = gsc && pm ? formatPctDelta(gsc.totalImpressions, pm.totalImpressions) : null;
  const ctrDelta = gsc && pm ? formatCtrDelta(gsc.avgCtr, pm.avgCtr) : null;
  const posDelta = gsc && pm ? formatPosDelta(gsc.avgPosition, pm.avgPosition) : null;

  const verdicts = monitorData?.verdictDistribution;
  const totalLeads = m?.totalLeads ?? 0;
  const enquiriesHidden = monitorData?.leadsDataSource === 'restricted';
  const offerBands = monitorData?.offerBandDistribution || [];
  const feed = (monitorData?.anonymizedFeed || []).filter(item => {
    const matchesVerdict =
      verdictFilter === 'ALL' ||
      item.verdict.toLowerCase().includes(verdictFilter.toLowerCase());
    const q = leadSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      item.id.toLowerCase().includes(q) ||
      item.offer_bucket.toLowerCase().includes(q) ||
      item.verdict.toLowerCase().includes(q);
    return matchesVerdict && matchesSearch;
  });

  const calcToLeadPct =
    m && m.totalCalculations !== null && m.totalCalculations > 0
      ? ((totalLeads / m.totalCalculations) * 100).toFixed(1)
      : null;

  return (
    <div className="space-y-6">
      {/* 1. Date Horizon Bar */}
      <section className="bg-white rounded-xl border border-[#E5DFD3] p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-lg font-bold text-[#0B1F3A]">
            Search &amp; Marketplace Lead Impact
          </h2>
          <p className="text-xs text-[#475569] mt-0.5">
            Rolling GSC search performance ({dr?.gscLagDays ?? 2}-day Google lag) paired with real Supabase calculator &amp; solicitor match activity
          </p>
        </div>

        <CockpitDateFilter
          dateRangeMeta={dr}
          isLoading={isLoadingMonitor}
          onSelectRange={onSelectDateRange}
        />
      </section>

      {/* 2. Rolling Search Performance 2x2 Grid (aligned with Digest Email) */}
      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
            Search Performance ({dr?.label || 'Last 28 days'})
          </span>
          <span className="font-mono tabular-nums text-[11px] text-[#64748B]">
            {dr?.formatted || 'Loading window'}
            {dr?.priorFormatted ? ` vs ${dr.priorFormatted}` : ''}
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white rounded-xl border border-[#E5DFD3] p-4">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
              Organic Clicks
            </span>
            <span className="block font-mono tabular-nums text-2xl font-bold text-[#0B1F3A] mt-1">
              {gsc ? gsc.totalClicks.toLocaleString('en-GB') : '-'}
            </span>
            <span
              className={`block text-xs font-semibold mt-1 ${
                clicksDelta?.isPositive ? 'text-[#0B1F3A]' : 'text-[#D9603B]'
              }`}
            >
              {clicksDelta ? clicksDelta.label : 'Awaiting GSC'}
            </span>
          </div>

          <div className="bg-white rounded-xl border border-[#E5DFD3] p-4">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
              Impressions
            </span>
            <span className="block font-mono tabular-nums text-2xl font-bold text-[#0B1F3A] mt-1">
              {gsc ? gsc.totalImpressions.toLocaleString('en-GB') : '-'}
            </span>
            <span
              className={`block text-xs font-semibold mt-1 ${
                imprDelta?.isPositive ? 'text-[#0B1F3A]' : 'text-[#D9603B]'
              }`}
            >
              {imprDelta ? imprDelta.label : 'Awaiting GSC'}
            </span>
          </div>

          <div className="bg-white rounded-xl border border-[#E5DFD3] p-4">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
              Average CTR
            </span>
            <span className="block font-mono tabular-nums text-2xl font-bold text-[#0B1F3A] mt-1">
              {gsc ? `${gsc.avgCtr.toFixed(2)}%` : '-'}
            </span>
            <span
              className={`block text-xs font-semibold mt-1 ${
                ctrDelta?.isPositive ? 'text-[#0B1F3A]' : 'text-[#D9603B]'
              }`}
            >
              {ctrDelta ? ctrDelta.label : 'Awaiting GSC'}
            </span>
          </div>

          <div className="bg-white rounded-xl border border-[#E5DFD3] p-4">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
              Average Position
            </span>
            <span className="block font-mono tabular-nums text-2xl font-bold text-[#0B1F3A] mt-1">
              {gsc ? gsc.avgPosition.toFixed(1) : '-'}
            </span>
            <span
              className={`block text-xs font-semibold mt-1 ${
                posDelta?.isPositive ? 'text-[#0B1F3A]' : 'text-[#D9603B]'
              }`}
            >
              {posDelta ? posDelta.label : 'Awaiting GSC'}
            </span>
          </div>
        </div>
      </section>

      {/* 3. Daily Search Console Trend Chart */}
      {monitorData?.timeseries && monitorData.timeseries.length > 0 && (
        <CockpitPerformanceChart
          timeseries={monitorData.timeseries}
          source={dr?.source}
          formattedRange={dr?.formatted}
          totalClicks={m?.totalClicks}
          totalImpressions={m?.totalImpressions}
        />
      )}

      {/* 4. SettlementCheck Marketplace Outcomes */}
      <section className="bg-white rounded-xl border border-[#E5DFD3] p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#E5DFD3]">
          <div>
            <h3 className="font-serif text-lg font-bold text-[#0B1F3A]">
              SettlementCheck Marketplace Outcomes
            </h3>
            <p className="text-xs text-[#475569]">
              Real Supabase telemetry linking organic search demand to calculator completions and SRA solicitor matches
            </p>
          </div>
          <span className="font-mono text-[11px] px-2.5 py-1 rounded bg-[#F7F4EE] border border-[#E5DFD3] text-[#0B1F3A] self-start sm:self-auto">
            {monitorData?.leadsDataSource === 'supabase'
              ? 'Supabase Live'
              : monitorData?.leadsDataSource === 'error'
              ? 'Supabase Error'
              : enquiriesHidden
              ? 'Owner only'
              : 'Supabase Unconfigured'}
          </span>
        </div>

        {/* Marketplace KPI Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3]">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
              Calculator Completions
            </span>
            <span className="block font-mono tabular-nums text-xl font-bold text-[#0B1F3A] mt-1">
              {m?.totalCalculations !== null && m?.totalCalculations !== undefined
                ? m.totalCalculations.toLocaleString('en-GB')
                : 'Not tracked'}
            </span>
            <span className="block text-[11px] text-[#475569]">
              {monitorData?.calculationsSource === 'supabase_experiment_events'
                ? 'From experiment_events'
                : 'No Supabase event rows'}
            </span>
          </div>

          {!enquiriesHidden && (
          <>
          <div className="p-3.5 rounded-lg bg-[#FDF2EE] border border-[#F3C4B5]">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#D9603B]">
              Solicitor Match Requests
            </span>
            <span className="block font-mono tabular-nums text-xl font-bold text-[#D9603B] mt-1">
              {totalLeads.toLocaleString('en-GB')}
            </span>
            <span className="block text-[11px] text-[#475569]">
              {calcToLeadPct ? `${calcToLeadPct}% of calculations` : 'Verified leads table'}
            </span>
          </div>

          <div className="p-3.5 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3]">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
              Gross Offer Value
            </span>
            <span className="block font-mono tabular-nums text-xl font-bold text-[#0B1F3A] mt-1">
              £{(m?.totalGrossOffers ?? 0).toLocaleString('en-GB')}
            </span>
            <span className="block text-[11px] text-[#475569]">
              Across disclosed offers
            </span>
          </div>

          <div className="p-3.5 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3]">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
              Average Offer
            </span>
            <span className="block font-mono tabular-nums text-xl font-bold text-[#0B1F3A] mt-1">
              {totalLeads > 0 ? `£${(m?.avgOffer ?? 0).toLocaleString('en-GB')}` : '-'}
            </span>
            <span className="block text-[11px] text-[#475569]">
              Mean per lead
            </span>
          </div>
          </>
          )}
        </div>

        {/* Verdict Breakdown & Offer-Band Distribution */}
        {enquiriesHidden ? (
          <p className="text-sm text-muted">Figures drawn from enquiries are for the owner only.</p>
        ) : totalLeads === 0 ? (
          <div className="p-4 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3] text-xs text-[#475569]">
            Zero solicitor match requests recorded in Supabase <span className="font-mono">leads</span> for this date range.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Verdict Breakdown */}
            <div className="p-4 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3] space-y-3">
              <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                Verdict Breakdown ({totalLeads} leads)
              </span>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded bg-white border border-[#E5DFD3]">
                  <span className="text-[#475569] block">Below Statutory</span>
                  <strong className="font-mono tabular-nums text-base text-[#D9603B]">
                    {verdicts?.below_statutory ?? 0}
                  </strong>
                </div>
                <div className="p-2.5 rounded bg-white border border-[#E5DFD3]">
                  <span className="text-[#475569] block">Fair / Above Range</span>
                  <strong className="font-mono tabular-nums text-base text-[#0B1F3A]">
                    {verdicts?.fair ?? 0}
                  </strong>
                </div>
                <div className="p-2.5 rounded bg-white border border-[#E5DFD3]">
                  <span className="text-[#475569] block">High Risk / Dispute</span>
                  <strong className="font-mono tabular-nums text-base text-[#A8341F]">
                    {verdicts?.high_risk ?? 0}
                  </strong>
                </div>
                <div className="p-2.5 rounded bg-white border border-[#E5DFD3]">
                  <span className="text-[#475569] block">Other Evaluation</span>
                  <strong className="font-mono tabular-nums text-base text-[#475569]">
                    {verdicts?.other ?? 0}
                  </strong>
                </div>
              </div>
            </div>

            {/* Offer-Band Distribution */}
            <div className="p-4 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3] space-y-3">
              <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                Offer-Band Distribution
              </span>
              <div className="space-y-2">
                {offerBands.map(band => (
                  <div key={band.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#1E293B] font-medium">{band.label}</span>
                      <span className="font-mono tabular-nums text-[#0B1F3A] font-semibold">
                        {band.count} ({band.pct}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[#E5DFD3] overflow-hidden">
                      <div
                        className="h-full bg-[#0B1F3A] rounded-full"
                        style={{ width: `${band.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Anonymised Lead Feed */}
        {totalLeads > 0 && (
          <div className="space-y-3 pt-1">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#0B1F3A]">
                Anonymised Solicitor Match Feed ({feed.length})
              </span>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="search"
                  value={leadSearch}
                  onChange={e => setLeadSearch(e.target.value)}
                  placeholder="Filter offer band or verdict"
                  className="min-h-[36px] px-3 py-1 rounded-lg border border-[#E5DFD3] text-xs text-[#0B1F3A] focus:outline-none focus:ring-2 focus:ring-[#D9603B]"
                />
                <select
                  value={verdictFilter}
                  onChange={e => setVerdictFilter(e.target.value)}
                  className="min-h-[36px] px-3 py-1 rounded-lg border border-[#E5DFD3] text-xs text-[#0B1F3A] bg-white focus:outline-none focus:ring-2 focus:ring-[#D9603B]"
                >
                  <option value="ALL">All Verdicts</option>
                  <option value="below">Below Statutory</option>
                  <option value="fair">Fair</option>
                  <option value="risk">High Risk</option>
                </select>
              </div>
            </div>

            <div className="divide-y divide-[#E5DFD3] border border-[#E5DFD3] rounded-lg overflow-hidden">
              {feed.map(item => (
                <div
                  key={item.id}
                  className="p-3 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-[#0B1F3A]">{item.id}</span>
                    <span className="px-2 py-0.5 rounded bg-[#F7F4EE] border border-[#E5DFD3] font-mono text-[11px] text-[#1E293B]">
                      {item.offer_bucket}
                    </span>
                    <span className="font-mono text-[11px] text-[#D9603B]">{item.verdict}</span>
                  </div>
                  <div className="flex items-center gap-2 font-mono tabular-nums text-[11px] text-[#64748B]">
                    <span className="uppercase">{item.status}</span>
                    <span>
                      {new Date(item.created_at).toLocaleDateString('en-GB', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {monitorData?.complianceNotice && (
          <div className="flex items-center gap-2 text-[11px] text-[#64748B] pt-1">
            <ShieldIcon className="w-3.5 h-3.5 shrink-0" />
            <span>{monitorData.complianceNotice}</span>
          </div>
        )}
      </section>

      {/* 5. GA4 Live Telemetry & CRO Conversion Cards */}
      <CockpitGa4RealtimeCard />
      <CockpitConversionCard />
    </div>
  );
}
