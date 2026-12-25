import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { rateLimitRequest, getRateLimitHeaders } from '@/lib/security/rate-limiter'

export const dynamic = 'force-dynamic'

const VALID_CATEGORIES = ['redundancy', 'pip', 'discrimination', 'whistleblowing', 'constructive_dismissal', 'other'] as const

// No benchmarks are published. POST below accepts unauthenticated submissions, so stored outcomes are
// unverified and must not be presented as recorded settlements. Before returning real figures, add a
// verification step for submissions and a minimum sample size. Never return placeholder figures or
// sample sizes (AGENTS.md, Zero-Fabrication).
export async function GET() {
  return NextResponse.json({ success: true, source: 'insufficient_data', benchmarks: [] })
}

export async function POST(req: NextRequest) {
  try {
    // ── 1. Sliding-window IP Rate Limiter (10 outcomes / hr / IP) ───────────
    const rateCheck = rateLimitRequest(req, {
      endpoint: 'settlement-outcome',
      limit: 10,
      windowMs: 60 * 60 * 1000,
    })

    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: 'Rate limit exceeded for telemetry submissions' },
        {
          status: 429,
          headers: getRateLimitHeaders(10, rateCheck.remaining, rateCheck.resetMs),
        }
      )
    }

    const body = await req.json()
    const {
      dispute_category,
      industry_sector,
      employer_size_bracket,
      tenure_months,
      gross_annual_salary,
      jurisdiction = 'GB',
      initial_employer_offer,
      final_settled_amount,
      legal_fees_paid_by_employer,
      duration_weeks,
      represented_by_sra_firm = true,
      source = 'solicitor_outcome_report',
    } = body

    if (!dispute_category || !gross_annual_salary || !final_settled_amount || tenure_months === undefined) {
      return NextResponse.json(
        { error: 'Missing required telemetry fields (dispute_category, gross_annual_salary, final_settled_amount, tenure_months).' },
        { status: 400 },
      )
    }

    if (!VALID_CATEGORIES.includes(dispute_category)) {
      return NextResponse.json(
        { error: `Invalid dispute_category. Must be one of: ${VALID_CATEGORIES.join(', ')}` },
        { status: 400 },
      )
    }

    const salary = Number(gross_annual_salary)
    const settledAmount = Number(final_settled_amount)
    const multiplier = salary > 0 ? parseFloat((settledAmount / salary).toFixed(2)) : 0

    const payload = {
      dispute_category,
      industry_sector: industry_sector ? String(industry_sector).trim() : null,
      employer_size_bracket: ['micro', 'sme', 'enterprise'].includes(employer_size_bracket) ? employer_size_bracket : null,
      tenure_months: Math.max(0, Math.floor(Number(tenure_months))),
      gross_annual_salary: salary,
      jurisdiction: jurisdiction === 'NI' ? 'NI' : 'GB',
      initial_employer_offer: initial_employer_offer !== undefined ? Number(initial_employer_offer) : null,
      final_settled_amount: settledAmount,
      legal_fees_paid_by_employer: legal_fees_paid_by_employer !== undefined ? Number(legal_fees_paid_by_employer) : null,
      settlement_multiplier: multiplier,
      duration_weeks: duration_weeks !== undefined ? Math.max(1, Math.floor(Number(duration_weeks))) : null,
      represented_by_sra_firm: Boolean(represented_by_sra_firm),
      source,
    }

    const { error: insertError } = await supabase
      .from('settlement_outcomes')
      .insert(payload)

    if (insertError) {
      console.error('Supabase telemetry insert failed:', insertError)
      return NextResponse.json({ error: 'Failed to record outcome telemetry' }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      message: 'Settlement outcome recorded successfully (zero PII stored).',
      multiplierCalculated: multiplier,
    })
  } catch (err: any) {
    console.error('Telemetry route error:', err)
    return NextResponse.json({ error: 'Server error processing telemetry' }, { status: 500 })
  }
}
