'use client'

import React, { useState, useEffect, useRef } from 'react'
import { Ga4TelemetryClient } from '@/components/telemetry/Ga4TelemetryClient'
import { trackClientEvent } from '@/lib/telemetry'
import { hasAnalyticsConsent } from '@/lib/consent'
import { getMinimumShortfall } from '@/lib/calculations'
import PostcodeInput from '@/components/PostcodeInput'
import { isPlausibleUkPostcode, normalisePostcode, type PostcodeLookup } from '@/lib/postcodes'
import PostSubmitConflictCard from '@/components/PostSubmitConflictCard'

interface Props {
  verdict?: string
  offer?: string | number
  salary?: string | number
  years?: string | number
  months?: string | number
  disputeReason?: string
  disputeReasonLabel?: string
  sourceUrl?: string
  initialEmail?: string
  hideEmailCapture?: boolean
  isCanary?: boolean
  className?: string
  saveParams?: Record<string, string | number>
  resultSummary?: {
    minimum: number
    effectiveOffer: number
    typicalLow: number
    typicalHigh: number
    typicalHighUncapped: boolean
    estimatedNet: number
  }
}

function getVerdictFraming(
  verdict: string,
  offerNum: number,
  resultSummary?: Props['resultSummary']
) {
  if (offerNum <= 0 && (!verdict || verdict === 'unknown')) {
    return {
      heading: 'Speak with an independent employment solicitor',
      subtext: 'Connect privately with 1 SRA-regulated employment solicitor. No call centres.',
      benefit1: 'Check your £30,000 tax split, notice pay, and restrictive covenants',
      ctaLabel: 'Connect with a specialist solicitor →',
    }
  }
  if (offerNum <= 0) {
    return {
      heading: 'Expecting an offer? Protect your position first',
      subtext: 'Know what to look for with 1 SRA-regulated solicitor before terms hit your inbox.',
      benefit1: 'Understand your calculated minimum and tax split before HR tables a figure',
      ctaLabel: 'Connect with a specialist solicitor →',
    }
  }
  if (verdict === 'BELOW_MINIMUM') {
    const shortfall = resultSummary ? getMinimumShortfall(resultSummary) : 0
    const formattedShortfall = shortfall > 0 ? `£${shortfall.toLocaleString('en-GB')}` : ''
    return {
      heading: formattedShortfall
        ? `Why is your offer ${formattedShortfall} below your calculated minimum?`
        : 'Why is your offer below your calculated minimum?',
      subtext: 'Have 1 independent SRA-regulated employment solicitor review your notice pay and calculated minimum.',
      benefit1: 'Spot missing notice pay, holiday pay, or redundancy shortfalls before replying to HR',
      ctaLabel: formattedShortfall
        ? `Review my ${formattedShortfall} shortfall with a solicitor →`
        : 'Review my shortfall with a solicitor →',
    }
  }
  if (verdict === 'BELOW_TYPICAL') {
    return {
      heading: 'Below typical UK payouts. Worth a solicitor review?',
      subtext: 'First offers are often a starting point. Speak privately with 1 SRA-regulated solicitor.',
      benefit1: 'Check if tax on notice pay (PILON) or missing clauses are reducing your payout',
      ctaLabel: 'Connect with a specialist solicitor →',
    }
  }
  return {
    heading: 'Strong numbers. Could the fine print still cost you?',
    subtext: "A settlement agreement isn't binding until you've had independent advice, usually from a solicitor (s.203 ERA 1996).",
    benefit1: 'Catch non-compete clauses or tax traps on your £30,000 exemption before signing',
    ctaLabel: 'Arrange my s.203 solicitor sign-off →',
  }
}

