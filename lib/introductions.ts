import { NextResponse } from 'next/server'

/**
 * Solicitor introductions are switched off.
 *
 * Referring people with employment claims to solicitors can need FCA authorisation (RAO 2001
 * arts. 89G and 64). Until that is settled the site offers no introduction, takes no enquiry for
 * one, signs up no firms and passes no enquiry on. Do not turn this on without written advice.
 */
export const INTRODUCTIONS_OPEN: boolean = false

export function introductionsClosedResponse() {
  return NextResponse.json(
    {
      success: false,
      code: 'INTRODUCTIONS_CLOSED',
      error: 'SettlementCheck does not introduce people to solicitors.',
    },
    { status: 410 }
  )
}
