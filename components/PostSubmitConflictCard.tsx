'use client';

import React, { useState } from 'react';
import { trackClientEvent } from '@/lib/telemetry';

export type SigningDeadlineOption = 'within_48h' | 'this_week' | 'ten_plus_days' | 'no_deadline';
export type EmploymentStatusOption = 'still_employed' | 'ended';

interface PostSubmitConflictCardProps {
  leadId?: string;
  email: string;
  source?: string;
}

const DEADLINE_OPTIONS: Array<{ id: SigningDeadlineOption; label: string }> = [
  { id: 'within_48h', label: 'Within 48 hours' },
  { id: 'this_week', label: 'This week' },
  { id: 'ten_plus_days', label: '10+ days' },
  { id: 'no_deadline', label: 'No deadline yet' },
];

/*
 * These render as sections of the success card in InlineSolicitorIntakeCard, so they use
 * its divider and serif sub-heading pattern rather than drawing cards of their own.
 */
const SECTION = 'mt-5 pt-4 border-t border-[#EFEAE0]';
const SECTION_HEADING = 'font-serif text-[17px] font-bold text-[#0B1F3A] m-0 leading-snug';
const SECTION_BODY = 'text-[14.5px] text-[#5B6577] leading-[1.6] m-0';
const ERROR_TEXT = 'text-[14px] font-medium text-[#A64120] m-0';
const FOCUS = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1F3A] focus-visible:ring-offset-2';
const CHOICE_BASE = `min-h-[44px] px-3.5 py-2 rounded-lg text-[14.5px] font-medium border text-left cursor-pointer transition-colors disabled:opacity-60 disabled:cursor-default ${FOCUS}`;
const CHOICE_ON = 'bg-[#0B1F3A] text-white border-[#0B1F3A]';
const CHOICE_OFF = 'bg-white text-[#0B1F3A] border-[#E2DCCE] hover:border-[#0B1F3A]/50';
const TEXT_BUTTON_BASE = `min-h-[44px] inline-flex items-center text-[14px] font-semibold underline underline-offset-2 hover:text-[#0B1F3A] bg-transparent border-0 p-0 cursor-pointer ${FOCUS}`;
const TEXT_BUTTON = `${TEXT_BUTTON_BASE} text-[#A64120]`;

