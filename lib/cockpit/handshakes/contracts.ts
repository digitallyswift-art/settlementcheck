/**
 * Cockpit Handshake Contracts — typed payloads for every cross-segment message.
 *
 * Both producers and consumers validate against these contracts. A payload that
 * fails validation is stored with status = 'failed' and validation_error, never
 * dropped (engineering-standards §9, no silent fallbacks).
 *
 * Hard rule (row inventory §8): Outreach and SEO payloads MUST NOT contain
 * employee PII (names, emails, phone numbers, or free-text case notes). The
 * compile-time test in __tests__/handshakes.pii.test.ts asserts that the fields
 * listed in each contract do not include pii-typed keys. See the catalogue in
 * docs/cockpit/segment-inventory.md.
 *
 * Validators are hand-rolled (no zod) to avoid adding a dependency in Phase 1.
 * They return a discriminated-union Result so call sites can log the error.
 */

import type { SegmentId } from '@/lib/cockpit/segments/registry';
import { INTRODUCTIONS_OPEN } from '@/lib/introductions';

export type HandshakeKind =
  | 'seo.gap_topic'
  | 'content.published'
  | 'seo.page_commercial_value'
  | 'leads.verified'
  | 'crm.claim_outcome'
  | 'leads.supply_gap'
  | 'outreach.applied'
  | 'crm.coverage_changed'
  | 'system.canary_result';

export interface HandshakeDirection {
  from: SegmentId;
  to: SegmentId;
}

export const HANDSHAKE_DIRECTIONS: Record<HandshakeKind, HandshakeDirection> = {
  'seo.gap_topic': { from: 'seo', to: 'content' },
  'content.published': { from: 'content', to: 'seo' },
  'seo.page_commercial_value': { from: 'leads', to: 'seo' },
  'leads.verified': { from: 'leads', to: 'crm' },
  'crm.claim_outcome': { from: 'crm', to: 'leads' },
  'leads.supply_gap': { from: 'leads', to: 'outreach' },
  'outreach.applied': { from: 'outreach', to: 'crm' },
  'crm.coverage_changed': { from: 'crm', to: 'outreach' },
  'system.canary_result': { from: 'system', to: 'seo' }, // leads also subscribes; see §10.
};

/**
 * Messages that only exist to introduce people to solicitors. While introductions are closed nothing
 * sends or processes them. `crm.claim_outcome` is not here: a matter a firm accepted before the
 * change can still finish.
 */
const INTRODUCTION_KINDS: ReadonlySet<HandshakeKind> = new Set<HandshakeKind>([
  'leads.verified',
  'leads.supply_gap',
  'seo.page_commercial_value',
  'outreach.applied',
  'crm.coverage_changed',
]);

export function isHandshakeRetired(kind: HandshakeKind): boolean {
  return !INTRODUCTIONS_OPEN && INTRODUCTION_KINDS.has(kind);
}

// ─── Per-kind payload interfaces ─────────────────────────────────────────────

export interface SeoGapTopicPayload {
  query: string;
  impressions: number;
  position: number;
  windowStart: string; // ISO date
  windowEnd: string;
}

export interface ContentPublishedPayload {
  path: string; // e.g. /guides/pilon-tax-treatment-2026/
  publishDate: string; // ISO date
  targetQueries: string[];
}

export interface SeoPageCommercialValuePayload {
  path: string;
  verifiedLeadsCount: number; // counts only; never a lead id
  windowStart: string;
  windowEnd: string;
}

export interface LeadsVerifiedPayload {
  leadId: string;
  postcodeArea: string; // outward code only, e.g. "SW1"; never a full postcode
  caseType: string;
}

export interface CrmClaimOutcomePayload {
  leadId: string;
  firmId: string;
  outcome: 'accepted' | 'declined' | 'hold_expired' | 'completed' | 'released';
  recordedAt: string; // ISO timestamp
}

export interface LeadsSupplyGapPayload {
  postcodeArea: string;
  caseType: string;
  count: number;
  windowStart: string;
  windowEnd: string;
  // Never the lead itself. PII hard rule.
}

