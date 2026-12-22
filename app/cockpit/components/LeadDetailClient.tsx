'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/firebase/auth-context';
import {
  CLOSED_REASONS,
  CLOSED_REASON_LABELS,
  CONSENT_SCOPE_LABELS,
  CRM_TEXT_LIMITS,
  ESTIMATED_DEADLINE_NOTE,
} from '@/lib/leads/crm-types';
import type {
  ClosedReason,
  EraseLeadResponseData,
  LeadActionRequest,
  LeadActionResponseData,
  LeadClaimView,
  LeadDetail,
} from '@/lib/leads/crm-types';
import type { SarExportBundle } from '@/lib/leads/sar-export';
import { cockpitFetch, formatDayKey, formatLondonDateTime, formatMoney } from './leads-api';
import { LeadStageBadge, NeedsActionList } from './LeadStageBadge';

type Feedback = { key: string; kind: 'ok' | 'error'; text: string };

const inputClass =
  'min-h-11 w-full rounded-md border border-rule-strong bg-card px-3 text-body-sm text-ink focus:outline-none focus:border-ink';
const labelClass = 'block text-xs font-semibold text-ink-2 mb-1';
const primaryButton =
  'min-h-11 rounded-md bg-coral-btn px-4 text-body-sm font-semibold text-card hover:bg-coral-hover disabled:opacity-50';
const secondaryButton =
  'min-h-11 rounded-md border border-rule-strong bg-card px-4 text-body-sm font-semibold text-ink hover:bg-paper-2 disabled:opacity-50';
const cardClass = 'rounded-lg border border-rule bg-card p-4 sm:p-5';
const h2Class = 'font-serif text-lg font-bold text-ink leading-h3';

function sourceHost(url: string | null): string {
  if (!url) return 'Not recorded';
  try {
    return new URL(url).host || 'Not recorded';
  } catch {
    return 'Not recorded';
  }
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-body-sm text-ink">{value}</dd>
    </div>
  );
}

