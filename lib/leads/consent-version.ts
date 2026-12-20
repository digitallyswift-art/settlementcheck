/**
 * Which consent wording a lead agreed to. Stored on every lead in benchmark_data.consent_version,
 * with the time in benchmark_data.consent_recorded_at, so you can always show what someone was told
 * (UK GDPR Art 7(1)).
 *
 * Each route that saves leads passes the version for ITS OWN form. Never stamp a version on a lead
 * whose form showed different wording.
 *
 * CHANGE the matching value whenever that form's consent text changes, and add the old value to the
 * history below.
 *
 * History:
 * - (no value): leads before 20 Dec 2026. Website wording "Share my details privately with
 *   1 SRA-regulated solicitor". Covers ONE firm only: never send these leads' summaries to several firms.
 * - WEBSITE '2026-12-20-panel-or-direct' (components/InlineSolicitorIntakeCard.tsx, /api/lead):
 *   summary (figures, age, postcode area, type of issue, employer name if given) to SRA-regulated firms,
 *   on the panel or contacted by SettlementCheck directly; name and contact details only to the
 *   accepting firm.
 * - WIDGET 'widget-v1-single-matched-solicitor' (public/widget.js, /api/leads): "sharing my details with
 *   a matched vetted solicitor". Covers ONE firm only.
 * - UNRECORDED 'unrecorded': the route cannot know which wording the person saw (e.g. /api/leads/submit,
 *   which has no form on this site). Treat as ONE firm only.
 */
export const CONSENT_WORDING_VERSION = '2026-12-20-panel-or-direct'
export const WIDGET_CONSENT_VERSION = 'widget-v1-single-matched-solicitor'
export const UNRECORDED_CONSENT_VERSION = 'unrecorded'

/** Versions whose wording allows the case summary to go to more than one firm. */
export const MULTI_FIRM_CONSENT_VERSIONS = new Set([CONSENT_WORDING_VERSION])

/**
 * Adds the consent version and time to a lead's benchmark_data without dropping anything already there.
 * Pass the version for the form the person actually used.
 */
export function withConsentVersion(benchmarkData: unknown, version: string): Record<string, unknown> {
  const base =
    typeof benchmarkData === 'object' && benchmarkData !== null && !Array.isArray(benchmarkData)
      ? (benchmarkData as Record<string, unknown>)
      : {}
  return {
    ...base,
    consent_version: version || UNRECORDED_CONSENT_VERSION,
    consent_recorded_at: new Date().toISOString(),
  }
}
