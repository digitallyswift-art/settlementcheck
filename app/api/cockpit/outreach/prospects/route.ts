import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { data, error } = await supabase
    .from('outreach_prospects')
    .select(
      'id, firm_name, sra_number, stage, postcode_areas, fit_score, contact_email, updated_at'
    )
    .order('fit_score', { ascending: false, nullsFirst: false })
    .order('updated_at', { ascending: false })
    .limit(200);

  if (error) {
    console.error('[cockpit/outreach/prospects] query error', error);
    return NextResponse.json(
      { error: 'outreach_prospects query failed' },
      { status: 500 }
    );
  }

  return NextResponse.json({
    prospects: data ?? [],
    sendEnabled: process.env.OUTREACH_SEND_ENABLED ?? 'false',
  });
}
