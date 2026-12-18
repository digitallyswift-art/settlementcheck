/**
 * SettlementCheck Client Telemetry Helper
 * Privacy-first: strictly zero PII collected.
 */

export interface SettlementBenchmark {
  dispute_category: string;
  sample_size: number;
  avg_settlement_multiplier: number;
  avg_legal_fee_contribution: number;
  avg_duration_weeks: number;
}

export async function fetchSettlementBenchmarks(): Promise<SettlementBenchmark[]> {
  try {
    const res = await fetch('/api/telemetry/settlement-outcome/', {
      method: 'GET',
      next: { revalidate: 3600 }, // cached for 1 hour
    });
    if (!res.ok) return [];
    const data = await res.json();
    return data.benchmarks || [];
  } catch {
    return [];
  }
}

/**
 * True when this tab is a synthetic canary run (lib/agentic-engine/workers/synthetic-canary-worker.ts).
 * The canary opens /calculator/?canary=1, and CalculatorClient stores `sc_canary_mode` for the
 * rest of the tab session. Canary runs must not reach GA4: they inflate calc_completed,
 * results_viewed and lead conversions (generate_lead / qualify_lead) with synthetic traffic.
 */
export function isSyntheticCanarySession(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (new URLSearchParams(window.location.search).get('canary') === '1') return true;
    return sessionStorage.getItem('sc_canary_mode') === '1';
  } catch {
    return false;
  }
}

/**
 * Client-Side Telemetry & Event Tracking
 * Integrates seamlessly with GA4 (gtag) and Google Tag Manager (dataLayer).
 */
export function trackClientEvent(name: string, params?: Record<string, unknown>): void {
  if (typeof window === 'undefined') return;
  if (isSyntheticCanarySession()) return;
  const w = window as any;
  // app/layout.tsx's gtag shim pushes both the gtag command and a GTM Custom Event
  // object onto window.dataLayer; only push directly if gtag is unavailable.
  if (typeof w.gtag === 'function') {
    w.gtag('event', name, params);
  } else if (Array.isArray(w.dataLayer)) {
    w.dataLayer.push({ event: name, ...params });
  }
}

/**
 * Tracks when a user clicks an outbound trust citation (e.g. gov.uk, legislation.gov.uk, judiciary.uk).
 * Used to measure whether official badges and statutory citations increase user engagement.
 */
export function trackOutboundCitation(
  destinationUrl: string,
  citationLabel: string,
  context?: Record<string, unknown>,
): void {
  trackClientEvent('outbound_citation_click', {
    destination_url: destinationUrl,
    citation_label: citationLabel,
    event_category: 'trust_citation',
    timestamp: new Date().toISOString(),
    ...context,
  });
}

/**
 * Tracks when a user clicks the primary CTA to enter the solicitor matching funnel (/get-matched/).
 */
export function trackSolicitorMatchClick(
  source: string,
  context?: Record<string, unknown>,
): void {
  trackClientEvent('primary_match_cta_click', {
    cta_target: '/get-matched/',
    source_component: source,
    event_category: 'conversion_funnel',
    timestamp: new Date().toISOString(),
    ...context,
  });
}

