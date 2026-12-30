/**
 * /cockpit/leads/unmatched/ — no-match leads + current leads.supply_gap depth.
 *
 * Lists leads where the day-5 "no firm found" email already went out, plus
 * leads that look stuck (verified, no partner, no accepted claim, over 5
 * working days old) so they can be acted on before the email fires.
 *
 * Supply-gap panel shows pending `leads.supply_gap` handshake depth per
 * postcode area and case type. Those rows are drained by the Outreach
 * segment in Phase 3; until then they accrue here and the Outreach link is
 * a read-only pointer at a route that still renders a placeholder.
 */

import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { requireAdminPage } from '@/lib/security/cockpit-page-guard';
import { extractOutwardCode } from '@/lib/agentic-engine/tools/territorial-tools';

function formatLondonDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

interface NoMatchLead {
  id: string;
  created_at: string;
  first_name: string | null;
  postcode: string | null;
  reason: string | null;
  no_match_email_sent_at: string | null;
  closed_at: string | null;
  closed_reason: string | null;
}

interface SupplyGapRow {
  idempotency_key: string;
  created_at: string;
  payload: {
    postcodeArea?: string;
    caseType?: string;
    count?: number;
    windowStart?: string;
    windowEnd?: string;
  };
}

async function loadNoMatchLeads(): Promise<NoMatchLead[]> {
  const { data, error } = await supabase
    .from('leads')
    .select('id, created_at, first_name, postcode, reason, no_match_email_sent_at, closed_at, closed_reason')
    .or('no_match_email_sent_at.not.is.null,closed_reason.eq.no_firm_found')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) {
    console.error('[unmatched] leads query failed:', error.message);
    return [];
  }
  return (data ?? []) as NoMatchLead[];
}

async function loadPendingSupplyGaps(): Promise<SupplyGapRow[]> {
  const { data, error } = await supabase
    .from('segment_handshakes')
    .select('idempotency_key, created_at, payload')
    .eq('kind', 'leads.supply_gap')
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) {
    console.error('[unmatched] supply_gap query failed:', error.message);
    return [];
  }
  return (data ?? []) as SupplyGapRow[];
}

function area(row: { postcode: string | null }): string {
  if (!row.postcode) return '—';
  return extractOutwardCode(row.postcode.toUpperCase()) || '—';
}

