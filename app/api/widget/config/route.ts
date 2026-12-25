import { NextRequest, NextResponse } from 'next/server'
import { getWidgetFirm, WIDGET_CORS_HEADERS } from '@/lib/widget/firm'

export const dynamic = 'force-dynamic'

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: WIDGET_CORS_HEADERS })
}

/** Tells the widget which firm it belongs to. The firm's email address is never returned. */
export async function GET(req: NextRequest) {
  try {
    const firm = await getWidgetFirm(req.nextUrl.searchParams.get('partner'))
    return NextResponse.json(
      firm ? { found: true, firm_name: firm.firmName, demo: firm.demo } : { found: false },
      { headers: WIDGET_CORS_HEADERS }
    )
  } catch (err) {
    console.error('Widget config error:', err)
    return NextResponse.json({ error: 'Unavailable' }, { status: 503, headers: WIDGET_CORS_HEADERS })
  }
}
