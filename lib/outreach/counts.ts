/**
 * Outreach segment count helper.
 *
 * Queries `outreach_prospects` using the same `stage` contract as
 * /api/cockpit/outreach/prospects/ (migration 20261223_outreach_phase3.sql).
 */
import { supabase } from '@/lib/supabase';

export async function countOutreachAwaitingApproval(): Promise<number> {
  const { count, error } = await supabase
    .from('outreach_prospects')
    .select('*', { count: 'exact', head: true })
    .eq('stage', 'awaiting_approval');

  if (error) {
    throw new Error(`Could not count outreach prospects awaiting approval: ${error.message}`);
  }
  return count ?? 0;
}
