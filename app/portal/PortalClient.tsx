'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { trackClientEvent } from '@/lib/telemetry';
import { getVerdict } from '@/lib/calculations';
import { STATUTORY_RATES_2026_27, VENTO_BANDS_2026_27 } from '@/lib/statutory-rates';
import {
  SANDBOX_DEMO_TOKEN,
  SANDBOX_DOSSIERS,
  getSandboxMatterOverrides,
  setSandboxMatterOverride,
  MatterStage,
} from '@/lib/portal-sandbox';
import { CLAIM_HOLD_LABEL, CLAIM_HOLD_HOURS_NOTE } from '@/lib/leads/claim-hold';
import type { PortalMatterView } from '@/lib/leads/portal-matter-view';

export interface PortalInitialSession {
  authenticated: boolean;
  isDemo: boolean;
  firmId?: string;
  firmName?: string;
  sraNumber?: string;
  email?: string;
  officePostcode?: string;
  coverageRadiusMiles?: number;
  exclusiveOutwardCodes?: string[];
  territoryLabel?: string;
}

interface PortalMatter {
  id: string;
  detailsShared: boolean;
  clientName: string;
  email?: string | null;
  phone: string;
  postcode: string;
  cityArea: string;
  employerName?: string;
  employerNameSource?: 'draft_extracted' | 'employee_provided';
  signingDeadlineLabel: string;
  isUrgentDeadline: boolean;
  hasDraftAgreement: boolean;
  clientGoal: 'Negotiate Higher' | 'Fast s.203 Sign-Off';
  disputeReasonLabel: string;
  salary: number;
  yearsOfService: number | null;
  age: number | null;
  employerOffer: number;
  effectiveOffer: number;
  offerIncludesNotice: boolean;
  statutoryFloor: number | null;
  redundancyAssumesAge: boolean;
  noticeAssumed: boolean;
  taxFreeAmount: number | null;
  taxableExcess: number | null;
  employerLegalFee: number | null;
  captiveSteering: boolean;
  status: 'locked' | 'offered' | 'claimed' | 'released' | 'completed' | 'expired';
  releaseReason?: string;
  stage?: MatterStage;
  expiresAt?: string;
  timeRemainingSec?: number;
  receivedAt: string;
}

function fromLiveMatter(m: PortalMatterView): PortalMatter {
  return {
    id: m.id,
    detailsShared: m.detailsShared,
    clientName: m.clientName,
    email: m.email,
    phone: m.phone || '',
    postcode: m.postcode,
    cityArea: m.cityArea,
    employerName: m.employerName,
    employerNameSource: m.employerNameSource,
    signingDeadlineLabel: m.signingDeadlineLabel,
    isUrgentDeadline: m.isUrgentDeadline,
    hasDraftAgreement: m.hasDraftAgreement,
    clientGoal: m.clientGoal,
    disputeReasonLabel: m.disputeReasonLabel,
    salary: m.salary,
    yearsOfService: m.yearsOfService,
    age: m.age,
    employerOffer: m.employerOffer,
    effectiveOffer: m.effectiveOffer,
    offerIncludesNotice: m.offerIncludesNotice,
    statutoryFloor: m.statutoryFloor,
    redundancyAssumesAge: m.redundancyAssumesAge,
    noticeAssumed: m.noticeAssumed,
    taxFreeAmount: m.taxFreeAmount,
    taxableExcess: m.taxableExcess,
    employerLegalFee: m.employerLegalFee,
    captiveSteering: m.captiveSteering,
    status: m.status,
    releaseReason: m.releaseReason,
    stage: m.stage,
    expiresAt: m.expiresAt,
    timeRemainingSec: m.timeRemainingSec,
    receivedAt: m.receivedAt,
  };
}

/**
 * Deterministically computes Portal matter financials directly from lib/calculations.ts
 * (exact same statutory engine as /calculator/, /results/, and /dossier/review/[id]/).
 * Zero hardcoded statutory floors or fabricated counter-targets.
 */
function buildInitialMatters(): PortalMatter[] {
  const configs: Array<{
    id: keyof typeof SANDBOX_DOSSIERS;
    cityArea: string;
    disputeReasonLabel: string;
    isUrgentDeadline: boolean;
    captiveSteering: boolean;
    initialStatus: 'locked' | 'claimed' | 'completed';
    stage?: MatterStage;
    timeRemainingSec?: number;
    receivedAt: string;
  }> = [
    {
      id: 'dossier_live_bristol_01',
      cityArea: 'Clifton, Bristol',
      disputeReasonLabel: 'Redundancy (Nominated Firm Steering)',
      isUrgentDeadline: true,
      captiveSteering: true,
      initialStatus: 'locked',
      // Illustrative hold with about 3 hours of working time left
      timeRemainingSec: 3 * 3600 + 12 * 60,
      receivedAt: '8 mins ago',
    },
    {
      id: 'dossier_live_london_02',
      cityArea: 'Harbourside, Bristol',
      disputeReasonLabel: 'Unfair Dismissal / PIP Exit',
      isUrgentDeadline: true,
      captiveSteering: false,
      initialStatus: 'claimed',
      stage: 'conflict_cleared',
      receivedAt: '2 hours ago',
    },
    {
      id: 'dossier_live_clifton_03',
      cityArea: 'Redland, Bristol',
      disputeReasonLabel: 'Senior Redundancy Compromise',
      isUrgentDeadline: false,
      captiveSteering: false,
      initialStatus: 'completed',
      stage: 'signed_billed',
      receivedAt: 'Yesterday',
    },
  ];

  return configs.map(cfg => {
    const fixture = SANDBOX_DOSSIERS[cfg.id];
    const ctx = fixture.matterContext;
    const months = Math.floor(ctx.yearsOfService * 12);
    const reason = ctx.disputeReason || 'redundancy';
    const verdict = getVerdict(
      ctx.salary,
      months,
      ctx.age,
      ctx.employerOffer,
      reason,
      ctx.isDiscrimination ? 'yes' : 'no',
      ctx.noticeWeeks ?? 0,
      'GB',
      ctx.offerIncludesNotice ?? true
    );

    return {
      id: fixture.dossierId,
      detailsShared: cfg.initialStatus !== 'locked',
      clientName: `${ctx.firstName || ''} ${ctx.lastName || ''}`.trim(),
      email: ctx.email || null,
      phone: ctx.phone || '',
      postcode: ctx.postcode || '',
      cityArea: cfg.cityArea,
      employerName: fixture.employerName,
      employerNameSource: fixture.employerNameSource,
      signingDeadlineLabel: fixture.signingDeadlineLabel,
      isUrgentDeadline: cfg.isUrgentDeadline,
      hasDraftAgreement: fixture.hasDraftAgreement,
      clientGoal: fixture.clientGoal,
      disputeReasonLabel: cfg.disputeReasonLabel,
      salary: ctx.salary,
      yearsOfService: ctx.yearsOfService,
      age: ctx.age,
      employerOffer: ctx.employerOffer,
      effectiveOffer: verdict.effectiveOffer,
      offerIncludesNotice: verdict.offerIncludesNotice,
      statutoryFloor: verdict.minimum,
      redundancyAssumesAge: false,
      noticeAssumed: false,
      taxFreeAmount: verdict.taxFreeAmount,
      taxableExcess: verdict.taxableTermination,
      employerLegalFee: ctx.employerOfferedLegalFee ?? null,
      captiveSteering: cfg.captiveSteering,
      status: cfg.initialStatus,
      stage: cfg.stage,
      timeRemainingSec: cfg.timeRemainingSec,
      receivedAt: cfg.receivedAt,
    };
  });
}

const INITIAL_MATTERS: PortalMatter[] = buildInitialMatters();

const STAGE_OPTIONS: Array<{ id: MatterStage; label: string }> = [
  { id: 'conflict_cleared', label: '1. Conflict cleared' },
  { id: 'client_called', label: '2. Client spoken to' },
  { id: 'advice_issued', label: '3. Advice issued' },
  { id: 'signed_billed', label: '4. Completed' },
];

