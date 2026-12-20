import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/security/admin-auth';
import { supabase } from '@/lib/supabase';
import { CRM_LIST_PAGE_SIZE, type ApiResponse, type LeadListResponseData } from '@/lib/leads/crm-types';
import { parseListQuery } from '@/lib/leads/crm-list-query';
import { resolveReceivedRange } from '@/lib/leads/london-time';
import { loadCrmLeads } from '@/lib/leads/crm-loader';
import { evaluateLead, filterSortPage, toLeadListItem } from '@/lib/leads/lead-evaluation';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
};

function fail(error: string, status: number) {
  const body: ApiResponse<LeadListResponseData> = { success: false, error };
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

async function buildList(input: Record<string, unknown>) {
  const parsed = parseListQuery(input);
  if (!parsed.ok) return fail(parsed.message, 400);
  const { query } = parsed;

  const now = new Date();
  const range = resolveReceivedRange({ range: query.range, from: query.from, to: query.to }, now);
  if (!range.ok) return fail(range.message, 400);

  try {
    const loaded = await loadCrmLeads(supabase, { fromIso: range.fromIso, toIsoExclusive: range.toIsoExclusive });
    const evaluated = loaded.map((l) => evaluateLead(l, now, { includeTest: query.test }));
    const result = filterSortPage(evaluated, {
      tab: query.tab,
      search: query.q,
      page: query.page,
      pageSize: CRM_LIST_PAGE_SIZE,
    });
    const data: LeadListResponseData = {
      items: result.pageItems.map((e) => toLeadListItem(e, now)),
      counts: result.counts,
      tab: query.tab,
      page: result.page,
      pageSize: CRM_LIST_PAGE_SIZE,
      total: result.total,
      totalPages: result.totalPages,
      range: range.view,
      includeTest: query.test,
      generatedAt: now.toISOString(),
    };
    const body: ApiResponse<LeadListResponseData> = { success: true, data };
    return NextResponse.json(body, { headers: NO_STORE_HEADERS });
  } catch (err) {
    // Message only: never log rows or the search term.
    console.error('[Cockpit Leads API] List failed:', err instanceof Error ? err.message : 'unknown error');
    return fail(
      err instanceof Error && err.message ? err.message : 'Could not load leads. Try again in a moment.',
      500
    );
  }
}

export async function GET(req: NextRequest) {
  const authError = await verifyAdminRequest(req);
  if (authError) return authError;

  const { searchParams } = new URL(req.url);
  if (searchParams.has('q')) {
    return fail('Send search terms in the request body, not the web address.', 400);
  }
  return buildList({
    tab: searchParams.get('tab') ?? undefined,
    range: searchParams.get('range') ?? undefined,
    from: searchParams.get('from') ?? undefined,
    to: searchParams.get('to') ?? undefined,
    test: searchParams.get('test') ?? undefined,
    page: searchParams.get('page') ?? undefined,
  });
}

export async function POST(req: NextRequest) {
  const authError = await verifyAdminRequest(req);
  if (authError) return authError;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail('The request could not be read. Reload the page and try again.', 400);
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return fail('The request could not be read. Reload the page and try again.', 400);
  }
  return buildList(body as Record<string, unknown>);
}