export interface OutreachAppliedPayload {
  prospectId: string;
  sraNumber: string;
  firmName: string;
}

export interface CrmCoverageChangedPayload {
  postcodeAreas: string[];
  newCoverageState: 'added' | 'paused' | 'removed';
  firmId: string;
}

export interface SystemCanaryResultPayload {
  runId: string;
  startedAt: string;
  endedAt: string;
  status: 'green' | 'red';
  stepTimings: Record<string, number>; // step key → ms
  error?: string;
}

export interface HandshakePayloadByKind {
  'seo.gap_topic': SeoGapTopicPayload;
  'content.published': ContentPublishedPayload;
  'seo.page_commercial_value': SeoPageCommercialValuePayload;
  'leads.verified': LeadsVerifiedPayload;
  'crm.claim_outcome': CrmClaimOutcomePayload;
  'leads.supply_gap': LeadsSupplyGapPayload;
  'outreach.applied': OutreachAppliedPayload;
  'crm.coverage_changed': CrmCoverageChangedPayload;
  'system.canary_result': SystemCanaryResultPayload;
}

// ─── Validation primitives ───────────────────────────────────────────────────

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireString(obj: Record<string, unknown>, key: string): string {
  const v = obj[key];
  if (typeof v !== 'string' || v.length === 0) {
    throw new Error(`${key}: expected non-empty string, got ${typeof v}`);
  }
  return v;
}

function requireNumber(obj: Record<string, unknown>, key: string): number {
  const v = obj[key];
  if (typeof v !== 'number' || !Number.isFinite(v)) {
    throw new Error(`${key}: expected finite number, got ${typeof v}`);
  }
  return v;
}

function requireStringArray(obj: Record<string, unknown>, key: string): string[] {
  const v = obj[key];
  if (!Array.isArray(v) || v.some((e) => typeof e !== 'string')) {
    throw new Error(`${key}: expected string[]`);
  }
  return v as string[];
}

function requireIsoDateish(obj: Record<string, unknown>, key: string): string {
  const v = requireString(obj, key);
  if (Number.isNaN(Date.parse(v))) {
    throw new Error(`${key}: expected ISO date-like string, got "${v}"`);
  }
  return v;
}

function requireEnum<T extends string>(
  obj: Record<string, unknown>,
  key: string,
  allowed: readonly T[],
): T {
  const v = requireString(obj, key);
  if (!allowed.includes(v as T)) {
    throw new Error(`${key}: expected one of ${allowed.join('|')}, got "${v}"`);
  }
  return v as T;
}

