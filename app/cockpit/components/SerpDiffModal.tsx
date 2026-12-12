'use client';

import React, { useState } from 'react';
import {
  calculateSerpPixelWidth,
  SERP_PIXEL_BUDGETS,
} from '@/lib/agentic-engine/tools/serp-pixel-calculator';
import {
  AlertTriangleIcon,
  CheckIcon,
  EditIcon,
  MonitorIcon,
  SmartphoneIcon,
  XIcon,
} from './CockpitIcons';

interface SerpDiffModalProps {
  pkg: any;
  onClose: () => void;
  onApprove: (id: string, deployAsCanary?: boolean) => void;
  onOpenEdit: (pkg: any) => void;
  onOpenReject: (pkg: any) => void;
}

export default function SerpDiffModal({
  pkg,
  onClose,
  onApprove,
  onOpenEdit,
  onOpenReject,
}: SerpDiffModalProps) {
  const [deviceView, setDeviceView] = useState<'desktop' | 'mobile'>('desktop');

  if (!pkg) return null;

  const targetUrl = pkg.targetCanonicalUrl || 'https://settlementcheck.co.uk/calculator/';
  const cleanDomain = 'settlementcheck.co.uk';
  const displayUrl = targetUrl.replace('https://', '');

  const title = pkg.calibratedTitle || 'Settlement Agreement Calculator UK';
  const metaDesc =
    pkg.calibratedMetaDescription ||
    'Calculate your statutory redundancy and settlement entitlement.';
  const titleLen = title.length;
  const metaLen = metaDesc.length;

  const titlePixels = calculateSerpPixelWidth(title, 'title');
  const metaPixels = calculateSerpPixelWidth(metaDesc, 'meta');

  const maxTitlePx =
    deviceView === 'desktop'
      ? SERP_PIXEL_BUDGETS.DESKTOP_TITLE_MAX_PX
      : SERP_PIXEL_BUDGETS.MOBILE_TITLE_MAX_PX;
  const maxMetaPx =
    deviceView === 'desktop'
      ? SERP_PIXEL_BUDGETS.DESKTOP_META_MAX_PX
      : SERP_PIXEL_BUDGETS.MOBILE_META_MAX_PX;

  const titlePxOk =
    titlePixels <= maxTitlePx && titlePixels >= SERP_PIXEL_BUDGETS.DESKTOP_TITLE_MIN_PX;
  const metaPxOk = metaPixels <= maxMetaPx && metaPixels >= 500;

  const existingH1 =
    pkg.livePageSnapshot?.h1 ||
    pkg.targetPageExistingH1 ||
    title.replace(/\s*\|\s*SettlementCheck$/i, '').trim();

  const primaryClusterAnchor = pkg.primaryAnchorQuery || pkg.query;

  return (
    <div className="fixed inset-0 z-50 bg-[#0B1F3A]/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto font-sans">
      <div className="bg-white rounded-2xl max-w-3xl w-full border border-[#E5DFD3] shadow-2xl overflow-hidden my-8 max-h-[90vh] flex flex-col">
        {/* Modal Header */}
        <div className="p-5 sm:p-6 border-b border-[#E5DFD3] bg-[#0B1F3A] text-white flex items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider bg-[#D9603B] text-white">
                {pkg.priority || 'CRITICAL'} PRIORITY
              </span>
              <span className="text-xs text-white/70 font-mono">
                {pkg.actionType || 'META_RECALIBRATION'}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-serif font-bold text-white truncate">
              &ldquo;{pkg.query}&rdquo; - Agent Recommendation Diff
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close diff modal"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 transition-colors"
          >
            <XIcon className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1 text-[#0B1F3A]">
          {/* 1. Google SERP Simulator */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                  Google SERP Snippet Simulator
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#F7F4EE] border border-[#E5DFD3] text-[#475569]">
                  Arial 20px / 14px Pixel Box
                </span>
              </div>
              <div className="flex items-center gap-1 bg-[#EFEAE0] p-1 rounded-lg text-xs font-semibold self-start">
                <button
                  type="button"
                  onClick={() => setDeviceView('desktop')}
                  className={`px-2.5 py-1 rounded-md transition-all inline-flex items-center gap-1.5 ${
                    deviceView === 'desktop'
                      ? 'bg-white shadow-sm text-[#0B1F3A]'
                      : 'text-[#475569]'
                  }`}
                >
                  <MonitorIcon className="w-3.5 h-3.5" />
                  <span>Desktop ({SERP_PIXEL_BUDGETS.DESKTOP_TITLE_MAX_PX}px)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDeviceView('mobile')}
                  className={`px-2.5 py-1 rounded-md transition-all inline-flex items-center gap-1.5 ${
                    deviceView === 'mobile'
                      ? 'bg-white shadow-sm text-[#0B1F3A]'
                      : 'text-[#475569]'
                  }`}
                >
                  <SmartphoneIcon className="w-3.5 h-3.5" />
                  <span>Mobile ({SERP_PIXEL_BUDGETS.MOBILE_TITLE_MAX_PX}px)</span>
                </button>
              </div>
            </div>

            {/* Google Search Card Simulation */}
            <div
              className={`p-4 rounded-xl bg-white border border-[#E5DFD3] space-y-1 ${
                deviceView === 'mobile' ? 'max-w-md mx-auto ring-4 ring-[#F7F4EE]' : ''
              }`}
            >
              <div className="flex items-center gap-2 text-[12px] text-[#202124]">
                <div className="w-5 h-5 rounded-full bg-[#0B1F3A] flex items-center justify-center text-[10px] text-white font-bold">
                  SC
                </div>
                <div className="leading-tight min-w-0">
                  <span className="font-semibold block">{cleanDomain}</span>
                  <span className="text-[11px] text-[#5f6368] truncate block max-w-sm">
                    https://{displayUrl}
                  </span>
                </div>
              </div>

              <h3 className="text-base sm:text-lg font-medium text-[#1a0dab] leading-snug pt-1">
                {title}
              </h3>

              <p className="text-xs sm:text-sm text-[#4d5156] leading-relaxed pt-0.5">
                {metaDesc}
              </p>

              {pkg.faqQuestion && (
                <div className="pt-2 mt-2 border-t border-[#E5DFD3] space-y-1">
                  <span className="text-[11px] font-bold text-[#0B1F3A] block">
                    AI Overview / Direct Answer: {pkg.faqQuestion}
                  </span>
                  <p className="text-[11px] text-[#4d5156] pl-3 leading-normal">
                    {pkg.faqAnswer}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* 2. Pixel Width & Character Budget Meters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-3.5 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-[#64748B] uppercase text-[10px] tracking-wider">
                  Title Bounding Box (Arial 20px)
                </span>
                <span className="px-2 py-0.5 rounded text-[11px] font-mono tabular-nums bg-white border border-[#E5DFD3] text-[#0B1F3A]">
                  {titlePixels}px / {maxTitlePx}px ({titleLen} ch)
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[#E5DFD3] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    titlePixels > maxTitlePx
                      ? 'bg-[#A8341F]'
                      : titlePixels < 320
                      ? 'bg-[#B5802A]'
                      : 'bg-[#0B1F3A]'
                  }`}
                  style={{ width: `${Math.min(100, (titlePixels / maxTitlePx) * 100)}%` }}
                />
              </div>
              <span className="text-[11px] text-[#475569] inline-flex items-center gap-1">
                {titlePixels <= maxTitlePx ? (
                  <>
                    <CheckIcon className="w-3 h-3 text-[#0B1F3A]" />
                    <span>Within {maxTitlePx}px truncation bound ({titlePxOk ? 'optimal' : 'short'})</span>
                  </>
                ) : (
                  <>
                    <AlertTriangleIcon className="w-3 h-3 text-[#A8341F]" />
                    <span>Exceeds {maxTitlePx}px bound</span>
                  </>
                )}
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-[#64748B] uppercase text-[10px] tracking-wider">
                  Meta Bounding Box (Arial 14px)
                </span>
                <span className="px-2 py-0.5 rounded text-[11px] font-mono tabular-nums bg-white border border-[#E5DFD3] text-[#0B1F3A]">
                  {metaPixels}px / {maxMetaPx}px ({metaLen} ch)
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[#E5DFD3] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    metaPixels > maxMetaPx
                      ? 'bg-[#A8341F]'
                      : metaPixels < 500
                      ? 'bg-[#B5802A]'
                      : 'bg-[#0B1F3A]'
                  }`}
                  style={{ width: `${Math.min(100, (metaPixels / maxMetaPx) * 100)}%` }}
                />
              </div>
              <span className="text-[11px] text-[#475569] inline-flex items-center gap-1">
                {metaPixels <= maxMetaPx ? (
                  <>
                    <CheckIcon className="w-3 h-3 text-[#0B1F3A]" />
                    <span>Within {maxMetaPx}px snippet bound ({metaPxOk ? 'optimal' : 'short'})</span>
                  </>
                ) : (
                  <>
                    <AlertTriangleIcon className="w-3 h-3 text-[#A8341F]" />
                    <span>Exceeds {maxMetaPx}px bound</span>
                  </>
                )}
              </span>
            </div>
          </div>

          {/* 3. On-Page DOM Heading Synchronization */}
          <div className="p-4 rounded-xl bg-white border border-[#E5DFD3] space-y-2 text-xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] block">
              DOM Intent Synchronisation &amp; Cannibalisation Shield
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="p-2.5 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3]">
                <span className="text-[10px] text-[#64748B] block font-mono uppercase">
                  Live Page &lt;h1&gt;
                </span>
                <strong className="text-[#0B1F3A] block mt-0.5">{existingH1}</strong>
              </div>
              <div className="p-2.5 rounded-lg bg-[#F7F4EE] border border-[#E5DFD3]">
                <span className="text-[10px] text-[#64748B] block font-mono uppercase">
                  Protected Cluster Anchor
                </span>
                <strong className="text-[#D9603B] block mt-0.5">
                  &ldquo;{primaryClusterAnchor}&rdquo;
                </strong>
              </div>
            </div>
          </div>

          {/* 4. Agent Rationale */}
          <div className="p-4 rounded-xl bg-[#F7F4EE] border border-[#E5DFD3] space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#0B1F3A] block">
              Autonomous Agent Rationale &amp; Strategy
            </span>
            <p className="text-xs text-[#1E293B] leading-relaxed">
              {pkg.adversarialReview?.executiveSummary ||
                pkg.tradeOffSummary?.whyTriggered ||
                `Search query "${pkg.query}" ranks at position ${
                  pkg.position ? Number(pkg.position).toFixed(1) : '14.2'
                } with ${
                  pkg.impressions?.toLocaleString('en-GB') || '0'
                } impressions. Title (${titlePixels}px) and meta (${metaPixels}px) stay within pixel bounds while protecting primary anchor "${primaryClusterAnchor}".`}
            </p>
          </div>
        </div>

        {/* Modal Actions Footer */}
        <div className="p-4 sm:p-5 bg-[#F7F4EE] border-t border-[#E5DFD3] flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onOpenReject(pkg)}
            className="px-4 py-2 rounded-lg border border-[#A8341F]/30 bg-[#F4E1DC] hover:bg-[#F4E1DC]/80 text-xs font-semibold text-[#A8341F] inline-flex items-center gap-1.5"
          >
            <XIcon className="w-3.5 h-3.5" />
            <span>Reject Recommendation</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenEdit(pkg)}
              className="px-4 py-2 rounded-lg border border-[#E5DFD3] bg-white hover:bg-[#EFEAE0] text-xs font-semibold text-[#0B1F3A] inline-flex items-center gap-1.5"
            >
              <EditIcon className="w-3.5 h-3.5" />
              <span>Edit Before Approving</span>
            </button>
            <button
              type="button"
              onClick={() => onApprove(pkg.id, true)}
              className="px-4 py-2 rounded-lg bg-[#0B1F3A] hover:bg-[#1A2F4E] text-white text-xs font-semibold"
            >
              Deploy 14-Day Canary
            </button>
            <button
              type="button"
              onClick={() => onApprove(pkg.id, false)}
              className="px-5 py-2 rounded-lg bg-[#D9603B] hover:bg-[#C24D29] text-white text-xs font-semibold"
            >
              Approve &amp; Deploy Live
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