function toYmd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatUkDate(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

function CheckIcon() {
  return (
    <span className="w-6 h-6 rounded-full bg-[#0B1F3A] flex items-center justify-center shrink-0" aria-hidden="true">
      <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
      </svg>
    </span>
  );
}

/** A saved answer collapsed to one line, with a way back in. */
function SavedLine({ children, onChange, changeLabel }: { children: React.ReactNode; onChange?: () => void; changeLabel?: string }) {
  return (
    <div className="flex items-start gap-3" role="status">
      <CheckIcon />
      <p className="text-[14.5px] text-[#0B1F3A] leading-[1.5] m-0 pt-0.5 flex-1 min-w-0">{children}</p>
      {onChange && (
        <button type="button" onClick={onChange} className={`${TEXT_BUTTON} -mt-2.5 shrink-0`} aria-label={changeLabel}>
          Change
        </button>
      )}
    </div>
  );
}

/**
 * Leaving-date question, shown first on the success screen. One tap for "still employed";
 * "yes" reveals a date field. Feeds the tribunal time-limit check in the solicitor dossier.
 */
function LeavingDateSection({ leadId, email, source }: { leadId?: string; email: string; source: string }) {
  const [choice, setChoice] = useState<EmploymentStatusOption | ''>('');
  const [terminationDate, setTerminationDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedAs, setSavedAs] = useState<{ status: EmploymentStatusOption; date?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const today = new Date();
  const minDate = toYmd(new Date(today.getFullYear() - 2, today.getMonth(), today.getDate()));
  const maxDate = toYmd(new Date(today.getFullYear() + 1, today.getMonth(), today.getDate()));

  const save = async (status: EmploymentStatusOption, date?: string) => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/lead/enrich/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadId, email, employmentStatus: status, terminationDate: date }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || '');
      setSavedAs({ status, date });
      trackClientEvent('lead_employment_status_saved', { source, employment_status: status });
    } catch (err: unknown) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : "We couldn't save this. Try again, or tell your solicitor on the call."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className={SECTION} aria-labelledby="sc-leaving-heading">
      {savedAs ? (
        <SavedLine
          changeLabel="Change your leaving date answer"
          onChange={() => {
            setSavedAs(null);
            setChoice(savedAs.status);
          }}
        >
          {savedAs.status === 'still_employed' ? (
            <><strong>Still employed.</strong> If you leave, check your time limit with a solicitor straight away.</>
          ) : (
            <><strong>Leaving date: {formatUkDate(savedAs.date as string)}.</strong> Time limits are strict. Check yours with a solicitor now, without waiting to hear from us.</>
          )}
        </SavedLine>
      ) : (
        <form
          noValidate
          onSubmit={e => {
            e.preventDefault();
            if (!terminationDate) {
              setError('Enter your leaving date to save it.');
              return;
            }
            save('ended', terminationDate);
          }}
        >
          <fieldset className="border-0 p-0 m-0 min-w-0">
            <legend id="sc-leaving-heading" className={`${SECTION_HEADING} p-0`}>
              Has your employment ended?
            </legend>
            <p className={`${SECTION_BODY} mt-1 mb-3`}>
              Tribunal time limits run from your leaving date, so it is worth getting yours checked early.
            </p>
            {/* Side by side when both labels fit on one line, stacked full width when they do not. */}
            <div className="flex flex-wrap gap-2 [&>button]:flex-1 [&>button]:basis-[11.5rem]">
              <button
                type="button"
                aria-pressed={choice === 'ended'}
                aria-expanded={choice === 'ended'}
                aria-controls="sc-leaving-date-field"
                disabled={saving}
                onClick={() => {
                  setChoice(choice === 'ended' ? '' : 'ended');
                  setError(null);
                }}
                className={`${CHOICE_BASE} ${choice === 'ended' ? CHOICE_ON : CHOICE_OFF}`}
              >
                Yes, or date agreed
              </button>
              <button
                type="button"
                aria-pressed={choice === 'still_employed'}
                disabled={saving}
                onClick={() => {
                  setChoice('still_employed');
                  setTerminationDate('');
                  save('still_employed');
                }}
                className={`${CHOICE_BASE} ${choice === 'still_employed' ? CHOICE_ON : CHOICE_OFF}`}
              >
                No, still employed
              </button>
            </div>
          </fieldset>

          {choice === 'ended' && (
            <div id="sc-leaving-date-field" className="mt-4">
              <label htmlFor="sc-enrich-termination" className="block text-[14.5px] font-semibold text-[#0B1F3A]">
                Leaving date
              </label>
              <p id="sc-enrich-termination-hint" className="text-[13.5px] text-[#5B6577] leading-[1.5] mt-0.5 mb-2">
                Your last day of employment, or the date you have agreed to leave.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="sc-enrich-termination"
                  type="date"
                  value={terminationDate}
                  min={minDate}
                  max={maxDate}
                  aria-describedby={`sc-enrich-termination-hint${error ? ' sc-leaving-error' : ''}`}
                  aria-invalid={Boolean(error)}
                  onChange={e => {
                    setTerminationDate(e.target.value);
                    if (error) setError(null);
                  }}
                  className="sm:flex-1 min-h-[46px] px-3.5 py-2.5 rounded-xl bg-white border border-[#E2DCCE] text-base text-[#0B1F3A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1F3A]"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className={`min-h-[46px] px-5 py-2.5 rounded-lg bg-[#0B1F3A] hover:bg-[#1A2F4E] text-white text-[14.5px] font-semibold cursor-pointer transition-colors disabled:opacity-60 disabled:cursor-default ${FOCUS}`}
                >
                  {saving ? 'Saving' : 'Save date'}
                </button>
              </div>
            </div>
          )}

          {saving && choice === 'still_employed' && (
            <p className="text-[13.5px] text-[#5B6577] mt-2 mb-0" role="status">Saving</p>
          )}
          {error && (
            <p id="sc-leaving-error" role="alert" className={`${ERROR_TEXT} mt-2`}>
              {error}
            </p>
          )}
        </form>
      )}
    </section>
  );
}