const RELEASE_REASONS: Array<{ label: string; detail: string }> = [
  { label: 'SRA Conflict of Interest', detail: 'Counterparty is an existing or former firm client (0% SLA impact)' },
  { label: 'At Capacity Today', detail: 'Unable to meet the client signing deadline right now' },
  { label: 'Outside Specialism', detail: 'Matter requires a different employment sub-specialism' },
];

const STATUTORY_WP_CARDS = [
  {
    id: 'era_caps',
    title: 'ERA 1996 Statutory Caps (2026/27)',
    citation: 'Employment Rights Act 1996 ss.86, 162, 124',
    metrics: [
      { label: 'Weekly Pay Cap (GB)', value: `£${STATUTORY_RATES_2026_27.weeklyCapGB}/wk` },
      { label: 'Weekly Pay Cap (NI)', value: `£${STATUTORY_RATES_2026_27.weeklyCapNI}/wk` },
      { label: 'Max Basic Award / SRP', value: `£${STATUTORY_RATES_2026_27.maxBasicAwardGB.toLocaleString('en-GB')}` },
      { label: 'Compensatory Cap (GB)', value: `None from 1 Jan 2027 (£${STATUTORY_RATES_2026_27.compensatoryAwardLimitGB.toLocaleString('en-GB')} before)` },
    ],
    wpClause: `For the avoidance of doubt, under the Employment Rights (Increase of Limits) Order effective 6 April 2026, the statutory weekly pay cap is £${STATUTORY_RATES_2026_27.weeklyCapGB} (GB), the maximum basic award / statutory redundancy payment is £${STATUTORY_RATES_2026_27.maxBasicAwardGB.toLocaleString('en-GB')}, and the unfair dismissal compensatory award is uncapped where the effective date of termination is on or after 1 January 2027 (Employment Rights Act 2025 s.25), having been capped at £${STATUTORY_RATES_2026_27.compensatoryAwardLimitGB.toLocaleString('en-GB')} or 52 weeks' pay for earlier terminations. Any settlement offer must reflect these statutory baselines alongside accrued contractual notice under ERA 1996 s.86.`,
  },
  {
    id: 'vento_bands',
    title: 'Equality Act 2010 Vento Bands (2026/27)',
    citation: 'Presidential Guidance (Ninth Addendum, 6 April 2026)',
    metrics: [
      { label: 'Lower Band', value: `£${VENTO_BANDS_2026_27.lowerMin.toLocaleString('en-GB')} - £${VENTO_BANDS_2026_27.lowerMax.toLocaleString('en-GB')}` },
      { label: 'Middle Band', value: `£${VENTO_BANDS_2026_27.middleMin.toLocaleString('en-GB')} - £${VENTO_BANDS_2026_27.middleMax.toLocaleString('en-GB')}` },
      { label: 'Upper Band', value: `£${VENTO_BANDS_2026_27.upperMin.toLocaleString('en-GB')} - £${VENTO_BANDS_2026_27.upperMax.toLocaleString('en-GB')}` },
      { label: 'Exceptional Cases', value: `£${VENTO_BANDS_2026_27.exceptionalMin.toLocaleString('en-GB')}+` },
    ],
    wpClause: `Should this matter proceed to the Employment Tribunal under the Equality Act 2010, compensation is uncapped and injury to feelings is assessed under the Presidential Guidance Ninth Addendum (applicable from 6 April 2026): Lower Band £${VENTO_BANDS_2026_27.lowerMin.toLocaleString('en-GB')} to £${VENTO_BANDS_2026_27.lowerMax.toLocaleString('en-GB')}, Middle Band £${VENTO_BANDS_2026_27.middleMin.toLocaleString('en-GB')} to £${VENTO_BANDS_2026_27.middleMax.toLocaleString('en-GB')}, and Upper Band £${VENTO_BANDS_2026_27.upperMin.toLocaleString('en-GB')} to £${VENTO_BANDS_2026_27.upperMax.toLocaleString('en-GB')}.`,
  },
  {
    id: 'itepa_tax',
    title: 'Termination Tax & Employer NIC (ITEPA 2003)',
    citation: 'ITEPA 2003 ss.402D (PENP) & 403',
    metrics: [
      { label: 'Tax-Free Exemption', value: `£${STATUTORY_RATES_2026_27.taxFreeLimit.toLocaleString('en-GB')}` },
      { label: 'Employer Class 1A NIC', value: `${(STATUTORY_RATES_2026_27.employerClass1ANICRate * 100).toFixed(1)}% (>£30k)` },
      { label: 'Employee NIC (>£30k)', value: '0% (Exempt)' },
      { label: 'PILON / PENP Tax', value: 'Taxed as earnings' },
    ],
    wpClause: `Under ITEPA 2003 s.403, genuinely ex-gratia termination compensation up to £${STATUTORY_RATES_2026_27.taxFreeLimit.toLocaleString('en-GB')} may be paid free of income tax and NIC, whereas Post-Employment Notice Pay (PENP) under s.402D must be separated and taxed as earnings. Termination payments above £30,000 attract Employer Class 1A NIC at ${(STATUTORY_RATES_2026_27.employerClass1ANICRate * 100).toFixed(1)}%, making employer pension contributions an efficient structuring option where agreed.`,
  },
  {
    id: 's203_fee_parity',
    title: 'Section 203(3) Advice & 10-Day Guideline',
    citation: 'ERA 1996 s.203(3) & ACAS Code of Practice (Para 12)',
    metrics: [
      { label: 'Statutory Requirement', value: 'Independent Adviser' },
      { label: 'ACAS Guideline Window', value: '10 Calendar Days' },
      { label: 'Fee Contribution', value: 'Customary, not required' },
      { label: 'Adviser Independence', value: 'ERA 1996 s.203(3B)' },
    ],
    wpClause: `To satisfy Section 203(3) of the Employment Rights Act 1996, our client must receive advice from a relevant independent adviser, and has chosen to instruct this firm. The Acas Code of Practice on settlement agreements says a minimum of 10 calendar days should be allowed to consider the formal written terms, unless the parties agree otherwise. Please confirm the time allowed for review, and that any contribution to legal fees applies whichever independent adviser our client uses.`,
  },
];

type PortalTab = 'pipeline' | 'territory' | 'statutes' | 'settings';
type StatusFilter = 'all' | 'locked' | 'claimed' | 'completed';

// Unified button classes across the entire Portal (consistent height, radius, font weight)
const BTN_PRIMARY_CORAL =
  'inline-flex items-center justify-center gap-2 h-11 px-4 rounded-lg bg-[#D9603B] hover:bg-[#C24D29] text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer';
const BTN_PRIMARY_NAVY =
  'inline-flex items-center justify-center gap-2 h-11 px-4 rounded-lg bg-[#0B1F3A] hover:bg-[#0B1F3A]/90 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer';
const BTN_SECONDARY =
  'inline-flex items-center justify-center gap-2 h-11 px-4 rounded-lg bg-white hover:bg-[#F7F4EE] border border-[#0B1F3A]/20 text-[#0B1F3A] text-sm font-semibold shadow-sm transition-colors cursor-pointer';
const BTN_GHOST_RELEASE =
  'inline-flex items-center justify-center gap-1.5 h-11 px-3 rounded-lg bg-transparent hover:bg-[#D9603B]/10 text-[#0B1F3A]/75 hover:text-[#D9603B] text-sm font-medium transition-colors cursor-pointer';