function wrap<T>(parser: (p: Record<string, unknown>) => T): (p: unknown) => ValidationResult<T> {
  return (payload) => {
    if (!isObject(payload)) {
      return { ok: false, error: 'payload is not an object' };
    }
    try {
      return { ok: true, value: parser(payload) };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  };
}

// ─── Per-kind validators ─────────────────────────────────────────────────────

const parseSeoGapTopic = wrap<SeoGapTopicPayload>((p) => ({
  query: requireString(p, 'query'),
  impressions: requireNumber(p, 'impressions'),
  position: requireNumber(p, 'position'),
  windowStart: requireIsoDateish(p, 'windowStart'),
  windowEnd: requireIsoDateish(p, 'windowEnd'),
}));

const parseContentPublished = wrap<ContentPublishedPayload>((p) => ({
  path: requireString(p, 'path'),
  publishDate: requireIsoDateish(p, 'publishDate'),
  targetQueries: requireStringArray(p, 'targetQueries'),
}));

const parseSeoPageCommercialValue = wrap<SeoPageCommercialValuePayload>((p) => ({
  path: requireString(p, 'path'),
  verifiedLeadsCount: requireNumber(p, 'verifiedLeadsCount'),
  windowStart: requireIsoDateish(p, 'windowStart'),
  windowEnd: requireIsoDateish(p, 'windowEnd'),
}));

const parseLeadsVerified = wrap<LeadsVerifiedPayload>((p) => ({
  leadId: requireString(p, 'leadId'),
  postcodeArea: requireString(p, 'postcodeArea'),
  caseType: requireString(p, 'caseType'),
}));

const CLAIM_OUTCOMES = ['accepted', 'declined', 'hold_expired', 'completed', 'released'] as const;
const parseCrmClaimOutcome = wrap<CrmClaimOutcomePayload>((p) => ({
  leadId: requireString(p, 'leadId'),
  firmId: requireString(p, 'firmId'),
  outcome: requireEnum(p, 'outcome', CLAIM_OUTCOMES),
  recordedAt: requireIsoDateish(p, 'recordedAt'),
}));

const parseLeadsSupplyGap = wrap<LeadsSupplyGapPayload>((p) => ({
  postcodeArea: requireString(p, 'postcodeArea'),
  caseType: requireString(p, 'caseType'),
  count: requireNumber(p, 'count'),
  windowStart: requireIsoDateish(p, 'windowStart'),
  windowEnd: requireIsoDateish(p, 'windowEnd'),
}));

const parseOutreachApplied = wrap<OutreachAppliedPayload>((p) => ({
  prospectId: requireString(p, 'prospectId'),
  sraNumber: requireString(p, 'sraNumber'),
  firmName: requireString(p, 'firmName'),
}));

const COVERAGE_STATES = ['added', 'paused', 'removed'] as const;
const parseCrmCoverageChanged = wrap<CrmCoverageChangedPayload>((p) => ({
  postcodeAreas: requireStringArray(p, 'postcodeAreas'),
  newCoverageState: requireEnum(p, 'newCoverageState', COVERAGE_STATES),
  firmId: requireString(p, 'firmId'),
}));

const CANARY_STATUSES = ['green', 'red'] as const;
const parseSystemCanaryResult = wrap<SystemCanaryResultPayload>((p) => {
  const timings = p.stepTimings;
  if (!isObject(timings)) {
    throw new Error('stepTimings: expected object of {step: ms}');
  }
  for (const [k, v] of Object.entries(timings)) {
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      throw new Error(`stepTimings.${k}: expected finite number`);
    }
  }
  const error = p.error;
  if (error !== undefined && typeof error !== 'string') {
    throw new Error('error: expected string or undefined');
  }
  return {
    runId: requireString(p, 'runId'),
    startedAt: requireIsoDateish(p, 'startedAt'),
    endedAt: requireIsoDateish(p, 'endedAt'),
    status: requireEnum(p, 'status', CANARY_STATUSES),
    stepTimings: timings as Record<string, number>,
    ...(error !== undefined ? { error } : {}),
  };
});

export const HANDSHAKE_VALIDATORS: {
  [K in HandshakeKind]: (payload: unknown) => ValidationResult<HandshakePayloadByKind[K]>;
} = {
  'seo.gap_topic': parseSeoGapTopic,
  'content.published': parseContentPublished,
  'seo.page_commercial_value': parseSeoPageCommercialValue,
  'leads.verified': parseLeadsVerified,
  'crm.claim_outcome': parseCrmClaimOutcome,
  'leads.supply_gap': parseLeadsSupplyGap,
  'outreach.applied': parseOutreachApplied,
  'crm.coverage_changed': parseCrmCoverageChanged,
  'system.canary_result': parseSystemCanaryResult,
};

export function validateHandshakePayload<K extends HandshakeKind>(
  kind: K,
  payload: unknown,
): ValidationResult<HandshakePayloadByKind[K]> {
  const validator = HANDSHAKE_VALIDATORS[kind];
  if (!validator) {
    return { ok: false, error: `unknown handshake kind: ${kind}` };
  }
  return validator(payload) as ValidationResult<HandshakePayloadByKind[K]>;
}

// ─── PII-field blocklist (enforced by test) ──────────────────────────────────

/**
 * Field names that MUST NEVER appear as keys in any handshake payload.
 * Tested in __tests__/handshakes.pii.test.ts against every contract above.
 */
export const PII_FIELD_BLOCKLIST = Object.freeze([
  'name',
  'firstName',
  'lastName',
  'email',
  'phone',
  'phoneNumber',
  'notes',
  'caseNotes',
  'fullPostcode',
  'address',
] as const);