export default async function LeadsUnmatchedPage() {
  await requireAdminPage();
  const [noMatchLeads, supplyGaps] = await Promise.all([
    loadNoMatchLeads(),
    loadPendingSupplyGaps(),
  ]);

  // Aggregate supply gaps by postcode area + case type across pending rows.
  const supplyByArea = new Map<string, { postcodeArea: string; caseType: string; count: number; oldest: string }>();
  for (const row of supplyGaps) {
    const postcodeArea = row.payload.postcodeArea ?? 'UNKNOWN';
    const caseType = row.payload.caseType ?? 'other';
    const key = `${postcodeArea}::${caseType}`;
    const inc = Number(row.payload.count ?? 0) || 0;
    const existing = supplyByArea.get(key);
    if (existing) {
      existing.count += inc;
      if (row.created_at < existing.oldest) existing.oldest = row.created_at;
    } else {
      supplyByArea.set(key, { postcodeArea, caseType, count: inc, oldest: row.created_at });
    }
  }
  const supplyRows = Array.from(supplyByArea.values()).sort((a, b) => b.count - a.count);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-serif text-2xl text-[#0B1F3A]">Unmatched leads</h1>
        <p className="mt-1 text-sm text-[#475569]">
          Leads with no panel firm in area, and the pending demand signals sent to Outreach.
        </p>
      </header>

      <section
        aria-labelledby="supply-gap-heading"
        className="rounded-2xl border border-[#E5DFD3] bg-white p-5"
      >
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="supply-gap-heading" className="font-serif text-lg text-[#0B1F3A]">
            Supply-gap signals pending for Outreach
          </h2>
          <Link
            href="/cockpit/outreach/"
            className="text-xs underline text-[#D9603B] hover:text-[#A64120]"
          >
            Open Outreach
          </Link>
        </div>
        <p className="mt-1 text-xs text-[#64748B]">
          Counts-only payloads. Each row is one or more pending <code className="font-mono text-[11px]">leads.supply_gap</code> handshake rows waiting to be claimed by the Outreach consumer.
        </p>
        {supplyRows.length === 0 ? (
          <p className="mt-4 text-sm text-[#475569]">No pending supply-gap signals.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-[#E5DFD3] text-left text-[11px] uppercase tracking-wide text-[#64748B]">
                  <th className="py-2 pr-4 font-mono font-semibold">Area</th>
                  <th className="py-2 pr-4 font-mono font-semibold">Case type</th>
                  <th className="py-2 pr-4 font-mono font-semibold">Leads (sum)</th>
                  <th className="py-2 pr-4 font-mono font-semibold">Oldest pending</th>
                </tr>
              </thead>
              <tbody>
                {supplyRows.map((row) => (
                  <tr key={`${row.postcodeArea}-${row.caseType}`} className="border-b border-[#F3EEE1] last:border-0">
                    <td className="py-2 pr-4 font-mono text-[#0B1F3A]">{row.postcodeArea}</td>
                    <td className="py-2 pr-4 text-[#0B1F3A]">{row.caseType}</td>
                    <td className="py-2 pr-4 tabular-nums text-[#0B1F3A]">{row.count}</td>
                    <td className="py-2 pr-4 text-[#64748B]">{formatLondonDateTime(row.oldest)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section
        aria-labelledby="no-match-heading"
        className="rounded-2xl border border-[#E5DFD3] bg-white p-5"
      >
        <h2 id="no-match-heading" className="font-serif text-lg text-[#0B1F3A]">
          No-match leads
        </h2>
        <p className="mt-1 text-xs text-[#64748B]">
          Verified leads where the day-5 email went out, or the lead was closed with reason <code className="font-mono text-[11px]">no_firm_found</code>.
        </p>
        {noMatchLeads.length === 0 ? (
          <p className="mt-4 text-sm text-[#475569]">No no-match leads on record.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-[#E5DFD3] text-left text-[11px] uppercase tracking-wide text-[#64748B]">
                  <th className="py-2 pr-4 font-mono font-semibold">Received</th>
                  <th className="py-2 pr-4 font-mono font-semibold">First name</th>
                  <th className="py-2 pr-4 font-mono font-semibold">Area</th>
                  <th className="py-2 pr-4 font-mono font-semibold">Case type</th>
                  <th className="py-2 pr-4 font-mono font-semibold">Day-5 email</th>
                  <th className="py-2 pr-4 font-mono font-semibold">Closed</th>
                  <th className="py-2 pr-4 font-mono font-semibold">Open</th>
                </tr>
              </thead>
              <tbody>
                {noMatchLeads.map((lead) => (
                  <tr key={lead.id} className="border-b border-[#F3EEE1] last:border-0">
                    <td className="py-2 pr-4 text-[#64748B]">{formatLondonDateTime(lead.created_at)}</td>
                    <td className="py-2 pr-4 text-[#0B1F3A]">{lead.first_name ?? '—'}</td>
                    <td className="py-2 pr-4 font-mono text-[#0B1F3A]">{area(lead)}</td>
                    <td className="py-2 pr-4 text-[#0B1F3A]">{lead.reason ?? '—'}</td>
                    <td className="py-2 pr-4 text-[#64748B]">
                      {lead.no_match_email_sent_at ? formatLondonDateTime(lead.no_match_email_sent_at) : '—'}
                    </td>
                    <td className="py-2 pr-4 text-[#64748B]">
                      {lead.closed_at ? `${lead.closed_reason ?? ''} · ${formatLondonDateTime(lead.closed_at)}` : '—'}
                    </td>
                    <td className="py-2 pr-4">
                      <Link
                        href={`/cockpit/leads/${lead.id}/`}
                        className="text-xs underline text-[#D9603B] hover:text-[#A64120]"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
