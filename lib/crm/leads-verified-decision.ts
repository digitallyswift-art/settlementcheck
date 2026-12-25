/**
 * What to do with one leads.verified handshake.
 *
 * Matching already ran when the enquiry arrived (case dossier graph), so this only
 * reads the outcome. It never creates a hold or an offer.
 */

export interface VerifiedLeadState {
  postcode: string | null;
  closed_at: string | null;
  benchmark_data: { is_test?: boolean } | null;
}

export type LeadsVerifiedDecision =
  | { action: 'done' }
  | { action: 'needs_person'; reason: string };

export function decideLeadsVerified(
  lead: VerifiedLeadState | null,
  claimCount: number,
): LeadsVerifiedDecision {
  if (!lead) {
    return { action: 'needs_person', reason: 'Enquiry record not found' };
  }
  // Nothing left to do: test traffic, closed, or already held or offered to a firm.
  if (lead.benchmark_data?.is_test === true || lead.closed_at || claimCount > 0) {
    return { action: 'done' };
  }
  if (!lead.postcode?.trim()) {
    return { action: 'needs_person', reason: 'Postcode missing: introduce this enquiry by hand' };
  }
  return { action: 'needs_person', reason: 'No firm holds or has been offered this enquiry: introduce it by hand' };
}

export interface FlaggedEnquiry {
  leadId: string;
  postcodeArea: string;
  reason: string;
}

/** Alert email. Reference, postcode area and reason only: never a name or contact detail. */
export function buildFlaggedEnquiryAlert(items: FlaggedEnquiry[]): { subject: string; text: string } {
  const count = `${items.length} ${items.length === 1 ? 'enquiry needs' : 'enquiries need'}`;
  return {
    subject: `[Action needed] ${count} introducing by hand`,
    text: [
      `${count} introducing by hand.`,
      '',
      ...items.flatMap((item) => [
        `Reference: ${item.leadId}`,
        `Postcode area: ${item.postcodeArea}`,
        `Reason: ${item.reason}`,
        `Open: https://settlementcheck.co.uk/cockpit/leads/${encodeURIComponent(item.leadId)}/`,
        '',
      ]),
    ].join('\n'),
  };
}