export default function PortalClient({
  initialSession,
}: {
  initialSession?: PortalInitialSession;
}) {
  const [session, setSession] = useState<PortalInitialSession>(
    initialSession ?? { authenticated: false, isDemo: false }
  );
  const isAuthenticated = session.authenticated;
  const isDemoMode = session.isDemo;

  const [authStep, setAuthStep] = useState<'email' | 'otp'>('email');
  const [workEmail, setWorkEmail] = useState(initialSession?.email || '');
  const [otpCode, setOtpCode] = useState('');
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  const [activeTab, setActiveTab] = useState<PortalTab>('pipeline');
  const [matters, setMatters] = useState<PortalMatter[]>(() =>
    initialSession?.isDemo ? INITIAL_MATTERS : []
  );
  const [mattersLoading, setMattersLoading] = useState<boolean>(
    Boolean(initialSession?.authenticated && !initialSession?.isDemo)
  );
  const [mattersError, setMattersError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [updatingStageId, setUpdatingStageId] = useState<string | null>(null);
  const [releasingId, setReleasingId] = useState<string | null>(null);
  const [copiedClauseId, setCopiedClauseId] = useState<string | null>(null);

  const [webhookUrl, setWebhookUrl] = useState('https://app.clio.com/api/v4/webhooks/sc_intake');
  const [isSaved, setIsSaved] = useState(false);
  const [slaAlertsEnabled, setSlaAlertsEnabled] = useState(true);

  const loadLiveMatters = useCallback(async () => {
    setMattersLoading(true);
    setMattersError(null);
    try {
      const res = await fetch('/api/portal/matters/', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        if (res.status === 401) {
          setSession({ authenticated: false, isDemo: false });
          setMatters([]);
          return;
        }
        setMattersError(data.error || 'Could not load assigned matters. Please reload the page.');
        return;
      }
      const list = Array.isArray(data.matters) ? (data.matters as PortalMatterView[]).map(fromLiveMatter) : [];
      setMatters(list);
    } catch {
      setMattersError('Network error while loading matters. Please check your connection and retry.');
    } finally {
      setMattersLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('demo') === 'true' && !isDemoMode) {
        setSession({ authenticated: true, isDemo: true });
      }
    }
  }, [isDemoMode]);

  useEffect(() => {
    if (!isAuthenticated) return;
    if (isDemoMode) {
      const overrides = getSandboxMatterOverrides();
      setMatters(
        INITIAL_MATTERS.map(m => {
          const ov = overrides[m.id];
          if (!ov) return m;
          return {
            ...m,
            status: ov.status ?? m.status,
            detailsShared: (ov.status ?? m.status) !== 'locked',
            releaseReason: ov.releaseReason ?? m.releaseReason,
            stage: ov.stage ?? m.stage,
            timeRemainingSec: ov.status && ov.status !== 'locked' ? undefined : m.timeRemainingSec,
          };
        })
      );
      setMattersLoading(false);
      setMattersError(null);
    } else {
      loadLiveMatters();
    }
  }, [isAuthenticated, isDemoMode, loadLiveMatters]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const interval = setInterval(() => {
      setMatters(prev =>
        prev.map(m => {
          if (m.status !== 'locked' && m.status !== 'offered') return m;
          if (m.expiresAt) {
            const left = Math.max(0, Math.floor((Date.parse(m.expiresAt) - Date.now()) / 1000));
            return { ...m, timeRemainingSec: left };
          }
          if (typeof m.timeRemainingSec === 'number' && m.timeRemainingSec > 0) {
            return { ...m, timeRemainingSec: m.timeRemainingSec - 1 };
          }
          return m;
        })
      );
    }, 1000);
    return () => clearInterval(interval);
  }, [isAuthenticated]);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsVerifying(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      const res = await fetch('/api/portal/auth/request-otp/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: workEmail.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setAuthError(data.error || 'Could not send sign-in code. Check your firm email and try again.');
        return;
      }
      setAuthNotice(
        data.message || 'If your firm email is active on the SettlementCheck panel, a 6-digit sign-in code has been sent.'
      );
      setAuthStep('otp');
    } catch {
      setAuthError('Network error while requesting sign-in code. Please try again.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsVerifying(true);
    setAuthError(null);
    try {
      const cleanCode = otpCode.trim().replace(/\s/g, '');
      const res = await fetch('/api/portal/auth/verify-otp/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: workEmail.trim(), code: cleanCode }),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.session) {
        setAuthError(data.error || 'That code is invalid or has expired. Request a fresh code and try again.');
        return;
      }
      setSession(data.session as PortalInitialSession);
      setOtpCode('');
      setAuthNotice(null);
    } catch {
      setAuthError('Network error while verifying sign-in code. Please try again.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleSignOut = async () => {
    if (!isDemoMode) {
      try {
        await fetch('/api/portal/auth/logout/', { method: 'POST' });
      } catch {
        // Proceed with local sign-out
      }
    }
    setSession({ authenticated: false, isDemo: false });
    setMatters([]);
    setActiveTab('pipeline');
    setAuthStep('email');
    setOtpCode('');
    setAuthNotice(null);
    setAuthError(null);
  };

  const handleQuickClaim = async (matterId: string) => {
    setClaimingId(matterId);
    setActionError(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const bodyPayload: Record<string, unknown> = { dossierId: matterId };
      if (isDemoMode) {
        headers['x-claim-token'] = SANDBOX_DEMO_TOKEN;
        bodyPayload.claimToken = SANDBOX_DEMO_TOKEN;
      }

      const res = await fetch('/api/portal/claim/', {
        method: 'POST',
        headers,
        body: JSON.stringify(bodyPayload),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (isDemoMode) {
          setSandboxMatterOverride(matterId, { status: 'claimed', stage: 'conflict_cleared' });
          setMatters(prev =>
            prev.map(m =>
              m.id === matterId
                ? { ...m, status: 'claimed', detailsShared: true, stage: 'conflict_cleared', timeRemainingSec: undefined }
                : m
            )
          );
        } else {
          await loadLiveMatters();
        }
      } else {
        setActionError(data.message || data.error || 'Could not accept this matter. Reload and try again.');
      }
    } catch {
      setActionError('Network error while accepting this matter. Please retry.');
    } finally {
      setClaimingId(null);
    }
  };

  const handleReleaseMatter = async (matterId: string, reason: string) => {
    setActionError(null);
    if (isDemoMode) {
      setSandboxMatterOverride(matterId, { status: 'released', releaseReason: reason });
      setMatters(prev =>
        prev.map(m =>
          m.id === matterId
            ? { ...m, status: 'released', releaseReason: reason, timeRemainingSec: undefined }
            : m
        )
      );
      setReleasingId(null);
      trackClientEvent('portal_matter_released', { matter_id: matterId, reason });
      return;
    }

    setUpdatingStageId(matterId);
    try {
      const res = await fetch(`/api/portal/matters/${encodeURIComponent(matterId)}/stage/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'release', reason }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setActionError(data.error || 'Could not release this matter. Please try again.');
        return;
      }
      if (data.matter) {
        const updated = fromLiveMatter(data.matter as PortalMatterView);
        setMatters(prev => prev.map(m => (m.id === matterId ? updated : m)));
      } else {
        await loadLiveMatters();
      }
      setReleasingId(null);
    } catch {
      setActionError('Network error while releasing this matter. Please retry.');
    } finally {
      setUpdatingStageId(null);
    }
  };

  const handleStageChange = async (matterId: string, stage: MatterStage) => {
    setActionError(null);
    if (isDemoMode) {
      const nextStatus = stage === 'signed_billed' ? 'completed' : 'claimed';
      setSandboxMatterOverride(matterId, { status: nextStatus, stage });
      setMatters(prev =>
        prev.map(m => (m.id === matterId ? { ...m, stage, status: nextStatus } : m))
      );
      return;
    }

    setUpdatingStageId(matterId);
    try {
      const res = await fetch(`/api/portal/matters/${encodeURIComponent(matterId)}/stage/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: stage }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setActionError(data.error || 'Could not update matter stage. Please try again.');
        return;
      }
      if (data.matter) {
        const updated = fromLiveMatter(data.matter as PortalMatterView);
        setMatters(prev => prev.map(m => (m.id === matterId ? updated : m)));
      } else {
        await loadLiveMatters();
      }
    } catch {
      setActionError('Network error while updating stage. Please retry.');
    } finally {
      setUpdatingStageId(null);
    }
  };

  const handleCopyClause = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedClauseId(id);
    setTimeout(() => setCopiedClauseId(null), 2200);
  };

  const handleSaveWebhook = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 3000);
  };

  const formatCountdown = (sec?: number) => {
    const safe = Math.max(0, sec ?? 0);
    const h = Math.floor(safe / 3600);
    const m = Math.floor((safe % 3600) / 60);
    const s = safe % 60;
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const lockedCount = useMemo(
    () => matters.filter(m => m.status === 'locked' || m.status === 'offered').length,
    [matters]
  );
  const claimedCount = useMemo(() => matters.filter(m => m.status === 'claimed').length, [matters]);
  const completedCount = useMemo(() => matters.filter(m => m.status === 'completed').length, [matters]);
  const employerFeesOfferedTotal = useMemo(
    () =>
      matters
        .filter(m => m.status === 'locked' || m.status === 'offered' || m.status === 'claimed')
        .reduce((sum, m) => sum + (m.employerLegalFee ?? 0), 0),
    [matters]
  );
  const urgentDeadlineCount = useMemo(
    () =>
      matters.filter(
        m => (m.status === 'locked' || m.status === 'offered' || m.status === 'claimed') && m.isUrgentDeadline
      ).length,
    [matters]
  );

  const filteredMatters = useMemo(() => {
    return matters.filter(m => {
      if (statusFilter === 'locked') {
        if (m.status !== 'locked' && m.status !== 'offered') return false;
      } else if (statusFilter !== 'all' && m.status !== statusFilter) {
        return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        m.clientName.toLowerCase().includes(q) ||
        (m.employerName || '').toLowerCase().includes(q) ||
        m.postcode.toLowerCase().includes(q) ||
        m.disputeReasonLabel.toLowerCase().includes(q) ||
        m.cityArea.toLowerCase().includes(q)
      );
    });
  }, [matters, statusFilter, searchQuery]);

  const allNavItems: Array<{ id: PortalTab; label: string; shortLabel: string; badge?: number; demoOnly?: boolean; icon: React.ReactNode }> = [
    {
      id: 'pipeline',
      label: 'Instruction Queue',
      shortLabel: 'Queue',
      badge: lockedCount > 0 ? lockedCount : undefined,
      icon: (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 12h-6l-2 3h-4l-2-3H2" />
          <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
        </svg>
      ),
    },
    {
      id: 'territory',
      label: 'Territory & SLA',
      shortLabel: 'Territory',
      icon: (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
          <circle cx="12" cy="10" r="3" />
        </svg>
      ),
    },
    {
      id: 'statutes',
      label: 'Statutory & Vento',
      shortLabel: 'Statutes',
      icon: (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
        </svg>
      ),
    },
    {
      id: 'settings',
      label: 'PMS & Alerts',
      shortLabel: 'Settings',
      demoOnly: true,
      icon: (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      ),
    },
  ];
  const navItems = isDemoMode ? allNavItems : allNavItems.filter(item => !item.demoOnly);

  // ── Login Gate ─────────────────────────────────────────────────────────────
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#F7F4EE] flex flex-col justify-center items-center px-4 py-8">
        <div className="w-full max-w-md bg-white border border-[#E2DCCE] rounded-2xl p-6 sm:p-8 shadow-sm">
          <div className="text-center mb-6">
            <Link href="/" className="font-serif text-2xl sm:text-3xl font-bold tracking-tight inline-block mb-3">
              <span className="text-[#D9603B]">Settlement</span>
              <span className="text-[#0B1F3A]">Check</span>
            </Link>
            <div className="block mb-3">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0B1F3A]/5 border border-[#0B1F3A]/15 text-xs font-mono font-semibold text-[#0B1F3A]">
                <span className="w-2 h-2 rounded-full bg-[#D9603B] inline-block animate-pulse" />
                SRA Law Firm Partner Portal
              </span>
            </div>
            <h1 className="text-2xl font-serif font-bold text-[#0B1F3A] leading-tight">
              Solicitor Portal
            </h1>
            <p className="text-sm text-[#0B1F3A]/75 mt-2 leading-relaxed">
              Invite-only access for active SRA panel firms via one-time email code.
            </p>
          </div>

          {authStep === 'email' ? (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-[#0B1F3A] mb-1.5">Firm Work Email</label>
                <input
                  type="email"
                  required
                  placeholder="partner@yourfirm.co.uk"
                  value={workEmail}
                  onChange={e => setWorkEmail(e.target.value)}
                  className="w-full h-12 px-3.5 border border-[#E2DCCE] rounded-lg text-base text-[#0B1F3A] bg-[#F7F4EE] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0B1F3A]"
                />
              </div>

              {authError && (
                <div role="alert" className="p-3.5 bg-[#FEF5F3] border border-[#F3C4B8] rounded-lg text-sm text-[#D9603B] font-medium leading-relaxed">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={isVerifying || !workEmail.trim()}
                className={`${BTN_PRIMARY_NAVY} w-full h-12 text-base disabled:opacity-50`}
              >
                {isVerifying ? 'Sending 6-Digit Code...' : 'Send 6-Digit Sign-In Code →'}
              </button>

              <div className="pt-4 border-t border-[#E2DCCE] text-center space-y-3">
                <p className="text-sm text-[#0B1F3A]/75">Evaluating the panel for your employment team?</p>
                <button
                  type="button"
                  onClick={() => {
                    setSession({ authenticated: true, isDemo: true });
                  }}
                  className={`${BTN_PRIMARY_CORAL} w-full h-12 text-base`}
                >
                  Launch Interactive Partner Sandbox →
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-5">
              <div className="text-center p-3.5 bg-[#F7F4EE] rounded-lg border border-[#E2DCCE]">
                <span className="text-xs uppercase tracking-wider font-semibold text-[#0B1F3A]/70 block mb-1">Partner Account</span>
                <span className="text-sm font-mono font-bold text-[#0B1F3A] break-all">{workEmail}</span>
              </div>

              {authNotice && (
                <p className="text-sm text-[#0B1F3A]/80 leading-relaxed m-0">
                  {authNotice}
                </p>
              )}

              <div>
                <label className="block text-sm font-semibold text-[#0B1F3A] mb-1.5">
                  One-Time Email Code
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={8}
                  placeholder="000000"
                  autoFocus
                  value={otpCode}
                  onChange={e => setOtpCode(e.target.value.replace(/[^0-9]/g, ''))}
                  className="w-full h-13 p-3.5 border border-[#E2DCCE] rounded-lg text-center font-mono text-2xl tracking-[0.25em] font-bold text-[#0B1F3A] bg-[#F7F4EE] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0B1F3A]"
                />
              </div>

              {authError && (
                <div role="alert" className="p-3.5 bg-[#FEF5F3] border border-[#F3C4B8] rounded-lg text-sm text-[#D9603B] font-medium leading-relaxed">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={isVerifying || otpCode.trim().length < 6}
                className={`${BTN_PRIMARY_CORAL} w-full h-12 text-base disabled:opacity-50`}
              >
                {isVerifying ? 'Verifying Code...' : 'Verify & Open Solicitor Portal →'}
              </button>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    setAuthStep('email');
                    setAuthError(null);
                  }}
                  className="h-11 px-3 text-sm font-medium text-[#0B1F3A]/80 hover:text-[#0B1F3A] underline cursor-pointer"
                >
                  ← Use a Different Email
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  // ── Modern Mobile-First App Shell ──────────────────────────────────────────
  return (
    <div className="min-h-screen bg-[#F7F4EE] text-[#0B1F3A] flex flex-col lg:flex-row">
      {/* ── Desktop Left Sidebar (lg+) ───────────────────────────────────── */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-[#0B1F3A] text-white border-r border-white/10 z-40">
        <div className="p-5 border-b border-white/10">
          <Link href="/" className="font-serif text-2xl font-bold tracking-tight block">
            <span className="text-[#D9603B]">Settlement</span>
            <span className="text-white">Check</span>
          </Link>
          <span className="text-xs font-mono uppercase tracking-widest text-white/60 block mt-1">
            Solicitor Portal
          </span>
        </div>

        <div className="px-4 py-4 border-b border-white/10">
          <div className="rounded-xl bg-white/5 border border-white/10 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono uppercase tracking-wider text-[#D9603B] font-semibold">
                {isDemoMode ? 'Sandbox Firm' : 'Charter Panel'}
              </span>
              <span className="text-xs font-mono text-white/60">
                {isDemoMode ? 'SRA-649201' : (session.sraNumber || 'SRA Verified')}
              </span>
            </div>
            <p className="text-sm font-semibold text-white leading-snug">
              {isDemoMode
                ? 'Bristol Employment Law Specialists LLP'
                : (session.firmName || 'Verified Panel Firm')}
            </p>
            <p className="text-xs text-white/65">
              {isDemoMode
                ? 'BS First-Refusal Area · 30 mi'
                : (session.territoryLabel || 'First-Refusal Area')}
            </p>
          </div>
        </div>

        <nav aria-label="Partner portal sections" className="flex-1 px-3 py-4 space-y-1.5">
          {navItems.map(item => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full h-11 px-3.5 rounded-lg flex items-center justify-between text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-white/15 text-white font-semibold'
                    : 'text-white/75 hover:bg-white/5 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <span className={isActive ? 'text-[#D9603B]' : 'text-white/60'}>{item.icon}</span>
                  {item.label}
                </span>
                {item.badge !== undefined && (
                  <span className="px-2 py-0.5 rounded-full bg-[#D9603B] text-white text-xs font-bold tabular-nums">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-2.5">
          {isDemoMode && (
            <Link
              href="/for-solicitors/?from=portal-demo"
              onClick={() => trackClientEvent('solicitor_demo_to_apply', { source: 'portal_sidebar_cta' })}
              className={`${BTN_PRIMARY_CORAL} w-full`}
            >
              Apply to Join Panel →
            </Link>
          )}
          <button
            onClick={handleSignOut}
            className="w-full h-10 px-3.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/80 hover:text-white text-sm font-medium transition-colors"
          >
            {isDemoMode ? 'Exit Sandbox' : 'Sign Out'}
          </button>
        </div>
      </aside>

      {/* ── Mobile Compact Top App Bar (< lg) ────────────────────────────── */}
      <header className="lg:hidden sticky top-0 z-40 bg-[#0B1F3A] text-white border-b border-white/10">
        <div className="px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Link href="/" className="font-serif text-lg font-bold tracking-tight shrink-0">
              <span className="text-[#D9603B]">Settlement</span>
              <span className="text-white">Check</span>
            </Link>
            {isDemoMode && (
              <span className="px-2 py-0.5 rounded bg-[#D9603B]/20 border border-[#D9603B]/40 text-white text-xs font-mono font-semibold shrink-0">
                Sandbox
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isDemoMode && (
              <Link
                href="/for-solicitors/?from=portal-demo"
                onClick={() => trackClientEvent('solicitor_demo_to_apply', { source: 'portal_mobile_topbar' })}
                className="inline-flex items-center justify-center h-9 px-3 rounded-lg bg-[#D9603B] text-white text-xs font-semibold"
              >
                Join Panel
              </Link>
            )}
            <button
              onClick={handleSignOut}
              className="inline-flex items-center justify-center h-9 px-2.5 rounded-lg bg-white/10 text-white text-xs font-medium"
            >
              {isDemoMode ? 'Exit' : 'Lock'}
            </button>
          </div>
        </div>
      </header>

      {/* ── Main Workspace Content ───────────────────────────────────────── */}
      <main className="flex-1 lg:pl-64 pb-24 lg:pb-12">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 lg:pt-8">
          {/* ── TAB 1: INSTRUCTION QUEUE ─────────────────────────────────── */}
          {activeTab === 'pipeline' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 text-xs font-mono font-semibold uppercase tracking-wider text-[#0B1F3A]/70">
                    <span className="w-2 h-2 rounded-full bg-[#D9603B] animate-pulse" />
                    <span>
                      {isDemoMode
                        ? 'BS Postcode Cluster · April 2026 Statutory Engine'
                        : `${session.territoryLabel || 'UK Panel Area'} · April 2026 Statutory Engine`}
                    </span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-serif font-bold text-[#0B1F3A] mt-1">
                    Instruction Queue
                  </h1>
                </div>

                <div className="hidden sm:flex items-center gap-3 text-sm text-[#0B1F3A]/75">
                  <span>
                    Exclusivity Hold: <strong className="text-[#0B1F3A]">{CLAIM_HOLD_LABEL}</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Conflict Release: <strong className="text-[#0B1F3A]">Zero SLA Penalty</strong>
                  </span>
                </div>
              </div>

              {/* 100% Verifiable Operational 4-Stat Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white px-4 py-3.5 rounded-xl border border-[#E2DCCE] shadow-sm">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#D9603B] block">
                    Priority Hold
                  </span>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-2xl sm:text-3xl font-serif font-bold text-[#0B1F3A] tabular-nums">
                      {lockedCount}
                    </span>
                    <span className="text-xs text-[#0B1F3A]/70 font-medium">{CLAIM_HOLD_LABEL}</span>
                  </div>
                </div>

                <div className="bg-white px-4 py-3.5 rounded-xl border border-[#E2DCCE] shadow-sm">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#0B1F3A]/70 block">
                    Active Files
                  </span>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-2xl sm:text-3xl font-serif font-bold text-[#0B1F3A] tabular-nums">
                      {claimedCount}
                    </span>
                    <span className="text-xs text-[#0B1F3A]/70 font-medium">In progress</span>
                  </div>
                </div>

                <div className="bg-white px-4 py-3.5 rounded-xl border border-[#E2DCCE] shadow-sm">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#0B1F3A]/70 block">
                    Employer Fees Offered
                  </span>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-2xl sm:text-3xl font-serif font-bold text-[#0B1F3A] tabular-nums">
                      £{employerFeesOfferedTotal.toLocaleString('en-GB')}
                    </span>
                    <span className="text-xs text-[#0B1F3A]/70 font-medium">+ VAT</span>
                  </div>
                </div>

                <div className="bg-white px-4 py-3.5 rounded-xl border border-[#E2DCCE] shadow-sm">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#0B1F3A]/70 block">
                    Urgent Deadlines
                  </span>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-2xl sm:text-3xl font-serif font-bold text-[#0B1F3A] tabular-nums">
                      {urgentDeadlineCount}
                    </span>
                    <span className="text-xs text-[#0B1F3A]/70 font-medium">This week</span>
                  </div>
                </div>
              </div>

              {/* Filter Bar + Instant Search */}
              <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
                <div className="grid grid-cols-2 sm:flex items-center gap-1.5">
                  {[
                    { id: 'all' as const, label: `All (${matters.length})` },
                    { id: 'locked' as const, label: `Urgent (${lockedCount})` },
                    { id: 'claimed' as const, label: `Claimed (${claimedCount})` },
                    { id: 'completed' as const, label: `Completed (${completedCount})` },
                  ].map(f => (
                    <button
                      key={f.id}
                      onClick={() => setStatusFilter(f.id)}
                      className={`h-10 px-3.5 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors ${
                        statusFilter === f.id
                          ? 'bg-[#0B1F3A] text-white'
                          : 'bg-white text-[#0B1F3A]/80 border border-[#E2DCCE] hover:border-[#0B1F3A]/35'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="relative sm:w-64">
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Filter client, employer, postcode..."
                    aria-label="Filter matters by client, employer, or postcode"
                    className="w-full h-11 pl-3.5 pr-3 rounded-lg bg-white border border-[#E2DCCE] text-base sm:text-sm text-[#0B1F3A] placeholder:text-[#0B1F3A]/50 focus:outline-none focus:ring-2 focus:ring-[#0B1F3A]"
                  />
                </div>
              </div>

              {actionError && (
                <div role="alert" className="p-3.5 bg-[#FEF5F3] border border-[#F3C4B8] rounded-xl text-sm text-[#D9603B] font-medium flex items-center justify-between gap-3">
                  <span>{actionError}</span>
                  <button
                    type="button"
                    onClick={() => setActionError(null)}
                    className="text-xs font-semibold underline text-[#0B1F3A] shrink-0 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* Structured Actionable Matter Cards */}
              <div className="space-y-4">
                {mattersLoading ? (
                  <div className="bg-white rounded-2xl border border-[#E2DCCE] p-8 text-center">
                    <p className="text-base font-semibold text-[#0B1F3A]">Loading assigned matters...</p>
                  </div>
                ) : mattersError ? (
                  <div role="alert" className="bg-white rounded-2xl border border-[#D9603B]/40 p-8 text-center space-y-3">
                    <p className="text-base font-semibold text-[#D9603B]">{mattersError}</p>
                    <button type="button" onClick={loadLiveMatters} className={BTN_SECONDARY}>
                      Retry
                    </button>
                  </div>
                ) : filteredMatters.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-[#E2DCCE] p-8 text-center">
                    <p className="text-base font-semibold text-[#0B1F3A]">
                      {matters.length === 0 ? 'No matters assigned to your firm yet' : 'No matching instructions'}
                    </p>
                    <p className="text-sm text-[#0B1F3A]/70 mt-1">
                      {matters.length === 0
                        ? 'New enquiries matching your postcode area will appear here with a provisional hold.'
                        : 'Try clearing your search or switching status filters.'}
                    </p>
                  </div>
                ) : (
                  filteredMatters.map(m => {
                    const canCompare = m.employerOffer > 0 && m.statutoryFloor !== null;
                    const isBelowFloor = canCompare && m.effectiveOffer < (m.statutoryFloor ?? 0);
                    const delta = Math.abs(m.effectiveOffer - (m.statutoryFloor ?? 0));
                    const isOpenHold = m.status === 'locked' || m.status === 'offered';
                    const isBusy = updatingStageId === m.id || claimingId === m.id;
                    const dossierHref = isDemoMode
                      ? `/dossier/review/${m.id}/?token=${encodeURIComponent(SANDBOX_DEMO_TOKEN)}`
                      : `/dossier/review/${m.id}/`;

                    return (
                      <article
                        key={m.id}
                        className={`bg-white rounded-2xl border shadow-sm overflow-hidden transition-all ${
                          isOpenHold
                            ? 'border-[#D9603B]/50 ring-1 ring-[#D9603B]/15'
                            : m.status === 'released' || m.status === 'expired'
                              ? 'border-[#E2DCCE] opacity-75'
                              : 'border-[#E2DCCE]'
                        }`}
                      >
                        {/* Live Urgency Strip for Locked / Offered Matters */}
                        {isOpenHold && (
                          <div className="bg-[#D9603B]/10 border-b border-[#D9603B]/20 px-4 sm:px-6 py-2.5 flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-[#D9603B]">
                              <span className="w-2 h-2 rounded-full bg-[#D9603B] animate-pulse" />
                              {m.status === 'offered' ? 'Nationwide Panel Offer' : 'Provisional Area Hold'}
                            </span>
                            <span className="font-mono text-sm sm:text-base font-bold text-[#D9603B] tabular-nums">
                              {typeof m.timeRemainingSec === 'number' && m.timeRemainingSec > 0
                                ? `${formatCountdown(m.timeRemainingSec)} left`
                                : 'Hold ended'}
                            </span>
                          </div>
                        )}

                        {m.status === 'expired' && (
                          <div className="bg-[#F7F4EE] border-b border-[#E2DCCE] px-4 sm:px-6 py-2.5 flex items-center justify-between gap-2 text-xs sm:text-sm text-[#0B1F3A]/80">
                            <span>Hold ended without reply. This matter is no longer open to accept.</span>
                          </div>
                        )}

                        {m.status === 'released' && (
                          <div className="bg-[#F7F4EE] border-b border-[#E2DCCE] px-4 sm:px-6 py-2.5 flex items-center justify-between gap-2 text-xs sm:text-sm text-[#0B1F3A]/80">
                            <span>
                              Released back to panel pool ({m.releaseReason || 'Conflict / Capacity'}) · Zero SLA penalty
                            </span>
                          </div>
                        )}

                        {/* Card Header */}
                        <div className="p-4 sm:px-6 sm:pt-5 sm:pb-4 flex flex-wrap items-start justify-between gap-3 border-b border-[#E2DCCE]">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h2 className="font-serif font-bold text-xl text-[#0B1F3A] m-0">
                                {m.detailsShared ? m.clientName : 'Client details withheld until accepted'}
                              </h2>
                              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-[#F7F4EE] border border-[#E2DCCE] text-[#0B1F3A]">
                                {m.postcode}
                              </span>
                              {m.captiveSteering && (
                                <span className="text-xs font-semibold px-2.5 py-0.5 rounded bg-[#D9603B]/10 text-[#D9603B] border border-[#D9603B]/25">
                                  Captive Steering
                                </span>
                              )}
                            </div>
                            <p className="text-sm text-[#0B1F3A]/75 m-0">
                              {m.disputeReasonLabel} · {m.cityArea} · {m.yearsOfService === null ? 'Service not given' : `${m.yearsOfService} yrs service`}
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            {m.status === 'claimed' && (
                              <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-[#0B1F3A] text-white">
                                Accepted
                              </span>
                            )}
                            {m.status === 'completed' && (
                              <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-[#F7F4EE] border border-[#E2DCCE] text-[#0B1F3A]/75">
                                Completed
                              </span>
                            )}
                            <span className="text-xs text-[#0B1F3A]/65">{m.receivedAt}</span>
                          </div>
                        </div>

                        {/* Uniform 2x2 / 4-Col Structured Triage Grid (Matches Dossier Sheet) */}
                        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-[#E2DCCE] bg-[#F7F4EE]/60 border-b border-[#E2DCCE]">
                          <div className="px-4 py-3">
                            <span className="block text-xs font-semibold uppercase tracking-wider text-[#0B1F3A]/60">
                              Counterparty (SRA 6.2)
                            </span>
                            <span className="block text-sm font-semibold text-[#0B1F3A] mt-0.5 leading-snug">
                              {m.employerName || 'Confirm on first call'}
                            </span>
                          </div>
                          <div className="px-4 py-3">
                            <span className="block text-xs font-semibold uppercase tracking-wider text-[#0B1F3A]/60">
                              Signing Deadline
                            </span>
                            <span className={`block text-sm font-semibold mt-0.5 leading-snug ${m.isUrgentDeadline && m.status !== 'completed' ? 'text-[#D9603B]' : 'text-[#0B1F3A]'}`}>
                              {m.signingDeadlineLabel}
                            </span>
                          </div>
                          <div className="px-4 py-3">
                            <span className="block text-xs font-semibold uppercase tracking-wider text-[#0B1F3A]/60">
                              Document Status
                            </span>
                            <span className="block text-sm font-semibold text-[#0B1F3A] mt-0.5 leading-snug">
                              {m.hasDraftAgreement ? 'Draft Ready' : 'Offer Only'}
                            </span>
                          </div>
                          <div className="px-4 py-3">
                            <span className="block text-xs font-semibold uppercase tracking-wider text-[#0B1F3A]/60">
                              Client Goal
                            </span>
                            <span className="block text-sm font-semibold text-[#0B1F3A] mt-0.5 leading-snug">
                              {m.clientGoal}
                            </span>
                          </div>
                        </div>

                        {/* Deterministic Statutory Financial Strip (Zero Fabricated Targets) */}
                        <div className="p-4 sm:px-6 sm:py-4 space-y-4">
                          <div className="grid grid-cols-3 gap-3 rounded-xl bg-[#F7F4EE] border border-[#E2DCCE] p-3.5">
                            <div>
                              <span className="block text-xs font-medium text-[#0B1F3A]/65">Employer Offer</span>
                              <span className={`block text-lg sm:text-xl font-serif font-bold tabular-nums mt-0.5 ${isBelowFloor ? 'text-[#D9603B]' : 'text-[#0B1F3A]'}`}>
                                {m.employerOffer > 0 ? `£${m.employerOffer.toLocaleString('en-GB')}` : 'None recorded'}
                              </span>
                              {m.employerOffer > 0 && !m.offerIncludesNotice && (
                                <span className="block text-xs text-[#0B1F3A]/65">plus notice pay</span>
                              )}
                            </div>
                            <div>
                              <span className="block text-xs font-medium text-[#0B1F3A]/65">Notice + Redundancy Minimum</span>
                              <span className="block text-lg sm:text-xl font-serif font-bold text-[#0B1F3A] tabular-nums mt-0.5">
                                {m.statutoryFloor === null ? 'Not calculated' : `£${m.statutoryFloor.toLocaleString('en-GB')}`}
                              </span>
                            </div>
                            <div>
                              <span className="block text-xs font-medium text-[#0B1F3A]/65">Tax-Free (s.403)</span>
                              <span className="block text-lg sm:text-xl font-serif font-bold text-[#0B1F3A] tabular-nums mt-0.5">
                                {m.taxFreeAmount === null ? 'Not calculated' : `£${m.taxFreeAmount.toLocaleString('en-GB')}`}
                              </span>
                            </div>

                            <div className="col-span-3 pt-2.5 border-t border-[#E2DCCE] flex flex-wrap items-center justify-between gap-2 text-xs text-[#0B1F3A]/75">
                              <span>
                                {!canCompare ? (
                                  <span>
                                    {m.statutoryFloor === null ? 'Salary or service not given' : `No offer to compare · Salary £${m.salary.toLocaleString('en-GB')}`}
                                  </span>
                                ) : isBelowFloor ? (
                                  <strong className="text-[#D9603B]">
                                    £{delta.toLocaleString('en-GB')} below the calculated notice and redundancy minimum
                                  </strong>
                                ) : (
                                  <span>
                                    +£{delta.toLocaleString('en-GB')} above the calculated minimum · Salary £{m.salary.toLocaleString('en-GB')}
                                  </span>
                                )}
                              </span>
                              {m.noticeAssumed && <span>Assumes the offer includes notice pay, as this was not recorded.</span>}
                              {m.redundancyAssumesAge && <span>Age not given. Redundancy pay assumes age 40.</span>}
                              <span className="font-medium text-[#0B1F3A]">
                                Employer Legal Fee Offered: <strong>{m.employerLegalFee === null ? 'Not recorded' : `£${m.employerLegalFee} + VAT`}</strong>
                              </span>
                            </div>
                          </div>

                          {/* Clear, Unmistakably Interactive Release Panel */}
                          {releasingId === m.id && (
                            <div className="rounded-xl bg-[#FEF5F3] border border-[#D9603B]/35 p-4 space-y-3">
                              <div className="flex items-center justify-between gap-2">
                                <div>
                                  <span className="text-sm font-bold text-[#0B1F3A] block">
                                    Select a reason to release back to the panel pool
                                  </span>
                                  <span className="text-xs text-[#0B1F3A]/70 block">
                                    SRA conflict releases carry zero SLA penalty.
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setReleasingId(null)}
                                  className="h-9 px-3 rounded-lg bg-white border border-[#E2DCCE] text-xs font-semibold text-[#0B1F3A] hover:bg-[#F7F4EE] cursor-pointer shrink-0"
                                >
                                  Cancel
                                </button>
                              </div>

                              <div className="space-y-2">
                                {RELEASE_REASONS.map(reason => (
                                  <button
                                    key={reason.label}
                                    type="button"
                                    onClick={() => handleReleaseMatter(m.id, reason.label)}
                                    className="w-full text-left px-4 py-3 rounded-lg bg-white border border-[#E2DCCE] hover:border-[#D9603B] hover:bg-[#D9603B]/5 shadow-sm transition-colors cursor-pointer flex items-center justify-between gap-3 group"
                                  >
                                    <div>
                                      <span className="block text-sm font-semibold text-[#0B1F3A] group-hover:text-[#D9603B]">
                                        {reason.label}
                                      </span>
                                      <span className="block text-xs text-[#0B1F3A]/65 mt-0.5">
                                        {reason.detail}
                                      </span>
                                    </div>
                                    <svg
                                      className="w-4 h-4 text-[#0B1F3A]/45 group-hover:text-[#D9603B] shrink-0 transition-colors"
                                      viewBox="0 0 24 24"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="2.2"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      aria-hidden="true"
                                    >
                                      <path d="M5 12h14" />
                                      <path d="m12 5 7 7-7 7" />
                                    </svg>
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Unified Action Bar (Consistent Height h-11, Consistent Radius rounded-lg) */}
                          {m.status !== 'released' && m.status !== 'expired' && (
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                              <div className="flex flex-wrap items-center gap-2">
                                {(m.status === 'claimed' || m.status === 'completed') && (
                                  <div className="relative flex-1 sm:flex-none">
                                    <select
                                      aria-label={`Matter stage for ${m.clientName}`}
                                      value={m.stage || 'conflict_cleared'}
                                      disabled={isBusy}
                                      onChange={e => handleStageChange(m.id, e.target.value as MatterStage)}
                                      className="w-full sm:w-auto appearance-none h-11 pl-3.5 pr-9 rounded-lg bg-white border border-[#0B1F3A]/20 hover:border-[#0B1F3A]/40 text-sm font-semibold text-[#0B1F3A] shadow-sm focus:outline-none focus:ring-2 focus:ring-[#0B1F3A] cursor-pointer disabled:opacity-50"
                                    >
                                      {STAGE_OPTIONS.map(opt => (
                                        <option key={opt.id} value={opt.id}>
                                          Stage: {opt.label}
                                        </option>
                                      ))}
                                    </select>
                                    <svg
                                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#0B1F3A]/70"
                                      viewBox="0 0 24 24"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="2"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      aria-hidden="true"
                                    >
                                      <path d="m6 9 6 6 6-6" />
                                    </svg>
                                  </div>
                                )}

                                {(isOpenHold || m.status === 'claimed') && releasingId !== m.id && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => setReleasingId(m.id)}
                                    className={`${BTN_GHOST_RELEASE} disabled:opacity-50`}
                                  >
                                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                      <path d="M18 6 6 18" />
                                      <path d="m6 6 12 12" />
                                    </svg>
                                    Release Matter
                                  </button>
                                )}
                              </div>

                              <div className="grid grid-cols-1 sm:flex items-center gap-2">
                                {m.detailsShared && m.status === 'claimed' && m.phone && (
                                  <a href={`tel:${m.phone}`} className={BTN_SECONDARY}>
                                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                                    </svg>
                                    Call Client
                                  </a>
                                )}
                                {isOpenHold && (
                                  <button
                                    type="button"
                                    onClick={() => handleQuickClaim(m.id)}
                                    disabled={isBusy}
                                    className={`${BTN_SECONDARY} disabled:opacity-50`}
                                  >
                                    {claimingId === m.id ? 'Accepting...' : 'Accept Matter'}
                                  </button>
                                )}
                                <Link
                                  href={dossierHref}
                                  className={isOpenHold ? BTN_PRIMARY_CORAL : BTN_PRIMARY_NAVY}
                                >
                                  {isOpenHold ? 'Review Dossier →' : 'Open Dossier →'}
                                </Link>
                              </div>
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* ── TAB 2: TERRITORY & SLA ───────────────────────────────────── */}
          {activeTab === 'territory' && (
            <div className="space-y-5">
              <div>
                <h1 className="text-2xl sm:text-3xl font-serif font-bold text-[#0B1F3A]">Territory &amp; First Refusal</h1>
                <p className="text-base text-[#0B1F3A]/80 mt-1.5 max-w-prose leading-relaxed">
                  Your firm gets first refusal on settlement instructions from these outward postcode zones. Each is held for your firm alone for {CLAIM_HOLD_LABEL} before passing to another panel firm.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="bg-white p-5 sm:p-6 rounded-2xl border border-[#E2DCCE] shadow-sm space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold uppercase tracking-wider text-[#0B1F3A]/75">Assigned Outward Postcodes</h2>
                    <span className="text-xs font-mono font-semibold text-[#D9603B]">
                      {isDemoMode
                        ? '10 Sample Zones'
                        : `${session.exclusiveOutwardCodes?.length || 0} Active Zones`}
                    </span>
                  </div>
                  {isDemoMode ? (
                    <div className="flex flex-wrap gap-2">
                      {['BS8', 'BS1', 'BS2', 'BS3', 'BS6', 'BS7', 'BS9', 'BS10', 'BS16', 'BS20'].map(code => (
                        <span
                          key={code}
                          className="px-3.5 py-2 bg-[#F7F4EE] border border-[#E2DCCE] rounded-lg text-sm font-mono font-bold text-[#0B1F3A]"
                        >
                          {code}
                        </span>
                      ))}
                    </div>
                  ) : session.exclusiveOutwardCodes && session.exclusiveOutwardCodes.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {session.exclusiveOutwardCodes.map(code => (
                        <span
                          key={code}
                          className="px-3.5 py-2 bg-[#F7F4EE] border border-[#E2DCCE] rounded-lg text-sm font-mono font-bold text-[#0B1F3A]"
                        >
                          {code}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-[#0B1F3A]/75 m-0">
                      No exclusive postcode districts configured yet. Your firm receives radius-based and nationwide panel offers.
                    </p>
                  )}
                  <p className="text-sm text-[#0B1F3A]/80 pt-1">
                    {isDemoMode ? (
                      <>Coverage radius: <strong>30 miles</strong> from Bristol hub (BS8 1TH).</>
                    ) : (
                      <>
                        Coverage radius: <strong>{session.coverageRadiusMiles ?? 25} miles</strong>
                        {session.officePostcode ? <> from {session.officePostcode}</> : null}.
                      </>
                    )}
                  </p>
                </div>

                <div className="p-5 sm:p-6 rounded-2xl bg-[#0B1F3A] text-white space-y-4">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-[#D9603B]">How Matters Reach Your Firm</h2>
                  <p className="text-base text-[#F7F4EE]/90 leading-relaxed">
                    Matters in your agreed postcode zone are held for your firm alone for {CLAIM_HOLD_LABEL} ({CLAIM_HOLD_HOURS_NOTE}). If the hold ends without a reply, the matter passes to another panel firm.
                  </p>
                  <p className="text-base text-[#F7F4EE]/90 leading-relaxed">
                    Matters from areas no panel firm covers are offered to all panel firms at once, and the first firm to accept takes the matter. If a conflict under paragraph 6.2 of the SRA Code of Conduct surfaces on review or first call, releasing the matter carries zero SLA penalty. If an introduced employee has invalid contact details or does not respond within 48 hours of initial outreach, the introduction is credited immediately.
                  </p>
                  <div className="pt-2 border-t border-white/10 text-sm text-white/80 flex items-center justify-between">
                    <span>SRA Code of Conduct</span>
                    <strong className="text-white">Independent Panel</strong>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── TAB 3: STATUTORY & VENTO QUICK-REFERENCE (2026/27) ───────── */}
          {activeTab === 'statutes' && (
            <div className="space-y-5">
              <div>
                <span className="text-xs font-mono uppercase tracking-wider font-semibold text-[#D9603B]">
                  Effective 6 April 2026 · Verified UK Statutory Constants
                </span>
                <h1 className="text-2xl sm:text-3xl font-serif font-bold text-[#0B1F3A] mt-1">
                  Statutory &amp; Vento Quick-Reference
                </h1>
                <p className="text-base text-[#0B1F3A]/80 mt-1.5 max-w-prose leading-relaxed">
                  Pocket reference for calls and Without Prejudice correspondence. Tap any card to copy a legally citable statutory paragraph straight into your negotiation letter.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {STATUTORY_WP_CARDS.map(card => (
                  <div key={card.id} className="bg-white rounded-2xl border border-[#E2DCCE] p-5 shadow-sm flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div>
                        <h2 className="font-serif font-bold text-lg text-[#0B1F3A] m-0">{card.title}</h2>
                        <span className="text-xs font-mono text-[#0B1F3A]/65 block mt-0.5">{card.citation}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        {card.metrics.map(metric => (
                          <div key={metric.label} className="rounded-lg bg-[#F7F4EE] p-3">
                            <span className="text-xs text-[#0B1F3A]/70 block">{metric.label}</span>
                            <span className="text-sm sm:text-base font-bold text-[#0B1F3A] tabular-nums block mt-0.5">
                              {metric.value}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCopyClause(card.id, card.wpClause)}
                      className={`${BTN_SECONDARY} w-full`}
                    >
                      {copiedClauseId === card.id ? 'Copied Statutory WP Clause' : 'Copy Without Prejudice Clause'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── TAB 4: PMS & ALERTS (Sandbox Preview Only until Phase 4) ─── */}
          {isDemoMode && activeTab === 'settings' && (
            <div className="space-y-5">
              <div>
                <h1 className="text-2xl sm:text-3xl font-serif font-bold text-[#0B1F3A]">PMS Webhooks &amp; SLA Alerts</h1>
                <p className="text-base text-[#0B1F3A]/80 mt-1.5 max-w-prose leading-relaxed">
                  Push claimed dossiers directly into Clio Manage, LEAP, or PracticeEvolve and manage hold alerts on your phone.
                </p>
              </div>

              <div className="bg-white rounded-2xl p-5 sm:p-7 border border-[#E2DCCE] shadow-sm space-y-6 max-w-2xl">
                <form onSubmit={handleSaveWebhook} className="space-y-5">
                  <div>
                    <label className="block text-sm font-semibold text-[#0B1F3A] mb-2">
                      Incoming Webhook URL (Clio / LEAP / PracticeEvolve)
                    </label>
                    <input
                      type="url"
                      value={webhookUrl}
                      onChange={e => setWebhookUrl(e.target.value)}
                      className="w-full h-12 px-3.5 rounded-lg border border-[#E2DCCE] bg-[#F7F4EE] focus:bg-white text-base font-mono text-[#0B1F3A] focus:outline-none focus:ring-2 focus:ring-[#D9603B]"
                      placeholder="https://app.clio.com/api/v4/webhooks/..."
                      required
                    />
                  </div>

                  <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-[#F7F4EE] border border-[#E2DCCE]">
                    <div>
                      <span className="text-sm sm:text-base font-semibold text-[#0B1F3A] block">
                        Instant SMS &amp; Email SLA Alerts
                      </span>
                      <span className="text-sm text-[#0B1F3A]/75 block">
                        Notify duty solicitor immediately when a BS postcode matter is held for your firm.
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={slaAlertsEnabled}
                      onClick={() => setSlaAlertsEnabled(v => !v)}
                      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                        slaAlertsEnabled ? 'bg-[#D9603B]' : 'bg-[#0B1F3A]/25'
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                          slaAlertsEnabled ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <button type="submit" className={BTN_PRIMARY_NAVY}>
                      Save Configuration
                    </button>
                    {isSaved && <span className="text-sm sm:text-base text-[#0B1F3A] font-semibold">Saved successfully</span>}
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* ── Mobile Fixed Bottom Navigation Bar (< lg) ────────────────────── */}
      <nav
        aria-label="Mobile partner portal navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-50 bg-white border-t border-[#E2DCCE] shadow-[0_-4px_12px_rgba(11,31,58,0.06)]"
      >
        <div className={`grid ${navItems.length === 3 ? 'grid-cols-3' : 'grid-cols-4'} h-16`}>
          {navItems.map(item => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-1 text-xs font-semibold transition-colors ${
                  isActive ? 'text-[#D9603B]' : 'text-[#0B1F3A]/70 hover:text-[#0B1F3A]'
                }`}
              >
                {isActive && <span className="absolute top-0 inset-x-3 h-0.5 bg-[#D9603B] rounded-b-full" />}
                <span className="relative">
                  {item.icon}
                  {item.badge !== undefined && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D9603B] text-white text-xs font-bold flex items-center justify-center tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </span>
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