export default function LeadDetailClient({ leadId }: { leadId: string }) {
  const { getIdToken } = useAuth();
  const [detail, setDetail] = useState<LeadDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  // Form fields
  const [summaryFirm, setSummaryFirm] = useState('');
  const [summarySra, setSummarySra] = useState('');
  const [acceptedFirm, setAcceptedFirm] = useState('');
  const [acceptedSra, setAcceptedSra] = useState('');
  const [completedFee, setCompletedFee] = useState('');
  const [declineReasons, setDeclineReasons] = useState<Record<string, string>>({});
  const [closeReason, setCloseReason] = useState<ClosedReason>('no_firm_found');
  const [closeNote, setCloseNote] = useState('');
  const [confirmClose, setConfirmClose] = useState(false);
  const [confirmReopen, setConfirmReopen] = useState(false);
  const [nextText, setNextText] = useState('');
  const [nextDue, setNextDue] = useState('');
  const [noteText, setNoteText] = useState('');

  // Phase 3: Operational fee & 48-hour credit ledger + GDPR controls
  const [introFee, setIntroFee] = useState('');
  const [introFeeNote, setIntroFeeNote] = useState('');
  const [creditAmount, setCreditAmount] = useState('');
  const [creditReason, setCreditReason] = useState('');
  const [eraseConfirmInput, setEraseConfirmInput] = useState('');
  const [eraseResult, setEraseResult] = useState<EraseLeadResponseData | null>(null);

  const applyDetail = useCallback((d: LeadDetail, syncNextAction: boolean) => {
    setDetail(d);
    if (syncNextAction) {
      setNextText(d.nextAction.text ?? '');
      setNextDue(d.nextAction.due ?? '');
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setLoadError(null);
    setFeedback(null);
    setSummaryFirm('');
    setSummarySra('');
    setAcceptedFirm('');
    setAcceptedSra('');
    setCompletedFee('');
    setDeclineReasons({});
    setCloseReason('no_firm_found');
    setCloseNote('');
    setConfirmClose(false);
    setConfirmReopen(false);
    setNoteText('');
    setIntroFee('');
    setIntroFeeNote('');
    setCreditAmount('');
    setCreditReason('');
    setEraseConfirmInput('');
    setEraseResult(null);
    cockpitFetch<LeadDetail>(getIdToken, `/api/cockpit/leads/${encodeURIComponent(leadId)}/`).then((res) => {
      if (cancelled) return;
      if (res.success) applyDetail(res.data, true);
      else setLoadError(res.error);
      setIsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [getIdToken, leadId, applyDetail]);

  // One request at a time. The disabled buttons also stop a double click recording twice.
  const runAction = useCallback(
    async (key: string, request: LeadActionRequest): Promise<boolean> => {
      if (pendingKey) return false;
      setPendingKey(key);
      setFeedback(null);
      const res = await cockpitFetch<LeadActionResponseData>(
        getIdToken,
        `/api/cockpit/leads/${encodeURIComponent(leadId)}/actions/`,
        { method: 'POST', body: request },
      );
      setPendingKey(null);
      if (res.success) {
        applyDetail(res.data.detail, request.action === 'set_next_action');
        setFeedback({ key, kind: 'ok', text: res.data.message });
        return true;
      }
      setFeedback({ key, kind: 'error', text: res.error });
      return false;
    },
    [pendingKey, getIdToken, leadId, applyDetail],
  );

  const busy = pendingKey !== null;

  function FeedbackLine({ forKey }: { forKey: string }) {
    if (!feedback || feedback.key !== forKey) return null;
    return feedback.kind === 'error' ? (
      <p role="alert" className="mt-2 rounded-md bg-crimson-tint p-3 text-body-sm text-crimson">
        {feedback.text}
      </p>
    ) : (
      <p role="status" className="mt-2 rounded-md bg-info-tint p-3 text-body-sm text-info">
        {feedback.text}
      </p>
    );
  }

  if (isLoading) {
    return (
      <p role="status" className="text-body-sm text-muted">
        Loading lead
      </p>
    );
  }
  if (loadError || !detail) {
    return (
      <div className="space-y-3">
        <Link href="/cockpit/leads/" className="inline-flex min-h-11 items-center text-body-sm font-semibold text-info underline">
          Back to leads
        </Link>
        <div role="alert" className="rounded-md bg-crimson-tint p-4 text-body-sm text-crimson">
          <p className="font-semibold">This lead could not be loaded.</p>
          <p className="mt-1">{loadError ?? 'No data came back.'}</p>
        </div>
      </div>
    );
  }

  const d = detail;
  const panelIdFor = (name: string): string | null => {
    const match = d.panelFirms.find((f) => f.firmName.trim().toLowerCase() === name.trim().toLowerCase());
    return match ? match.id : null;
  };
  const declinableClaims = d.claims.filter((c) => c.canDecline);
  const awaitingContact = d.claims.filter((c) => c.status === 'claimed' || c.status === 'dispatched_pms');
  const isClosed = d.closed !== null;
  const isErased = d.closed?.reason === 'erased';
  const isConsentWithdrawn = d.closed?.reason === 'consent_withdrawn';
  const canReopen = isClosed && !d.closed?.byDay5Email && !isErased && !isConsentWithdrawn;
  const availableCloseReasons: ClosedReason[] = !isClosed
    ? [...CLOSED_REASONS]
    : isErased
      ? []
      : isConsentWithdrawn
        ? ['erased']
        : ['consent_withdrawn', 'erased'];
  const effectiveCloseReason: ClosedReason = availableCloseReasons.includes(closeReason)
    ? closeReason
    : (availableCloseReasons[0] ?? 'erased');
  const headerFirm = d.firmLabel ?? (d.firmsWithDetails.length > 0 ? d.firmsWithDetails.join(', ') : 'None');
  const serviceText =
    d.figures.monthsService !== null
      ? `${d.figures.monthsService} months`
      : d.figures.yearsService !== null
        ? `${d.figures.yearsService} year${d.figures.yearsService === 1 ? '' : 's'}`
        : 'Not given';
  const typicalRangeText =
    d.figures.typicalLow === null && d.figures.typicalHigh === null
      ? 'Not given'
      : `${formatMoney(d.figures.typicalLow)} to ${formatMoney(d.figures.typicalHigh)}`;
  const summaryIsNonPanel = summaryFirm.trim().length > 0 && panelIdFor(summaryFirm) === null;
  const acceptedIsNonPanel = acceptedFirm.trim().length > 0 && panelIdFor(acceptedFirm) === null;
  const piiNoteHint =
    'Do not enter health, disability, pregnancy, union details, or individual solicitor names or emails here.';

  const copyContact = async () => {
    const ok = await runAction('copy_contact', { action: 'details_exported', fields: ['first_name', 'email', 'phone'] });
    if (!ok) return;
    const text = [
      d.lead.firstName ? `Name: ${d.lead.firstName}` : null,
      `Email: ${d.lead.email}`,
      d.lead.phone ? `Phone: ${d.lead.phone}` : null,
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setFeedback({ key: 'copy_contact', kind: 'ok', text: 'Contact details copied. The copy has been recorded on the timeline.' });
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Unknown error';
      setFeedback({
        key: 'copy_contact',
        kind: 'error',
        text: `The copy was recorded but your browser blocked it. Select the details above instead. ${reason}`,
      });
    }
  };

  const copySummary = async () => {
    if (!d.summary.text) return;
    try {
      await navigator.clipboard.writeText(d.summary.text);
      setFeedback({ key: 'copy_summary', kind: 'ok', text: 'Summary copied.' });
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Unknown error';
      setFeedback({ key: 'copy_summary', kind: 'error', text: `Your browser blocked the copy. ${reason}` });
    }
  };

  const handleSarExport = async () => {
    if (pendingKey) return;
    setPendingKey('sar_export');
    setFeedback(null);
    const res = await cockpitFetch<SarExportBundle>(
      getIdToken,
      `/api/cockpit/leads/${encodeURIComponent(leadId)}/sar-export/`,
      { method: 'POST', body: {} },
    );
    setPendingKey(null);
    if (!res.success) {
      setFeedback({ key: 'sar_export', kind: 'error', text: res.error });
      return;
    }
    try {
      const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sar-${res.data.subjectReference}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setFeedback({
        key: 'sar_export',
        kind: 'ok',
        text: `SAR bundle downloaded (${res.data.subjectReference}). The export has been recorded in the timeline.`,
      });
      // Refresh detail so the sar_exported timeline entry appears immediately.
      const refreshed = await cockpitFetch<LeadDetail>(getIdToken, `/api/cockpit/leads/${encodeURIComponent(leadId)}/`);
      if (refreshed.success) applyDetail(refreshed.data, false);
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Unknown error';
      setFeedback({ key: 'sar_export', kind: 'error', text: `Export generated but download failed. ${reason}` });
    }
  };

  const handleGdprErase = async () => {
    if (pendingKey) return;
    if (eraseConfirmInput.trim() !== 'ERASE') {
      setFeedback({ key: 'gdpr_erase', kind: 'error', text: 'Type ERASE in capitals to confirm permanent erasure.' });
      return;
    }
    setPendingKey('gdpr_erase');
    setFeedback(null);
    const res = await cockpitFetch<EraseLeadResponseData>(
      getIdToken,
      `/api/cockpit/leads/${encodeURIComponent(leadId)}/erase/`,
      { method: 'POST', body: { confirm: 'ERASE' } },
    );
    setPendingKey(null);
    if (!res.success) {
      setFeedback({ key: 'gdpr_erase', kind: 'error', text: res.error });
      return;
    }
    setEraseResult(res.data);
    setEraseConfirmInput('');
    applyDetail(res.data.detail, true);
    setFeedback({
      key: 'gdpr_erase',
      kind: 'ok',
      text: res.data.alreadyErased
        ? `Lead ${res.data.reference} was already erased.`
        : `Lead ${res.data.reference} has been permanently erased. Review the Art. 19 firm notification list below.`,
    });
  };

  const claimTimes = (c: LeadClaimView) =>
    [
      `Started ${formatLondonDateTime(c.lockedAt)}`,
      c.isOpen
        ? `Hold ends ${formatLondonDateTime(c.expiresAt)}`
        : c.isOverdue
          ? `Hold ended ${formatLondonDateTime(c.expiresAt)} (still open)`
          : null,
      c.claimedAt ? `Accepted ${formatLondonDateTime(c.claimedAt)}` : null,
    ]
      .filter(Boolean)
      .join('. ');

  return (
    <div className="space-y-5">
      <Link href="/cockpit/leads/" className="inline-flex min-h-11 items-center text-body-sm font-semibold text-info underline">
        Back to leads
      </Link>

      {/* Non-blocking 30-day duplicate warning banner */}
      {d.duplicates.length > 0 ? (
        <section
          role="status"
          className="rounded-lg border border-coral bg-amber-tint p-4"
          aria-labelledby="duplicate-warning-heading"
        >
          <h2 id="duplicate-warning-heading" className="text-body-sm font-bold text-ink">
            Possible duplicate within 30 days ({d.duplicates.length})
          </h2>
          <p className="mt-1 text-xs text-ink-2">
            Non-blocking warning: another live lead shares the same normalised email or UK phone number within 30 days.
          </p>
          <ul className="mt-2 space-y-1.5">
            {d.duplicates.map((dup) => (
              <li key={dup.id} className="text-body-sm text-ink">
                <Link
                  href={`/cockpit/leads/${dup.id}/`}
                  className="font-semibold text-coral-ink underline"
                >
                  Lead SC-{dup.id.replace(/-/g, '').slice(0, 8).toUpperCase()}
                </Link>
                <span className="text-xs text-ink-2">
                  {' '}
                  (matched on {dup.matchOn.join(' and ')}, received {formatLondonDateTime(dup.createdAt)})
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Header */}
      <section className={cardClass} aria-labelledby="lead-heading">
        <div className="flex flex-wrap items-center gap-3">
          <h1 id="lead-heading" className="font-serif text-2xl font-bold text-ink leading-h2">
            {d.lead.firstName || 'No name'} <span className="text-muted font-normal">{d.lead.area}</span>
          </h1>
          <LeadStageBadge stage={d.stage} isTest={d.isTest} />
        </div>
        <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Consent" value={CONSENT_SCOPE_LABELS[d.consent.scope]} />
          <Field
            label="Estimated deadline"
            value={
              d.estimatedDeadline.estimatedAt ? (
                <>
                  {formatLondonDateTime(d.estimatedDeadline.estimatedAt)}
                  <span className="block text-xs text-muted">{ESTIMATED_DEADLINE_NOTE}</span>
                </>
              ) : (
                <>
                  None
                  <span className="block text-xs text-muted">
                    {d.estimatedDeadline.answerLabel
                      ? `${d.estimatedDeadline.answerLabel}, ${ESTIMATED_DEADLINE_NOTE}`
                      : ESTIMATED_DEADLINE_NOTE}
                  </span>
                </>
              )
            }
          />
          <Field label="Firm" value={headerFirm} />
          <Field label="Source" value={sourceHost(d.lead.sourceUrl)} />
          <Field label="Received" value={formatLondonDateTime(d.lead.receivedAt)} />
          <Field label="Time in stage" value={d.timeInStage.label} />
        </dl>
        {d.closed ? (
          <p className="mt-4 rounded-md bg-paper-2 p-3 text-body-sm text-ink">
            Closed on {formatLondonDateTime(d.closed.at)}: {d.closed.reasonLabel}
            {d.closed.byDay5Email ? ' (closed automatically)' : ''}.
          </p>
        ) : null}
        {d.needsAction.length > 0 ? (
          <div className="mt-4">
            <h2 className="mb-2 text-xs font-semibold text-ink-2">Needs action</h2>
            <NeedsActionList reasons={d.needsAction} />
          </div>
        ) : null}
      </section>

      {/* Case summary */}
      <section className={cardClass} aria-labelledby="case-heading">
        <h2 id="case-heading" className={h2Class}>Case summary</h2>
        <dl className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Field label="Salary" value={formatMoney(d.figures.salary)} />
          <Field label="Age" value={d.figures.age ?? 'Not given'} />
          <Field label="Service" value={serviceText} />
          <Field label="Offer" value={formatMoney(d.figures.offerAmount)} />
          <Field label="Verdict" value={d.figures.verdict ?? 'Not given'} />
          <Field label="Minimum estimate" value={formatMoney(d.figures.minimumEstimate)} />
          <Field label="Typical range" value={typicalRangeText} />
          <Field label="Reason for leaving" value={d.figures.reason ?? 'Not given'} />
          <Field label="Discrimination flagged" value={d.figures.discrimination ? 'Yes' : 'No'} />
        </dl>
        <h3 className="mt-5 text-xs font-semibold text-ink-2">Conflict check answers</h3>
        <dl className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="Employer" value={d.conflictCheck.employerName ?? 'Not given'} />
          <Field
            label="Signing deadline"
            value={d.conflictCheck.signingDeadlineLabel ?? d.conflictCheck.signingDeadlineAnswer ?? 'Not given'}
          />
          <Field
            label="Has a draft agreement"
            value={d.conflictCheck.hasDraftAgreement === null ? 'Not given' : d.conflictCheck.hasDraftAgreement ? 'Yes' : 'No'}
          />
        </dl>
      </section>

      {/* Contact details */}
      <section className={cardClass} aria-labelledby="contact-heading">
        <h2 id="contact-heading" className={h2Class}>Contact details</h2>
        <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="First name" value={d.lead.firstName ?? 'Not given'} />
          <Field label="Email" value={d.lead.email} />
          <Field label="Phone" value={d.lead.phone ?? 'Not given'} />
          <Field label="Postcode" value={d.lead.postcode ?? 'Not given'} />
          <Field label="Contact time" value={d.lead.contactTime ?? 'Not given'} />
        </dl>
        <div className="mt-4">
          {isErased || isConsentWithdrawn ? (
            <p className="text-xs text-muted">
              Copying contact details is disabled because this lead is closed as {d.closed?.reasonLabel.toLowerCase()}.
            </p>
          ) : (
            <button type="button" onClick={copyContact} disabled={busy} className={secondaryButton}>
              Copy contact details
            </button>
          )}
          <FeedbackLine forKey="copy_contact" />
        </div>
      </section>

      {/* Consent */}
      <section className={cardClass} aria-labelledby="consent-heading">
        <h2 id="consent-heading" className={h2Class}>Consent</h2>
        <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="Scope" value={CONSENT_SCOPE_LABELS[d.consent.scope]} />
          <Field label="Version" value={d.consent.version ?? 'Not recorded'} />
          <Field label="Recorded" value={formatLondonDateTime(d.consent.recordedAt)} />
        </dl>
      </section>

      {/* Summary */}
      <section className={cardClass} aria-labelledby="summary-heading">
        <h2 id="summary-heading" className={h2Class}>Summary for a firm</h2>
        <p className="mt-1 text-body-sm text-muted">Client details are withheld in this text.</p>
        {d.summary.error ? (
          <p role="alert" className="mt-3 rounded-md bg-crimson-tint p-3 text-body-sm text-crimson">
            {d.summary.error}
          </p>
        ) : (
          <>
            <pre className="mt-3 whitespace-pre-wrap rounded-md bg-paper p-3 font-mono text-xs text-ink">
              {d.summary.text ?? 'No summary available.'}
            </pre>
            <button
              type="button"
              onClick={copySummary}
              disabled={!d.summary.text}
              className={`${secondaryButton} mt-3`}
            >
              Copy summary
            </button>
            <FeedbackLine forKey="copy_summary" />
          </>
        )}
      </section>

      {/* Actions */}
      <section className={`${cardClass} space-y-6`} aria-labelledby="actions-heading">
        <h2 id="actions-heading" className={h2Class}>Actions</h2>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const name = summaryFirm.trim();
            if (!name) return;
            const ok = await runAction('summary_sent', {
              action: 'summary_sent',
              firmName: name,
              panelFirmId: panelIdFor(name),
              sraNumber: summarySra.trim() || null,
            });
            if (ok) {
              setSummaryFirm('');
              setSummarySra('');
            }
          }}
        >
          <fieldset>
            <legend className="text-body-sm font-semibold text-ink">Record summary sent</legend>
            <label htmlFor="summary-firm" className={`${labelClass} mt-2`}>Firm name</label>
            <input
              id="summary-firm"
              list="panel-firms"
              value={summaryFirm}
              maxLength={CRM_TEXT_LIMITS.firmName}
              onChange={(e) => setSummaryFirm(e.target.value)}
              required
              className={inputClass}
            />
            {summaryIsNonPanel ? (
              <div className="mt-2">
                <label htmlFor="summary-sra" className={labelClass}>
                  SRA number (optional, non-panel firm)
                </label>
                <input
                  id="summary-sra"
                  value={summarySra}
                  maxLength={CRM_TEXT_LIMITS.sraNumber}
                  onChange={(e) => setSummarySra(e.target.value)}
                  placeholder="e.g. 123456"
                  className={inputClass}
                />
                <p className="mt-1 text-xs text-muted">
                  Confirm this firm is SRA-regulated before sharing the summary (Privacy Policy section 4).
                </p>
              </div>
            ) : null}
            <button type="submit" disabled={busy} className={`${primaryButton} mt-2`}>
              Record summary sent
            </button>
          </fieldset>
          <FeedbackLine forKey="summary_sent" />
        </form>
        <datalist id="panel-firms">
          {d.panelFirms.map((f) => (
            <option key={f.id} value={f.firmName} />
          ))}
        </datalist>

        {declinableClaims.map((c) => (
          <form
            key={c.id}
            onSubmit={async (e) => {
              e.preventDefault();
              const reason = (declineReasons[c.id] ?? '').trim();
              if (!reason) return;
              const ok = await runAction(`decline_${c.id}`, { action: 'firm_declined', claimId: c.id, reason });
              if (ok) setDeclineReasons((prev) => ({ ...prev, [c.id]: '' }));
            }}
          >
            <fieldset>
              <legend className="text-body-sm font-semibold text-ink">
                Record firm declined: {c.firmLabel}
                {c.isOverdue ? <span className="ml-2 text-xs font-normal text-crimson">(Hold ended, still open)</span> : null}
              </legend>
              <label htmlFor={`decline-${c.id}`} className={`${labelClass} mt-2`}>Reason</label>
              <input
                id={`decline-${c.id}`}
                value={declineReasons[c.id] ?? ''}
                maxLength={CRM_TEXT_LIMITS.reason}
                onChange={(e) => setDeclineReasons((prev) => ({ ...prev, [c.id]: e.target.value }))}
                required
                className={inputClass}
              />
              <p className="mt-1 text-xs text-muted">{piiNoteHint}</p>
              <button type="submit" disabled={busy} className={`${primaryButton} mt-2`}>
                Record firm declined
              </button>
            </fieldset>
            <FeedbackLine forKey={`decline_${c.id}`} />
          </form>
        ))}

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const name = acceptedFirm.trim();
            if (!name) return;
            const ok = await runAction('firm_accepted', {
              action: 'firm_accepted',
              firmName: name,
              sraNumber: acceptedSra.trim() || null,
            });
            if (ok) {
              setAcceptedFirm('');
              setAcceptedSra('');
            }
          }}
        >
          <fieldset>
            <legend className="text-body-sm font-semibold text-ink">Record firm accepted</legend>
            <label htmlFor="accepted-firm" className={`${labelClass} mt-2`}>Firm name</label>
            <input
              id="accepted-firm"
              list="panel-firms"
              value={acceptedFirm}
              maxLength={CRM_TEXT_LIMITS.firmName}
              onChange={(e) => setAcceptedFirm(e.target.value)}
              required
              className={inputClass}
            />
            {acceptedIsNonPanel ? (
              <div className="mt-2">
                <label htmlFor="accepted-sra" className={labelClass}>
                  SRA number (optional, non-panel firm)
                </label>
                <input
                  id="accepted-sra"
                  value={acceptedSra}
                  maxLength={CRM_TEXT_LIMITS.sraNumber}
                  onChange={(e) => setAcceptedSra(e.target.value)}
                  placeholder="e.g. 123456"
                  className={inputClass}
                />
                <p className="mt-1 text-xs text-muted">
                  Confirm this firm is SRA-regulated before sharing contact details (Privacy Policy section 4).
                </p>
              </div>
            ) : null}
            <button type="submit" disabled={busy} className={`${primaryButton} mt-2`}>
              Record firm accepted
            </button>
          </fieldset>
          <FeedbackLine forKey="firm_accepted" />
        </form>

        {awaitingContact.map((c) => (
          <form
            key={c.id}
            onSubmit={async (e) => {
              e.preventDefault();
              await runAction(`contact_${c.id}`, { action: 'firm_contacted', claimId: c.id });
            }}
          >
            <fieldset>
              <legend className="text-body-sm font-semibold text-ink">Confirm contact: {c.firmLabel}</legend>
              <p className="mt-1 text-body-sm text-muted">Use this once the firm has told you it has contacted the employee.</p>
              <button type="submit" disabled={busy} className={`${primaryButton} mt-2`}>
                Confirm contact
              </button>
            </fieldset>
            <FeedbackLine forKey={`contact_${c.id}`} />
          </form>
        ))}

        {!d.closed && d.claims.filter((c) => c.isAccepted).map((c) => (
          <div key={`outcome_${c.id}`} className="space-y-4 border-t border-rule pt-4">
            {d.outcome?.value !== 'instructed' && d.outcome?.value !== 'completed' ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await runAction(`instructed_${c.id}`, { action: 'firm_instructed', claimId: c.id });
                }}
              >
                <fieldset>
                  <legend className="text-body-sm font-semibold text-ink">Record instructed: {c.firmLabel}</legend>
                  <p className="mt-1 text-body-sm text-muted">
                    Use this when a non-panel firm confirms it has been formally instructed or issued advice.
                  </p>
                  <button type="submit" disabled={busy} className={`${primaryButton} mt-2`}>
                    Mark as instructed
                  </button>
                </fieldset>
                <FeedbackLine forKey={`instructed_${c.id}`} />
              </form>
            ) : null}

            {d.outcome?.value !== 'completed' ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const feeNum = completedFee.trim() ? Number(completedFee.trim()) : null;
                  const ok = await runAction(`completed_${c.id}`, {
                    action: 'firm_completed',
                    claimId: c.id,
                    feeGbp: feeNum,
                  });
                  if (ok) setCompletedFee('');
                }}
              >
                <fieldset>
                  <legend className="text-body-sm font-semibold text-ink">Record completed: {c.firmLabel}</legend>
                  <p className="mt-1 text-body-sm text-muted">
                    Use this once the settlement agreement is signed and the matter is complete.
                  </p>
                  <div className="mt-2 max-w-xs">
                    <label htmlFor={`fee-${c.id}`} className={labelClass}>
                      Employer fee contribution, GBP ex-VAT (optional)
                    </label>
                    <input
                      id={`fee-${c.id}`}
                      type="number"
                      min="0"
                      max="500000"
                      step="0.01"
                      value={completedFee}
                      onChange={(e) => setCompletedFee(e.target.value)}
                      placeholder="e.g. 500"
                      className={inputClass}
                    />
                  </div>
                  <button type="submit" disabled={busy} className={`${primaryButton} mt-2`}>
                    Mark as completed
                  </button>
                </fieldset>
                <FeedbackLine forKey={`completed_${c.id}`} />
              </form>
            ) : null}
          </div>
        ))}

        {canReopen ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!confirmReopen) {
                setConfirmReopen(true);
                return;
              }
              const ok = await runAction('reopen', { action: 'reopen' });
              if (ok) setConfirmReopen(false);
            }}
          >
            <fieldset>
              <legend className="text-body-sm font-semibold text-ink">Reopen lead</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="submit" disabled={busy} className={primaryButton}>
                  {confirmReopen ? 'Yes, reopen this lead' : 'Reopen lead'}
                </button>
                {confirmReopen ? (
                  <button type="button" disabled={busy} onClick={() => setConfirmReopen(false)} className={secondaryButton}>
                    Cancel
                  </button>
                ) : null}
              </div>
            </fieldset>
            <FeedbackLine forKey="reopen" />
          </form>
        ) : null}

        {availableCloseReasons.length > 0 ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (effectiveCloseReason === 'other' && !closeNote.trim()) return;
              if (!confirmClose) {
                setConfirmClose(true);
                return;
              }
              const ok = await runAction('close', {
                action: 'close',
                reason: effectiveCloseReason,
                note: effectiveCloseReason === 'erased' ? undefined : closeNote.trim() || undefined,
              });
              if (ok) {
                setConfirmClose(false);
                setCloseNote('');
              }
            }}
          >
            <fieldset>
              <legend className="text-body-sm font-semibold text-ink">
                {isClosed ? 'Record consent withdrawal or erasure' : 'Close lead'}
              </legend>
              <label htmlFor="close-reason" className={`${labelClass} mt-2`}>Reason</label>
              <select
                id="close-reason"
                value={effectiveCloseReason}
                onChange={(e) => {
                  const next = e.target.value as ClosedReason;
                  setCloseReason(next);
                  if (next === 'erased') setCloseNote('');
                  setConfirmClose(false);
                }}
                className={inputClass}
              >
                {availableCloseReasons.map((r) => (
                  <option key={r} value={r}>
                    {CLOSED_REASON_LABELS[r]}
                  </option>
                ))}
              </select>
              {effectiveCloseReason === 'erased' ? (
                <p className="mt-2 text-xs text-muted">
                  No note is stored when closing as erased so the retained erasure record stays minimal.
                </p>
              ) : (
                <>
                  <label htmlFor="close-note" className={`${labelClass} mt-2`}>
                    Note{effectiveCloseReason === 'other' ? ' (required)' : ' (optional)'}
                  </label>
                  <textarea
                    id="close-note"
                    value={closeNote}
                    maxLength={CRM_TEXT_LIMITS.note}
                    required={effectiveCloseReason === 'other'}
                    onChange={(e) => setCloseNote(e.target.value)}
                    rows={3}
                    className={`${inputClass} py-2`}
                  />
                  <p className="mt-1 text-xs text-muted">{piiNoteHint}</p>
                </>
              )}
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="submit" disabled={busy} className={primaryButton}>
                  {confirmClose ? 'Yes, close this lead' : 'Close lead'}
                </button>
                {confirmClose ? (
                  <button type="button" disabled={busy} onClick={() => setConfirmClose(false)} className={secondaryButton}>
                    Cancel
                  </button>
                ) : null}
              </div>
            </fieldset>
            <FeedbackLine forKey="close" />
          </form>
        ) : null}

        {!isErased && !isConsentWithdrawn ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await runAction('set_next_action', {
                action: 'set_next_action',
                text: nextText.trim(),
                due: nextDue || null,
              });
            }}
          >
            <fieldset>
              <legend className="text-body-sm font-semibold text-ink">Save next action</legend>
              <label htmlFor="next-text" className={`${labelClass} mt-2`}>Next action</label>
              <input
                id="next-text"
                value={nextText}
                maxLength={CRM_TEXT_LIMITS.nextAction}
                onChange={(e) => setNextText(e.target.value)}
                className={inputClass}
              />
              <p className="mt-1 text-xs text-muted">{piiNoteHint}</p>
              <label htmlFor="next-due" className={`${labelClass} mt-2`}>Due date (UK day)</label>
              <input
                id="next-due"
                type="date"
                value={nextDue}
                onChange={(e) => setNextDue(e.target.value)}
                className={inputClass}
              />
              {d.nextAction.due ? (
                <p className="mt-1 text-xs text-muted">Currently due {formatDayKey(d.nextAction.due)}.</p>
              ) : null}
              <button type="submit" disabled={busy} className={`${primaryButton} mt-2`}>
                Save next action
              </button>
            </fieldset>
            <FeedbackLine forKey="set_next_action" />
          </form>
        ) : null}

        {!isErased ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const note = noteText.trim();
              if (!note) return;
              const ok = await runAction('note', { action: 'note', note });
              if (ok) setNoteText('');
            }}
          >
            <fieldset>
              <legend className="text-body-sm font-semibold text-ink">Save note</legend>
              <label htmlFor="note-text" className={`${labelClass} mt-2`}>Note</label>
              <textarea
                id="note-text"
                value={noteText}
                maxLength={CRM_TEXT_LIMITS.note}
                onChange={(e) => setNoteText(e.target.value)}
                rows={4}
                required
                className={`${inputClass} py-2`}
              />
              <p className="mt-1 text-xs text-muted">{piiNoteHint}</p>
              <button type="submit" disabled={busy} className={`${primaryButton} mt-2`}>
                Save note
              </button>
            </fieldset>
            <FeedbackLine forKey="note" />
          </form>
        ) : null}
      </section>

      {/* Operational fee and 48-hour credit ledger (internal tracking only) */}
      <section className={`${cardClass} space-y-4`} aria-labelledby="ledger-heading">
        <div>
          <h2 id="ledger-heading" className={h2Class}>Operational fee and credit ledger</h2>
          <p className="mt-1 text-xs text-muted">
            Internal operational tracking only. No in-app invoicing. Confirm the FCA Claims Management Regulation position before per-lead billing.
          </p>
        </div>
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field
            label="Introduction fee (GBP)"
            value={
              d.ledger.introductionFeeGbp !== null
                ? `£${d.ledger.introductionFeeGbp.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                : 'Not recorded'
            }
          />
          <Field
            label="Credit issued (GBP)"
            value={
              d.ledger.creditGbp !== null
                ? `£${d.ledger.creditGbp.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                : 'None'
            }
          />
          <Field
            label="Credit reason & date"
            value={
              d.ledger.creditedAt
                ? `${d.ledger.creditReason ?? 'No reason'} (${formatLondonDateTime(d.ledger.creditedAt)})`
                : 'None'
            }
          />
        </dl>
        {!isErased ? (
          <div className="grid grid-cols-1 gap-4 border-t border-rule pt-4 lg:grid-cols-2">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const amount = Number(introFee.trim());
                if (!Number.isFinite(amount)) return;
                const ok = await runAction('fee_recorded', {
                  action: 'fee_recorded',
                  feeGbp: amount,
                  note: introFeeNote.trim() || undefined,
                });
                if (ok) {
                  setIntroFee('');
                  setIntroFeeNote('');
                }
              }}
            >
              <fieldset>
                <legend className="text-body-sm font-semibold text-ink">Record introduction fee</legend>
                <label htmlFor="intro-fee-gbp" className={`${labelClass} mt-2`}>
                  Fee amount (GBP)
                </label>
                <input
                  id="intro-fee-gbp"
                  type="number"
                  min="0"
                  max="500000"
                  step="0.01"
                  required
                  value={introFee}
                  onChange={(e) => setIntroFee(e.target.value)}
                  placeholder="e.g. 150.00"
                  className={inputClass}
                />
                <label htmlFor="intro-fee-note" className={`${labelClass} mt-2`}>
                  Operational note (optional)
                </label>
                <input
                  id="intro-fee-note"
                  type="text"
                  maxLength={CRM_TEXT_LIMITS.reason}
                  value={introFeeNote}
                  onChange={(e) => setIntroFeeNote(e.target.value)}
                  className={inputClass}
                />
                <button type="submit" disabled={busy} className={`${secondaryButton} mt-2`}>
                  Record fee
                </button>
              </fieldset>
              <FeedbackLine forKey="fee_recorded" />
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const amount = Number(creditAmount.trim());
                const reason = creditReason.trim();
                if (!Number.isFinite(amount) || !reason) return;
                const ok = await runAction('credit_issued', {
                  action: 'credit_issued',
                  creditGbp: amount,
                  reason,
                });
                if (ok) {
                  setCreditAmount('');
                  setCreditReason('');
                }
              }}
            >
              <fieldset>
                <legend className="text-body-sm font-semibold text-ink">Issue 48-hour unreachable credit</legend>
                <label htmlFor="credit-gbp" className={`${labelClass} mt-2`}>
                  Credit amount (GBP)
                </label>
                <input
                  id="credit-gbp"
                  type="number"
                  min="0.01"
                  max="500000"
                  step="0.01"
                  required
                  value={creditAmount}
                  onChange={(e) => setCreditAmount(e.target.value)}
                  placeholder="e.g. 150.00"
                  className={inputClass}
                />
                <label htmlFor="credit-reason" className={`${labelClass} mt-2`}>
                  Reason (required)
                </label>
                <input
                  id="credit-reason"
                  type="text"
                  maxLength={CRM_TEXT_LIMITS.reason}
                  required
                  value={creditReason}
                  onChange={(e) => setCreditReason(e.target.value)}
                  placeholder="e.g. Employee unreachable within 48 hours"
                  className={inputClass}
                />
                <button type="submit" disabled={busy} className={`${secondaryButton} mt-2`}>
                  Record credit
                </button>
              </fieldset>
              <FeedbackLine forKey="credit_issued" />
            </form>
          </div>
        ) : null}
      </section>

      {/* Data protection (UK GDPR Art. 15 SAR Export & Art. 17 Erasure) */}
      <section className={`${cardClass} space-y-4`} aria-labelledby="gdpr-heading">
        <div>
          <h2 id="gdpr-heading" className={h2Class}>Data protection (UK GDPR)</h2>
          <p className="mt-1 text-xs text-muted">
            Verify the data subject&apos;s identity (Art. 12(6)) before exporting or erasing records. See docs/LEAD_DATA_REQUESTS_PROCEDURE.md.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!isErased ? (
            <button type="button" onClick={handleSarExport} disabled={busy} className={secondaryButton}>
              {pendingKey === 'sar_export' ? 'Exporting SAR bundle' : 'Export SAR bundle (JSON)'}
            </button>
          ) : (
            <p className="text-xs text-muted">SAR export is unavailable because this lead has been erased.</p>
          )}
        </div>
        <FeedbackLine forKey="sar_export" />

        {!isErased ? (
          <form
            className="rounded-md border border-crimson/30 bg-crimson-tint/40 p-4 space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              await handleGdprErase();
            }}
          >
            <h3 className="text-body-sm font-bold text-crimson">Permanent erasure (UK GDPR Art. 17)</h3>
            <p className="text-xs text-ink-2">
              This atomically scrubs all personal data, Art. 9 Special Category Data, quasi-identifiers, claim notes,
              and prior timeline details, releases open holds, deletes matching email captures and OTP rows, and keeps
              only a minimal compliance record.
            </p>
            <div className="max-w-xs">
              <label htmlFor="erase-confirm" className={labelClass}>
                Type ERASE to confirm
              </label>
              <input
                id="erase-confirm"
                type="text"
                value={eraseConfirmInput}
                onChange={(e) => setEraseConfirmInput(e.target.value)}
                placeholder="ERASE"
                className={inputClass}
              />
            </div>
            <button
              type="submit"
              disabled={busy || eraseConfirmInput.trim() !== 'ERASE'}
              className="min-h-11 rounded-md bg-crimson px-4 text-body-sm font-semibold text-card disabled:opacity-50"
            >
              {pendingKey === 'gdpr_erase' ? 'Erasing lead' : 'Erase lead data'}
            </button>
            <FeedbackLine forKey="gdpr_erase" />
          </form>
        ) : null}

        {eraseResult ? (
          <div className="rounded-md border border-coral bg-amber-tint p-4 space-y-2" role="status">
            <h3 className="text-body-sm font-bold text-ink">
              Art. 19 firm notification list for {eraseResult.reference}
            </h3>
            <p className="text-xs text-ink-2">
              Notify every firm listed below by lead reference ({eraseResult.reference}) and date only. Never re-disclose
              the employee&apos;s name, email, or phone.
            </p>
            <dl className="grid grid-cols-1 gap-2 sm:grid-cols-3 pt-1">
              <Field
                label="Firms with contact details"
                value={
                  eraseResult.art19NotificationList.firmsWithDetails.length > 0
                    ? eraseResult.art19NotificationList.firmsWithDetails.join(', ')
                    : 'None'
                }
              />
              <Field
                label="Firms with summary only"
                value={
                  eraseResult.art19NotificationList.firmsWithSummary.length > 0
                    ? eraseResult.art19NotificationList.firmsWithSummary.join(', ')
                    : 'None'
                }
              />
              <Field
                label="Partner firm"
                value={
                  eraseResult.art19NotificationList.partnerFirm
                    ? `${eraseResult.art19NotificationList.partnerFirm.firmName ?? 'Name not found'} (${eraseResult.art19NotificationList.partnerFirm.reference})`
                    : 'None'
                }
              />
            </dl>
          </div>
        ) : null}
      </section>

      {/* Firms and claims */}
      <section className={cardClass} aria-labelledby="firms-heading">
        <h2 id="firms-heading" className={h2Class}>Firms</h2>
        <h3 className="mt-3 text-xs font-semibold text-ink-2">Firms with the contact details</h3>
        <p className="text-body-sm text-ink">
          {d.firmsWithDetails.length > 0 ? d.firmsWithDetails.join(', ') : 'None'}
        </p>
        <h3 className="mt-3 text-xs font-semibold text-ink-2">Firms that received a summary (not accepted)</h3>
        <p className="text-body-sm text-ink">
          {d.firmsWithSummary.length > 0 ? d.firmsWithSummary.join(', ') : 'None'}
        </p>
        {d.partnerFirm ? (
          <div className="mt-3">
            <h3 className="text-xs font-semibold text-ink-2">Partner firm</h3>
            <p className="text-body-sm text-ink">
              {d.partnerFirm.firmName ?? 'Name not found'} (reference {d.partnerFirm.reference})
            </p>
            {d.partnerFirm.lookupError ? (
              <p role="alert" className="mt-1 rounded-md bg-crimson-tint p-3 text-body-sm text-crimson">
                {d.partnerFirm.lookupError}
              </p>
            ) : null}
          </div>
        ) : null}
        <h3 className="mt-4 text-xs font-semibold text-ink-2">Claims</h3>
        {d.claims.length === 0 ? (
          <p className="text-body-sm text-ink">None</p>
        ) : (
          <ul className="mt-1 space-y-2">
            {d.claims.map((c) => (
              <li key={c.id} className="rounded-md bg-paper p-3 text-body-sm text-ink">
                <span className="font-semibold">{c.firmLabel}</span>: {c.statusLabel}
                <span className="block text-xs text-muted">{claimTimes(c)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Timeline */}
      <section className={cardClass} aria-labelledby="timeline-heading">
        <h2 id="timeline-heading" className={h2Class}>Timeline</h2>
        {d.timeline.length === 0 ? (
          <p className="mt-2 text-body-sm text-ink">Nothing recorded yet</p>
        ) : (
          <ol className="mt-3 space-y-3">
            {d.timeline.map((t) => (
              <li
                key={`${t.source}-${t.sourceId}-${t.at}-${t.label}`}
                className="border-l-2 border-rule-strong pl-3 text-body-sm text-ink"
              >
                <span className="block text-xs text-muted">{formatLondonDateTime(t.at)}</span>
                <span className="font-semibold">{t.label}</span>
                {t.firmName ? <span>: {t.firmName}</span> : null}
                {t.actor ? <span className="block text-xs text-muted">By {t.actor}</span> : null}
                {t.detail ? <span className="block whitespace-pre-wrap">{t.detail}</span> : null}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
