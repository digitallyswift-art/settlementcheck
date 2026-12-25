import { NextRequest, NextResponse } from 'next/server'
import { resend } from '@/lib/resend'
import { getRateLimitHeaders, rateLimitRequest } from '@/lib/security/rate-limiter'
import { buildWidgetEnquiryEmail, parseWidgetEnquiry } from '@/lib/widget/enquiry'
import { getWidgetFirm, WIDGET_CORS_HEADERS } from '@/lib/widget/firm'

export const dynamic = 'force-dynamic'

const HOURLY_LIMIT = 10

function reply(body: object, status = 200, extra: Record<string, string> = {}) {
  return NextResponse.json(body, { status, headers: { ...WIDGET_CORS_HEADERS, ...extra } })
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: WIDGET_CORS_HEADERS })
}

/**
 * Sends an enquiry from a firm's own website straight to that firm.
 * Nothing is written to the leads table: this is the firm's enquiry, not a SettlementCheck lead,
 * so it is never matched, offered to another firm or counted. Success means the email was accepted
 * for sending. Any failure is reported, so the visitor knows to contact the firm another way.
 */
export async function POST(req: NextRequest) {
  const rate = rateLimitRequest(req, { endpoint: 'widget-enquiry', limit: HOURLY_LIMIT })
  if (!rate.allowed) {
    return reply({ error: 'Too many attempts' }, 429, getRateLimitHeaders(HOURLY_LIMIT, rate.remaining, rate.resetMs))
  }

  try {
    const body = await req.json().catch(() => null)
    if (body?.website_hp) return reply({ success: true })

    const parsed = parseWidgetEnquiry(body)
    if ('error' in parsed) return reply({ error: parsed.error }, 400)

    const firm = await getWidgetFirm(body.partner_id)
    if (!firm) return reply({ error: 'This form is not available' }, 404)
    if (firm.demo || !firm.email) return reply({ success: true, demo: true })

    const { error } = await resend.emails.send({
      from: 'SettlementCheck <team@settlementcheck.co.uk>',
      to: [firm.email],
      replyTo: parsed.enquiry.email,
      ...buildWidgetEnquiryEmail(firm.firmName, parsed.enquiry),
    })
    if (error) throw new Error(`Resend rejected the enquiry: ${error.message}`)

    return reply({ success: true })
  } catch (err) {
    // Never log the request body: it holds the visitor's contact details.
    console.error('Widget enquiry error:', err)
    return reply({ error: 'We could not send that' }, 502)
  }
}