export default function InlineSolicitorIntakeCard({
  verdict = 'unknown',
  offer = '',
  salary = '',
  years = '',
  months = '',
  disputeReason = 'redundancy',
  disputeReasonLabel = '',
  sourceUrl = '/results/',
  initialEmail = '',
  isCanary = false,
  className = '',
  saveParams,
  resultSummary,
}: Props) {
  // 1 = name + email, 2 = phone + consent, 3 = confirm emailed code (lead is only written after step 3)
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [otpCode, setOtpCode] = useState('')
  const [otpSending, setOtpSending] = useState(false)
  const [otpNotice, setOtpNotice] = useState<string | null>(null)
  // Email address the current code was sent to. The code is sent in the background
  // when step 1 completes, so it is usually waiting in the inbox by the code step.
  const [otpSentFor, setOtpSentFor] = useState<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const lastAutoSubmittedCodeRef = useRef<string | null>(null)
  const pendingOtpSendRef = useRef<Promise<boolean> | null>(null)
  // Signed token from /api/otp/verify. Kept so a failed /api/lead call can be retried
  // without asking for a new code (the code itself is single-use).
  const verificationTokenRef = useRef<string | null>(null)
  const [name, setName] = useState('')
  const [email, setEmail] = useState(initialEmail)
  const [phone, setPhone] = useState('')
  const [postcode, setPostcode] = useState('')
  const [postcodeLookup, setPostcodeLookup] = useState<PostcodeLookup | null>(null)
  const [contactTime, setContactTime] = useState<'Morning' | 'Afternoon' | 'Evening' | null>(null)
  const [consent, setConsent] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [triageId, setTriageId] = useState<string | null>(null)
  const [leadId, setLeadId] = useState<string | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [honeypot, setHoneypot] = useState('')

  const cardRef = useRef<HTMLDivElement>(null)
  const formStartedRef = useRef(false)
  const inViewTrackedRef = useRef(false)
  const draftHydratedRef = useRef(false)

  const offerNum = Number(offer) || 0
  const salaryNum = Number(salary) || 0
  const yearsNum = Number(years) || 0
  const monthsNum = Number(months) || 0
  const totalServiceMonths = Math.max(0, Math.round(yearsNum * 12 + monthsNum))
  const framing = getVerdictFraming(verdict, offerNum, resultSummary)

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem('sc_intake_draft')
      if (raw) {
        const parsed = JSON.parse(raw)
        const restoredName = typeof parsed.name === 'string' ? parsed.name : ''
        const restoredEmail = typeof parsed.email === 'string' ? parsed.email : ''
        const effectiveEmail = initialEmail || restoredEmail
        if (restoredName) setName(restoredName)
        if (!initialEmail && restoredEmail) setEmail(restoredEmail)
        if (typeof parsed.phone === 'string' && parsed.phone) setPhone(parsed.phone)
        if (typeof parsed.postcode === 'string' && parsed.postcode) setPostcode(parsed.postcode)
        if (parsed.contactTime === 'Morning' || parsed.contactTime === 'Afternoon' || parsed.contactTime === 'Evening') {
          setContactTime(parsed.contactTime)
        }
        // A restored step 3 goes back to step 2: any code sent earlier may have expired.
        if ((parsed.step === 2 || parsed.step === 3) && effectiveEmail.trim()) {
          setStep(2)
        }
      }
    } catch {
      // Safe fallback
    } finally {
      draftHydratedRef.current = true
    }
  }, [initialEmail])

  useEffect(() => {
    if (!draftHydratedRef.current || submitted) return
    try {
      sessionStorage.setItem(
        'sc_intake_draft',
        JSON.stringify({ name, email, phone, postcode, contactTime, step })
      )
    } catch {
      // Safe fallback
    }
  }, [name, email, phone, postcode, contactTime, step, submitted])

  const hasPhoneInput = phone.trim().length > 0

  useEffect(() => {
    const el = cardRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !inViewTrackedRef.current) {
          inViewTrackedRef.current = true
          trackClientEvent('intake_card_in_view', { verdict, has_offer: offerNum > 0 })
          observer.disconnect()
        }
      },
      { threshold: 0.35 }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [verdict, offerNum])

  function handleFormFocus() {
    if (!formStartedRef.current) {
      formStartedRef.current = true
      Ga4TelemetryClient.trackLeadFunnelStarted('inline_intake_2step', verdict)
      trackClientEvent('intake_started', { verdict, has_offer: offerNum > 0 })
      trackClientEvent('intake_step1_started', { verdict, has_offer: offerNum > 0 })
    }
  }

  function handlePhoneChange(value: string) {
    setPhone(value)
    if (value.trim().length === 0) {
      setContactTime(null)
    }
  }

  // silent: used for the background send after step 1, where a failure should not show
  // an error; step 2 simply retries the send if no code went out.
  async function sendOtp(options: { silent?: boolean } = {}): Promise<boolean> {
    const targetEmail = email.trim().toLowerCase()
    setOtpSending(true)
    try {
      const res = await fetch('/api/otp/send/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: targetEmail, form_type: 'employee' }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (!options.silent) {
          setError(data.error || 'We could not send your code. Please try again in a moment.')
        }
        trackClientEvent('intake_otp_send_failed', { verdict, status: res.status, silent: Boolean(options.silent) })
        return false
      }
      setOtpSentFor(targetEmail)
      trackClientEvent('intake_otp_sent', { verdict, has_offer: offerNum > 0, early: Boolean(options.silent) })
      return true
    } catch {
      if (!options.silent) {
        setError('We could not send your code. Please check your connection and try again.')
      }
      trackClientEvent('intake_otp_send_failed', { verdict, status: 0, silent: Boolean(options.silent) })
      return false
    } finally {
      setOtpSending(false)
    }
  }

  function handleOtpChange(value: string) {
    const digits = value.replace(/\D/g, '').slice(0, 6)
    setOtpCode(digits)
    // Auto-submit once 6 digits are typed or pasted (once per distinct code, so a
    // wrong code is not resubmitted in a loop).
    if (digits.length === 6 && !submitting && lastAutoSubmittedCodeRef.current !== digits) {
      lastAutoSubmittedCodeRef.current = digits
      setTimeout(() => formRef.current?.requestSubmit(), 0)
    }
  }

  async function handleResendOtp() {
    setError(null)
    setOtpNotice(null)
    verificationTokenRef.current = null
    lastAutoSubmittedCodeRef.current = null
    setOtpCode('')
    const sent = await sendOtp()
    if (sent) {
      setOtpNotice(`New code sent to ${email.trim()}.`)
      document.getElementById('sc-otp-code')?.focus()
    }
  }

  function goToStep1() {
    setError(null)
    setOtpNotice(null)
    setOtpCode('')
    setOtpSentFor(null)
    pendingOtpSendRef.current = null
    verificationTokenRef.current = null
    lastAutoSubmittedCodeRef.current = null
    setStep(1)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    if (honeypot) {
      setSubmitted(true)
      return
    }

    // Step 1 asks for email only (smallest possible first commitment); name is step 2.
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!email.trim() || !emailRegex.test(email.trim())) {
      setError('Please enter a valid personal email address.')
      trackClientEvent('intake_validation_error', { field: 'email' })
      document.getElementById('sc-personal-email')?.focus()
      return
    }

    if (step === 1) {
      trackClientEvent('intake_step1_completed', { verdict, has_offer: offerNum > 0 })
      setStep(2)
      // Send the code now, in the background, so it is already in the inbox by the
      // code step. Nothing is written to the leads table here.
      if (otpSentFor !== email.trim().toLowerCase()) {
        pendingOtpSendRef.current = sendOtp({ silent: true })
      }
      setTimeout(() => {
        document.getElementById('sc-first-name')?.focus()
      }, 60)
      return
    }

    if (!name.trim()) {
      setError('Please enter your first name.')
      trackClientEvent('intake_validation_error', { field: 'firstName' })
      document.getElementById('sc-first-name')?.focus()
      return
    }

    if (!isPlausibleUkPostcode(postcode)) {
      // A restored or edited draft can reach step 3 without one, so return to step 2.
      setStep(2)
      setError('Please enter your full UK postcode, for example SW1A 1AA.')
      trackClientEvent('intake_validation_error', { field: 'postcode' })
      setTimeout(() => document.getElementById('sc-postcode')?.focus(), 60)
      return
    }

    const trimmedPhone = phone.trim()
    const cleanedPhone = trimmedPhone.replace(/[\s\-\(\)]/g, '')
    if (cleanedPhone.length > 0 && cleanedPhone.length < 7) {
      setError('Please enter a valid UK telephone number, or leave the phone field blank.')
      trackClientEvent('intake_validation_error', { field: 'phone' })
      document.getElementById('sc-phone')?.focus()
      return
    }

    if (!consent) {
      setError('Please tick the box so an available SRA-regulated solicitor can review your figures.')
      trackClientEvent('intake_validation_error', { field: 'consent' })
      document.getElementById('sc-consent')?.focus()
      return
    }

    if (step === 2) {
      // Details are complete. Email a code; nothing is written to the leads table yet.
      trackClientEvent('intake_step2_completed', { verdict, has_offer: offerNum > 0 })
      verificationTokenRef.current = null
      lastAutoSubmittedCodeRef.current = null
      setOtpCode('')
      setOtpNotice(null)
      // Only send if the background send after step 1 did not succeed. If it is still
      // in flight, wait for it: a second send would invalidate the first code.
      const earlySend = pendingOtpSendRef.current
      pendingOtpSendRef.current = null
      const earlySent = earlySend ? await earlySend : false
      const sent = earlySent || otpSentFor === email.trim().toLowerCase() || (await sendOtp())
      if (sent) {
        setStep(3)
        setTimeout(() => {
          document.getElementById('sc-otp-code')?.focus()
        }, 60)
      }
      return
    }

    // Step 3: verify the code (unless already verified on an earlier attempt), then write the lead.
    if (!verificationTokenRef.current) {
      const cleanedCode = otpCode.replace(/\s/g, '')
      if (!/^\d{6}$/.test(cleanedCode)) {
        setError('Please enter the 6-digit code from your email.')
        trackClientEvent('intake_validation_error', { field: 'otp_code' })
        document.getElementById('sc-otp-code')?.focus()
        return
      }

      setSubmitting(true)
      try {
        const verifyRes = await fetch('/api/otp/verify/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim().toLowerCase(), code: cleanedCode, form_type: 'employee' }),
        })
        const verifyData = await verifyRes.json().catch(() => ({}))
        if (!verifyRes.ok || !verifyData.success || typeof verifyData.verificationToken !== 'string') {
          setError(verifyData.message || verifyData.error || 'That code did not match. Please check it and try again.')
          trackClientEvent('intake_otp_failed', { verdict })
          document.getElementById('sc-otp-code')?.focus()
          setSubmitting(false)
          return
        }
        verificationTokenRef.current = verifyData.verificationToken
        trackClientEvent('intake_otp_verified', { verdict })
      } catch {
        setError('We could not check your code. Please check your connection and try again.')
        setSubmitting(false)
        return
      }
    }

    setSubmitting(true)

    try {
      const effectiveSourceUrl = (() => {
        if (saveParams && Object.keys(saveParams).length > 0) {
          const qs = new URLSearchParams()
          for (const [key, val] of Object.entries(saveParams)) {
            if (val !== undefined && val !== null && String(val) !== '') {
              qs.set(key, String(val))
            }
          }
          const query = qs.toString()
          if (query) return `/results/?${query}`
        }
        return sourceUrl
      })()

      const isCanarySubmission = Boolean(
        isCanary ||
          (typeof window !== 'undefined' &&
            (new URLSearchParams(window.location.search).get('canary') === '1' ||
              sessionStorage.getItem('sc_canary_mode') === '1'))
      )

      let firstLandingPath: string | null = null
      let firstGuidePath: string | null = null
      if (typeof window !== 'undefined') {
        try {
          firstLandingPath = sessionStorage.getItem('sc_first_landing_path')
          firstGuidePath = sessionStorage.getItem('sc_first_guide_path')
          if (!firstGuidePath && document.referrer) {
            const refUrl = new URL(document.referrer)
            if (refUrl.origin === window.location.origin && refUrl.pathname.startsWith('/guides/') && refUrl.pathname !== '/guides/') {
              firstGuidePath = refUrl.pathname.endsWith('/') ? refUrl.pathname : `${refUrl.pathname}/`
            }
          }
        } catch {
          // Non-fatal: sessionStorage or referrer unavailable
        }
      }

      const payload: Record<string, unknown> = {
        firstName: name.trim(),
        email: email.trim().toLowerCase(),
        phone: trimmedPhone,
        postcode: normalisePostcode(postcode.trim()),
        ...(postcodeLookup
          ? {
              postcode_region: postcodeLookup.region || postcodeLookup.country,
              postcode_lat: postcodeLookup.latitude,
              postcode_lng: postcodeLookup.longitude,
            }
          : {}),
        verdict,
        offerAmount: offerNum > 0 ? offerNum : null,
        salary: salaryNum > 0 ? salaryNum : null,
        monthsService: totalServiceMonths > 0 ? totalServiceMonths : null,
        disputeReason,
        hasDiscrimination: saveParams?.discrimination === 'yes',
        // The calculator answers, so a solicitor's figures match the ones shown here
        ...(saveParams ? { calcInputs: saveParams } : {}),
        consent: true,
        gdpr_consent: true,
        sourceUrl: effectiveSourceUrl,
        ...(firstLandingPath || firstGuidePath
          ? {
              benchmarkData: {
                ...(firstLandingPath ? { firstLandingPath } : {}),
                ...(firstGuidePath ? { firstGuidePath } : {}),
              },
            }
          : {}),
        ...(isCanarySubmission ? { isTest: true } : {}),
        verificationToken: verificationTokenRef.current,
      }

      if (trimmedPhone.length > 0 && contactTime) {
        payload.contactTime = contactTime
      }

      const res = await fetch('/api/lead/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const data = await res.json()

      if (res.status === 401 && data.code === 'OTP_REQUIRED') {
        // Token expired (15-minute TTL) or was rejected: ask for a fresh code.
        verificationTokenRef.current = null
        setOtpCode('')
        throw new Error('Your confirmation has expired. Please tap "Send a new code" and enter the new code.')
      }

      if (!res.ok) {
        throw new Error(data.error || 'Could not save your details. Please try again.')
      }

      const assignedTriageId = data.triageId || 'SC-TR-' + Math.floor(1000 + Math.random() * 9000)
      setTriageId(assignedTriageId)
      if (typeof data.leadId === 'string') setLeadId(data.leadId)
      setSubmitted(true)
      try { sessionStorage.removeItem('sc_intake_draft') } catch {}

      const contactMethod = trimmedPhone ? 'phone' : 'email_only'
      Ga4TelemetryClient.trackLeadCompleted(true, {
        event_category: 'employee_lead',
        audience_role: 'Employee Client',
        verdict,
        contact_method: contactMethod,
      })
      trackClientEvent('lead_submitted', {
        event_category: 'employee_lead',
        audience_role: 'Employee Client',
        verdict,
        contact_method: contactMethod,
      })

      if (hasAnalyticsConsent()) {
        const assignedVariant =
          (typeof window !== 'undefined' ? sessionStorage.getItem('sc_calc_assigned_variant') : null) || 'sequential'
        fetch('/api/telemetry/experiment-event/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            experiment_id: 'calc_ux_v2',
            variant: assignedVariant === 'thematic' ? 'thematic' : 'sequential',
            event_type: 'lead_submitted',
          }),
        }).catch(() => {})
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Something went wrong. Please check your details and try again.'
      setError(message)
    } finally {
      setSubmitting(false)
    }
  }

  // Attached calculation chip text (concise 1-line summary)
  const attachedSummaryParts: string[] = []
  if (offerNum > 0) {
    attachedSummaryParts.push(`£${Math.round(offerNum).toLocaleString('en-GB')} offer`)
    if (resultSummary && resultSummary.estimatedNet > 0) {
      attachedSummaryParts.push(`£${Math.round(resultSummary.estimatedNet).toLocaleString('en-GB')} est. net`)
    }
  } else if (resultSummary && resultSummary.minimum > 0) {
    attachedSummaryParts.push(`£${Math.round(resultSummary.minimum).toLocaleString('en-GB')} calculated minimum`)
  }
  if (disputeReasonLabel) {
    attachedSummaryParts.push(disputeReasonLabel)
  }

  if (submitted) {
    return (
      <div className={className}>
        <div
          id="solicitor-intake-card"
          className="bg-white border border-[#0B1F3A] rounded-xl overflow-hidden shadow-md text-[#0B1F3A] scroll-mt-[72px] lg:scroll-mt-[104px]"
        >
          <div className="h-1.5 bg-[#0B1F3A]" />
          <div className="p-5 sm:p-6">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-full bg-[#0B1F3A] text-white flex items-center justify-center shrink-0 mt-0.5">
                <svg className="w-5 h-5 text-[#D9603B]" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <div className="space-y-2 min-w-0">
                <div className="text-[12px] font-mono font-bold tracking-wider uppercase text-[#5B6577]">
                  Reference: {triageId || 'SC-TR-CONFIRMED'}
                </div>
                <h3 className="font-serif text-[23px] font-bold text-[#0B1F3A] m-0 leading-snug">
                  Request received, {name}.
                </h3>
                <p className="text-[15.5px] text-[#5B6577] leading-[1.6] m-0">
                  We will share a summary of your case with SRA-regulated firms to find one that can take it on. If a
                  firm accepts, it will contact you{' '}
                  {phone.trim() ? (
                    <>
                      on <strong className="text-[#0B1F3A]">{phone.trim()}</strong>
                      {contactTime ? (
                        <>
                          , aiming for your preferred <strong>{contactTime.toLowerCase()}</strong> window
                        </>
                      ) : null}
                    </>
                  ) : (
                    <>
                      at <strong className="text-[#0B1F3A]">{email}</strong>
                    </>
                  )}
                  . If you have a signing deadline, do not wait for us. Speak to a solicitor now.
                </p>
              </div>
            </div>

            <PostSubmitConflictCard
              leadId={leadId}
              email={email}
              source="inline_solicitor_intake_card"
            />

            <div className="mt-5 pt-4 border-t border-[#EFEAE0]">
              <h4 className="font-serif text-[17px] font-bold text-[#0B1F3A] m-0 mb-2.5">
                Helpful to have ready
              </h4>
              <ul className="m-0 pl-4 space-y-2 text-[14.5px] text-[#5B6577] leading-[1.6]">
                <li>Your employment contract (to verify notice period, bonus, and any non-compete or job restrictions).</li>
                <li>
                  {offerNum > 0
                    ? 'Your draft settlement agreement or written offer, including any signing date your employer has mentioned.'
                    : 'Any notes from discussions so far, so your solicitor can advise on next steps.'}
                </li>
                <li>Confirmation sent to <strong className="text-[#0B1F3A]">{email}</strong>. Your employer is never contacted.</li>
              </ul>
            </div>

            <div className="mt-4 pt-3.5 border-t border-[#EFEAE0] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[44px] inline-flex items-center text-[14px] font-semibold text-[#0B1F3A] underline underline-offset-2 hover:text-[#C24D29] bg-transparent border-0 p-0 cursor-pointer"
              >
                Print or save PDF copy
              </button>
              <span className="text-[14px] text-[#525D70]">No obligation</span>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className={className}>
      <div
        ref={cardRef}
        id="solicitor-intake-card"
        className="bg-white border border-[#E2DCCE] rounded-xl overflow-hidden shadow-md scroll-mt-[72px] lg:scroll-mt-[104px]"
      >
        <div className="h-1.5 bg-[#0B1F3A]" />

        <div className="p-4 sm:p-5">
          <h2 className="font-serif text-[20px] sm:text-[22px] font-bold text-[#0B1F3A] m-0 mb-1 leading-[1.22]">
            {framing.heading}
          </h2>

          <p className="text-[14px] text-[#525D70] leading-[1.45] m-0 mb-2.5">
            {framing.subtext}
          </p>

          {/* 2 Scannable Checkmark Bullets */}
          <ul className="m-0 mb-3 p-0 list-none space-y-1.5 text-[13.5px] text-[#0B1F3A] leading-[1.4]">
            <li className="flex items-start gap-2">
              <span className="text-[#C24D29] font-bold shrink-0" aria-hidden="true">✓</span>
              <span>{framing.benefit1}</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-[#C24D29] font-bold shrink-0" aria-hidden="true">✓</span>
              <span>100% private · Employers standardly contribute £350 to £500+ plus VAT upon completion</span>
            </li>
          </ul>

          {/* Compact 1-Line Attached Summary Strip */}
          {attachedSummaryParts.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 py-1.5 border-y border-[#EFEAE0] mb-3 text-[13px] text-[#0B1F3A] tabular-nums">
              <span className="font-bold text-coral-ink shrink-0">Attached:</span>
              <span className="font-semibold">{attachedSummaryParts.join(' · ')}</span>
            </div>
          )}

          <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-2.5">
            {/* Honeypot */}
            <input
              type="text"
              name="website_hp"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
              className="hidden"
              tabIndex={-1}
              autoComplete="off"
            />

            {step === 1 ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11.5px] font-semibold uppercase tracking-wider text-[#525D70]">
                  <span>Step 1 of 3 · Your personal email</span>
                  <span className="text-[#C24D29]">£0 to enquire</span>
                </div>

                <div>
                  <label htmlFor="sc-personal-email" className="block text-[13.5px] font-semibold text-[#0B1F3A] mb-1">
                    Personal email <span className="text-[#C24D29]">*</span>
                  </label>
                  <input
                    id="sc-personal-email"
                    type="email"
                    inputMode="email"
                    required
                    autoComplete="email"
                    enterKeyHint="next"
                    placeholder="e.g. sarah@gmail.com"
                    value={email}
                    onFocus={handleFormFocus}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#D8D2C6] text-base text-[#0B1F3A] placeholder-[#5E6A7D] focus:outline-none focus:ring-2 focus:ring-[#0B1F3A] focus:border-transparent transition bg-white"
                  />
                  <p className="m-0 mt-1 text-[12px] text-[#525D70] leading-[1.35]">
                    Use a personal email, not your work inbox. Your employer is never told.
                  </p>
                </div>

                {error && (
                  <div role="alert" className="p-3 bg-[#FBF0EE] border border-[#D9A99E] rounded-xl text-[14px] font-medium text-[#A8341F]">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full min-h-[48px] py-3 px-5 rounded-xl text-white font-bold text-[16px] flex items-center justify-center gap-2 transition-[background-color,transform] duration-[150ms] ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] cursor-pointer border-0 bg-[#C24D29] hover:bg-[#A83E1E] shadow-[0_4px_16px_rgba(194,77,41,0.28)]"
                >
                  <span>Check solicitor availability →</span>
                </button>
              </>
            ) : step === 2 ? (
              <>
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E2DCCE] text-[13px] text-[#0B1F3A]">
                  <span className="truncate">
                    <strong className="text-[#C24D29]">Step 2 of 3:</strong> {email.trim()}
                  </span>
                  <button
                    type="button"
                    onClick={goToStep1}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-end text-[13px] font-semibold text-[#0B1F3A] underline underline-offset-2 bg-transparent border-0 px-1 cursor-pointer shrink-0"
                  >
                    Edit
                  </button>
                </div>

                <div>
                  <label htmlFor="sc-first-name" className="block text-[13.5px] font-semibold text-[#0B1F3A] mb-1">
                    First name <span className="text-[#C24D29]">*</span>
                  </label>
                  <input
                    id="sc-first-name"
                    type="text"
                    required
                    autoComplete="given-name"
                    enterKeyHint="next"
                    placeholder="e.g. Sarah"
                    value={name}
                    onFocus={handleFormFocus}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#D8D2C6] text-base text-[#0B1F3A] placeholder-[#5E6A7D] focus:outline-none focus:ring-2 focus:ring-[#0B1F3A] focus:border-transparent transition bg-white"
                  />
                </div>

                <div>
                  <label htmlFor="sc-postcode" className="block text-[13.5px] font-semibold text-[#0B1F3A] mb-1">
                    Home postcode <span className="text-[#C24D29]">*</span>
                  </label>
                  <PostcodeInput
                    id="sc-postcode"
                    variant="boxed"
                    value={postcode}
                    onChange={setPostcode}
                    onValidated={setPostcodeLookup}
                    onFallbackValid={() => setPostcodeLookup(null)}
                  />
                  <p className="m-0 text-[12px] text-[#525D70] leading-[1.35]">
                    Used to find a solicitor who covers your area.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="sc-phone"
                    className="flex items-baseline justify-between gap-2 text-[14px] font-semibold text-[#0B1F3A] mb-1"
                  >
                    <span>Prefer a quick callback?</span>
                    <span className="text-[13px] text-[#525D70] font-normal">Optional · leave blank for email</span>
                  </label>
                  <input
                    id="sc-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    enterKeyHint="done"
                    placeholder="e.g. 07700 900123"
                    value={phone}
                    onFocus={handleFormFocus}
                    onChange={(e) => handlePhoneChange(e.target.value)}
                    className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-[#D8D2C6] text-base text-[#0B1F3A] placeholder-[#5E6A7D] focus:outline-none focus:ring-2 focus:ring-[#0B1F3A] focus:border-transparent transition bg-white"
                  />
                  <p className="m-0 mt-1 text-[13px] text-[#525D70] leading-[1.45]">
                    One solicitor only, never a call centre, and never shared with your employer.
                  </p>
                </div>

                {hasPhoneInput && (
                  <div className="pt-0.5">
                    <span className="block text-[14px] font-semibold text-[#0B1F3A] mb-1.5">
                      Best time to call <span className="text-[#525D70] font-normal">(optional)</span>
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {(['Morning', 'Afternoon', 'Evening'] as const).map((slot) => (
                        <button
                          key={slot}
                          type="button"
                          aria-pressed={contactTime === slot}
                          onClick={() => setContactTime(contactTime === slot ? null : slot)}
                          className={`min-h-[44px] py-2.5 px-2 text-center text-[14px] font-semibold rounded-xl border transition cursor-pointer ${
                            contactTime === slot
                              ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                              : 'bg-white text-[#0B1F3A] border-[#D8D2C6] hover:bg-[#F7F4EE]'
                          }`}
                        >
                          {slot}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="p-3 rounded-xl bg-[#FAF8F5] border border-[#E2DCCE] text-[12px] text-[#525D70] leading-[1.5]">
                  <strong className="text-[#0B1F3A]">No fee to enquire.</strong> SettlementCheck is an independent introducer (not a law firm) paid by panel firms. Employers standardly contribute £350 to £500+ plus VAT on completion; extra or abortive work depends on your solicitor&apos;s terms.
                </div>

                <div className="pt-0.5 space-y-2">
                  <label
                    htmlFor="sc-consent"
                    className="flex items-start gap-2.5 cursor-pointer select-none py-1"
                  >
                    <input
                      id="sc-consent"
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                      className="mt-0.5 h-5 w-5 rounded border-[#D8D2C6] accent-[#C24D29] text-[#C24D29] focus:ring-[#C24D29] cursor-pointer shrink-0"
                    />
                    <span className="text-[14px] text-[#243247] leading-[1.5]">
                      Share a summary of my case with SRA-regulated firms (on SettlementCheck&apos;s panel, or contacted by SettlementCheck directly) so one can take it on. It includes my figures, age, postcode area, type of issue (which may reveal health, pregnancy, disability or discrimination) and my employer&apos;s name if I give it. <strong>Only the firm that accepts gets my name and contact details.</strong> Never shared with my employer. I can withdraw consent at any time.{' '}
                      <a href="/privacy/" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 text-[#0B1F3A] hover:text-[#C24D29]">
                        Privacy policy
                      </a>
                    </span>
                  </label>
                </div>

                {error && (
                  <div role="alert" className="p-3 bg-[#FBF0EE] border border-[#D9A99E] rounded-xl text-[14px] font-medium text-[#A8341F]">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={otpSending}
                  className={`w-full min-h-[50px] py-3.5 px-5 rounded-xl text-white font-bold text-[16px] flex items-center justify-center gap-2 transition-[background-color,transform] duration-[150ms] ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] cursor-pointer border-0 ${
                    otpSending
                      ? 'bg-[#E2DCCE] text-[#525D70] cursor-not-allowed'
                      : 'bg-[#C24D29] hover:bg-[#A83E1E] shadow-[0_4px_16px_rgba(194,77,41,0.28)]'
                  }`}
                >
                  <span>{otpSending ? 'Sending your code' : framing.ctaLabel}</span>
                </button>
                <p className="m-0 text-center text-[12px] text-[#525D70]">
                  {otpSentFor === email.trim().toLowerCase()
                    ? 'We have emailed you a 6-digit code. You will enter it next.'
                    : 'Next: confirm your email with a 6-digit code'}{' '}· £0 to enquire
                </p>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E2DCCE] text-[13px] text-[#0B1F3A]">
                  <span className="truncate">
                    <strong className="text-[#C24D29]">Step 3 of 3:</strong> Confirm your email
                  </span>
                  <button
                    type="button"
                    onClick={goToStep1}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-end text-[13px] font-semibold text-[#0B1F3A] underline underline-offset-2 bg-transparent border-0 px-1 cursor-pointer shrink-0"
                  >
                    Change email
                  </button>
                </div>

                <p className="m-0 text-[14px] text-[#243247] leading-[1.5]">
                  We have sent a 6-digit code to <strong className="text-[#0B1F3A]">{email.trim()}</strong>. Enter it below and we will pass your figures to the solicitor. If it has not arrived, check your spam folder.
                </p>

                <div>
                  <label htmlFor="sc-otp-code" className="block text-[13.5px] font-semibold text-[#0B1F3A] mb-1">
                    6-digit code <span className="text-[#C24D29]">*</span>
                  </label>
                  <input
                    id="sc-otp-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    enterKeyHint="done"
                    maxLength={6}
                    pattern="[0-9]*"
                    placeholder="123456"
                    value={otpCode}
                    onChange={(e) => handleOtpChange(e.target.value)}
                    className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-[#D8D2C6] text-base tracking-[0.3em] tabular-nums text-[#0B1F3A] placeholder-[#5E6A7D] focus:outline-none focus:ring-2 focus:ring-[#0B1F3A] focus:border-transparent transition bg-white"
                  />
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="text-[13px] text-[#525D70]">The code expires in 10 minutes.</span>
                    <button
                      type="button"
                      onClick={handleResendOtp}
                      disabled={otpSending || submitting}
                      className="min-h-[44px] inline-flex items-center text-[13px] font-semibold text-[#0B1F3A] underline underline-offset-2 bg-transparent border-0 px-1 cursor-pointer disabled:cursor-not-allowed disabled:text-[#525D70]"
                    >
                      {otpSending ? 'Sending' : 'Send a new code'}
                    </button>
                  </div>
                </div>

                {otpNotice && !error && (
                  <div role="status" className="p-3 bg-[#FAF8F5] border border-[#E2DCCE] rounded-xl text-[14px] font-medium text-[#0B1F3A]">
                    {otpNotice}
                  </div>
                )}

                {error && (
                  <div role="alert" className="p-3 bg-[#FBF0EE] border border-[#D9A99E] rounded-xl text-[14px] font-medium text-[#A8341F]">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className={`w-full min-h-[50px] py-3.5 px-5 rounded-xl text-white font-bold text-[16px] flex items-center justify-center gap-2 transition-[background-color,transform] duration-[150ms] ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] cursor-pointer border-0 ${
                    submitting
                      ? 'bg-[#E2DCCE] text-[#525D70] cursor-not-allowed'
                      : 'bg-[#C24D29] hover:bg-[#A83E1E] shadow-[0_4px_16px_rgba(194,77,41,0.28)]'
                  }`}
                >
                  <span>{submitting ? 'Sending your figures' : 'Confirm and send my figures →'}</span>
                </button>
                <p className="m-0 text-center text-[12px] text-[#525D70]">
                  £0 to enquire · Employer fee contribution standard upon completion
                </p>
              </>
            )}
          </form>
        </div>
      </div>
    </div>
  )
}