/** Optional employer details for the solicitor's conflict check. Collapsed by default. */
function EmployerDetailsSection({ leadId, email, source }: { leadId?: string; email: string; source: string }) {
  const [employerName, setEmployerName] = useState('');
  const [signingDeadline, setSigningDeadline] = useState<SigningDeadlineOption | ''>('');
  const [hasDraftAgreement, setHasDraftAgreement] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [skipped, setSkipped] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employerName.trim() && !signingDeadline && !hasDraftAgreement) {
      setError("Add your employer's name or a deadline, or choose Skip.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/lead/enrich/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leadId,
          email,
          employerName: employerName.trim() || undefined,
          signingDeadline: signingDeadline || undefined,
          hasDraftAgreement,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || '');

      setSaved(true);
      trackClientEvent('lead_conflict_enriched', {
        source,
        has_employer_name: Boolean(employerName.trim()),
        signing_deadline: signingDeadline || 'none',
        has_draft_agreement: hasDraftAgreement,
      });
    } catch (err: unknown) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : "We couldn't save these details. Try again, or share them on the call."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSkip = () => {
    setSkipped(true);
    trackClientEvent('lead_conflict_skipped', { source });
    if (leadId && email) {
      fetch('/api/lead/enrich/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadId, email, skipped: true }),
      }).catch(() => {});
    }
  };

  if (skipped) {
    return (
      <section className={SECTION}>
        <p className={SECTION_BODY}>No problem. A firm that takes your case on will ask for your employer&apos;s name.</p>
      </section>
    );
  }

  if (saved) {
    return (
      <section className={SECTION}>
        <SavedLine>
          <strong>Employer details saved.</strong> Your solicitor can run their conflict check before they call.
        </SavedLine>
      </section>
    );
  }

  return (
    <section className={SECTION} aria-labelledby="sc-employer-heading">
      <h4 id="sc-employer-heading" className={SECTION_HEADING}>
        Your employer&apos;s details <span className="font-sans text-[14px] font-normal text-[#5B6577]">(optional)</span>
      </h4>
      <p className={`${SECTION_BODY} mt-1`}>
        Solicitors must check for conflicts of interest before advising you. Adding your employer&apos;s name now saves time on the first call. We never contact your employer.
      </p>

      {!expanded ? (
        <button
          type="button"
          aria-expanded={false}
          aria-controls="sc-employer-form"
          onClick={() => setExpanded(true)}
          className={`${TEXT_BUTTON} mt-1`}
        >
          Add employer details
        </button>
      ) : (
        <form id="sc-employer-form" onSubmit={handleSave} className="mt-4 space-y-4">
          <div>
            <label htmlFor="sc-enrich-employer" className="block text-[14.5px] font-semibold text-[#0B1F3A] mb-1.5">
              Employer name
            </label>
            <input
              id="sc-enrich-employer"
              type="text"
              value={employerName}
              onChange={e => setEmployerName(e.target.value)}
              autoComplete="organization"
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-white border border-[#E2DCCE] text-base text-[#0B1F3A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1F3A]"
            />
          </div>

          <fieldset className="border-0 p-0 m-0 min-w-0">
            <legend className="block text-[14.5px] font-semibold text-[#0B1F3A] mb-2 p-0">
              When does your employer want you to sign?
            </legend>
            <div className="grid grid-cols-2 gap-2">
              {DEADLINE_OPTIONS.map(opt => {
                const selected = signingDeadline === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setSigningDeadline(selected ? '' : opt.id)}
                    className={`${CHOICE_BASE} ${selected ? CHOICE_ON : CHOICE_OFF}`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={hasDraftAgreement}
              onChange={e => setHasDraftAgreement(e.target.checked)}
              className="mt-1 w-4 h-4 accent-[#0B1F3A] rounded"
            />
            <span className="text-[14.5px] text-[#0B1F3A] leading-snug">
              I have a written draft settlement agreement
            </span>
          </label>

          {error && (
            <p role="alert" className={ERROR_TEXT}>
              {error}
            </p>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center gap-x-5 gap-y-1 pt-1">
            <button
              type="submit"
              disabled={saving}
              className={`min-h-[46px] px-5 py-2.5 rounded-lg bg-[#0B1F3A] hover:bg-[#1A2F4E] text-white text-[14.5px] font-semibold cursor-pointer transition-colors disabled:opacity-60 disabled:cursor-default ${FOCUS}`}
            >
              {saving ? 'Saving' : 'Save details'}
            </button>
            <button type="button" onClick={handleSkip} className={`${TEXT_BUTTON_BASE} self-start sm:self-auto text-[#5B6577]`}>
              Skip, I&apos;ll share this on the call
            </button>
          </div>

          <p className="text-[13px] text-[#5B6577] leading-[1.55] m-0">
            Confidential under UK GDPR. SRA-regulated firms see your employer&apos;s name, without your name or contact details, so they can check for conflicts before accepting. We never contact your employer.
          </p>
        </form>
      )}
    </section>
  );
}

export default function PostSubmitConflictCard({ leadId, email, source = 'post_submit_card' }: PostSubmitConflictCardProps) {
  return (
    <>
      <LeavingDateSection leadId={leadId} email={email} source={source} />
      <EmployerDetailsSection leadId={leadId} email={email} source={source} />
    </>
  );
}
