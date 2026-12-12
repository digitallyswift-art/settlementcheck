'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/lib/firebase/auth-context';
import type { ConversionImprovementPackage } from '@/lib/agentic-engine/types';
import type { FunnelGroundTruth } from '@/lib/agentic-engine/services/telemetry-reconciliation';
import { AlertTriangleIcon, CheckIcon, ShieldIcon, SlidersIcon } from './CockpitIcons';

interface ConversionApiResponse {
  success: boolean;
  error?: string;
  reconciliation?: FunnelGroundTruth;
  packages: ConversionImprovementPackage[];
}

export default function CockpitConversionCard() {
  const { getIdToken } = useAuth();
  const [data, setData] = useState<ConversionApiResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const getHeaders = useCallback(async () => {
    const token = await getIdToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return headers;
  }, [getIdToken]);

  const fetchPackages = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const headers = await getHeaders();
      const res = await fetch('/api/cockpit/conversion-packages/', {
        cache: 'no-store',
        headers,
      });
      const json: ConversionApiResponse = await res.json();
      if (!res.ok || !json.success) {
        setErrorMsg(json.error || `HTTP ${res.status}`);
        return;
      }
      setData(json);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load conversion packages');
    } finally {
      setLoading(false);
    }
  }, [getHeaders]);

  useEffect(() => {
    fetchPackages();
  }, [fetchPackages]);

  const handleAction = async (packageId: string, action: 'APPROVE' | 'REJECT' | 'ROLLBACK') => {
    try {
      setActionLoadingId(packageId);
      const headers = await getHeaders();
      const res = await fetch('/api/cockpit/conversion-packages/', {
        method: 'POST',
        headers,
        body: JSON.stringify({ packageId, action }),
      });
      const json = await res.json();
      if (json.success) {
        showToast(json.message);
        fetchPackages();
      } else {
        showToast(json.error || 'Action failed');
      }
    } catch (err: any) {
      showToast(err.message || 'Action error');
    } finally {
      setActionLoadingId(null);
    }
  };

  const packages = data?.packages || [];
  const reconciliation = data?.reconciliation;

  return (
    <div className="bg-white p-5 rounded-xl border border-[#E5DFD3] space-y-5 relative overflow-hidden">
      {toastMessage && (
        <div className="absolute top-4 right-4 z-50 bg-[#0B1F3A] text-white text-xs font-mono px-3 py-2 rounded-lg shadow-lg border border-white/10">
          {toastMessage}
        </div>
      )}

      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E5DFD3]">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3] flex items-center justify-center text-[#0B1F3A]">
            <SlidersIcon className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-base font-serif font-bold text-[#0B1F3A] flex flex-wrap items-center gap-2">
              <span>CRO Reconciliation &amp; Conversion Packages</span>
              <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-[#F7F4EE] border border-[#E5DFD3] text-[#475569] font-semibold">
                Gated Agent Fleet
              </span>
            </h3>
            <p className="text-xs text-[#64748B]">
              Deterministic statistical gate (N &ge; 250, p &lt; 0.05) and 48h settled reconciliation
            </p>
          </div>
        </div>

        {reconciliation && (
          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold flex items-center gap-1.5 border ${
                reconciliation.metrics.corporateProxyIndex === 'HIGH_ENTERPRISE'
                  ? 'bg-[#F4ECD7] text-[#8A5F16] border-[#B5802A]/40'
                  : 'bg-[#F7F4EE] text-[#0B1F3A] border-[#E5DFD3]'
              }`}
            >
              <ShieldIcon className="w-3.5 h-3.5" />
              <span>
                Loss Ratio: {reconciliation.metrics.telemetryLossRatio} ({reconciliation.metrics.clientTrackingFidelityPct}% client fidelity)
              </span>
            </span>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-lg bg-[#F4E1DC] border border-[#A8341F]/30 text-xs text-[#A8341F] flex items-center gap-2">
          <AlertTriangleIcon className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Ground-Truth Reconciliation Numbers (No Hardcoded Funnel Percentages) */}
      {reconciliation && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3]">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
              Settled Sessions (GA4)
            </span>
            <span className="block font-mono tabular-nums text-lg font-bold text-[#0B1F3A] mt-0.5">
              {reconciliation.ga4.sessions.toLocaleString('en-GB')}
            </span>
          </div>
          <div className="p-3 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3]">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
              Calc Events (GA4)
            </span>
            <span className="block font-mono tabular-nums text-lg font-bold text-[#0B1F3A] mt-0.5">
              {reconciliation.ga4.calcCompletedEvents.toLocaleString('en-GB')}
            </span>
          </div>
          <div className="p-3 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3]">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
              Lead Events (GA4)
            </span>
            <span className="block font-mono tabular-nums text-lg font-bold text-[#0B1F3A] mt-0.5">
              {reconciliation.ga4.leadCompletedEvents.toLocaleString('en-GB')}
            </span>
          </div>
          <div className="p-3 rounded-lg bg-[#FDF2EE] border border-[#F3C4B5]">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.06em] text-[#D9603B]">
              Verified DB Leads
            </span>
            <span className="block font-mono tabular-nums text-lg font-bold text-[#D9603B] mt-0.5">
              {reconciliation.supabase.leadsCount.toLocaleString('en-GB')}
            </span>
          </div>
        </div>
      )}

      {/* Staged Conversion Improvement Packages */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#0B1F3A] font-mono">
            Staged Conversion Packages ({packages.length})
          </h4>
          <button
            type="button"
            onClick={() => fetchPackages()}
            disabled={loading}
            className="text-xs text-[#0B1F3A] hover:text-[#D9603B] font-semibold underline"
          >
            {loading ? 'Evaluating' : 'Re-scan Funnel'}
          </button>
        </div>

        {packages.length === 0 ? (
          <div className="p-6 rounded-xl border border-dashed border-[#E5DFD3] bg-[#F7F4EE] text-center space-y-1.5">
            <p className="text-xs text-[#1E293B] font-semibold">
              Zero statistically significant funnel leaks detected in the current settled window.
            </p>
            <p className="text-[11px] text-[#64748B]">
              Statistical gate holds recommendations until N &ge; 250 and p &lt; 0.05.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {packages.map(pkg => {
              const isApplied = pkg.status === 'APPLIED';
              const isRejected = pkg.status === 'REJECTED';
              const isLoading = actionLoadingId === pkg.id;

              return (
                <div
                  key={pkg.id}
                  className={`p-4 rounded-xl border transition-all space-y-4 ${
                    isApplied
                      ? 'border-[#0B1F3A] bg-[#F7F4EE]'
                      : isRejected
                      ? 'border-[#E5DFD3] bg-[#F8FAFC] opacity-70'
                      : 'border-[#E5DFD3] bg-white'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#0B1F3A]">{pkg.id}</span>
                      <span className="px-2 py-0.5 rounded bg-[#F7F4EE] border border-[#E5DFD3] text-[10px] font-mono font-medium text-[#0B1F3A]">
                        {pkg.category}
                      </span>
                      <span className="font-mono text-xs text-[#D9603B]">{pkg.targetRoute}</span>
                    </div>

                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold self-start sm:self-auto ${
                        isApplied
                          ? 'bg-[#0B1F3A] text-white'
                          : isRejected
                          ? 'bg-[#E5DFD3] text-[#475569]'
                          : 'bg-[#FDF2EE] text-[#D9603B] border border-[#F3C4B5]'
                      }`}
                    >
                      {pkg.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-2.5 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3] text-[11px] font-mono tabular-nums">
                    <div>
                      <span className="text-[#64748B] block text-[10px]">Sample Size</span>
                      <strong className="text-[#0B1F3A]">N = {pkg.metrics.sampleSize}</strong>
                    </div>
                    <div>
                      <span className="text-[#64748B] block text-[10px]">P-Value</span>
                      <strong className="text-[#0B1F3A]">p = {pkg.metrics.pValue}</strong>
                    </div>
                    <div>
                      <span className="text-[#64748B] block text-[10px]">Z-Score</span>
                      <strong className="text-[#0B1F3A]">Z = {pkg.metrics.zScore}</strong>
                    </div>
                    <div>
                      <span className="text-[#64748B] block text-[10px]">Est. Recovery</span>
                      <strong className="text-[#D9603B]">
                        +{pkg.metrics.estimatedRecoverableLeads} leads/mo
                      </strong>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="p-3 rounded-lg bg-white border border-[#E5DFD3] space-y-1">
                      <span className="text-[#0B1F3A] font-semibold text-[11px] block">
                        Adversarial Agent Consensus
                      </span>
                      <p className="text-[#475569] text-xs leading-relaxed">
                        {pkg.adversarialAnalysis.synthesizedInsight}
                      </p>
                    </div>

                    <div className="p-3 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3] space-y-2">
                      <span className="text-[10px] font-mono text-[#64748B] uppercase font-bold block">
                        Proposed Replacement Diff
                      </span>
                      <div className="space-y-1">
                        <div className="text-[#A8341F] bg-[#F4E1DC] p-2 rounded font-mono text-[11px] line-through">
                          - {pkg.proposedDiff.currentTextOrCta}
                        </div>
                        <div className="text-[#0B1F3A] bg-white border border-[#E5DFD3] p-2 rounded font-mono text-[11px] font-medium">
                          + {pkg.proposedDiff.proposedReplacement}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#475569] pt-1 border-t border-[#E5DFD3]">
                        <span>
                          Statutory Basis: <strong>{pkg.regulatorySignoff.statutoryBasis}</strong>
                        </span>
                        <span className="text-[#0B1F3A] font-bold inline-flex items-center gap-1">
                          <CheckIcon className="w-3 h-3" />
                          <span>SRA &amp; CAP Code Verified</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1 border-t border-[#E5DFD3]">
                    {!isApplied && !isRejected && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleAction(pkg.id, 'REJECT')}
                          disabled={isLoading}
                          className="px-3 py-1.5 rounded-lg border border-[#E5DFD3] text-xs text-[#0B1F3A] hover:bg-[#F7F4EE]"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAction(pkg.id, 'APPROVE')}
                          disabled={isLoading}
                          className="px-4 py-1.5 rounded-lg bg-[#0B1F3A] text-white text-xs font-semibold hover:bg-[#1A2F4E]"
                        >
                          {isLoading ? 'Deploying' : 'Approve & Deploy'}
                        </button>
                      </>
                    )}

                    {isApplied && (
                      <button
                        type="button"
                        onClick={() => handleAction(pkg.id, 'ROLLBACK')}
                        disabled={isLoading}
                        className="px-3 py-1.5 rounded-lg border border-[#A8341F]/40 bg-[#F4E1DC] text-xs font-semibold text-[#A8341F]"
                      >
                        Rollback Canary
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
