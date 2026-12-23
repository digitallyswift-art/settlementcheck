/**
 * Invariant eval for Cockpit Action Inbox data contracts.
 *
 * Locks three architectural invariants so Overview can never silently drift
 * back to placeholder tables or mismatched status filters:
 *   1. `app/api/cockpit/overview/route.ts` contains zero direct `supabase.from(...)` queries.
 *   2. `SeoActuatorService.isPendingApprovalStatus` matches `DecisionsTab.tsx` semantics
 *      (both `VALIDATED` and `STAGED` count as pending; live and rejected/rolled-back do not).
 *   3. `countClaimsExpiringIn24h` uses `OPEN_CLAIM_STATUSES` (`locked`, `offered`) and
 *      `expires_at` (never `'held'` or `hold_expires_at`).
 */

import fs from 'fs';
import path from 'path';
import assert from 'node:assert/strict';
import { SeoActuatorService } from '@/lib/agentic-engine/services/seo-actuator-service';
import { OPEN_CLAIM_STATUSES } from '@/lib/crm/crm-types';

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  PASS  ${name}`);
    passed += 1;
  } catch (err) {
    console.error(`  FAIL  ${name}`);
    console.error('       ', err instanceof Error ? err.message : err);
    failed += 1;
  }
}

console.log('\nCockpit Overview Data-Contract Invariants');

test('overview route has zero direct supabase.from() calls', () => {
  const routePath = path.resolve('app/api/cockpit/overview/route.ts');
  const raw = fs.readFileSync(routePath, 'utf-8');
  const codeOnly = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.equal(
    /supabase\s*\.\s*from\s*\(/.test(codeOnly),
    false,
    'overview/route.ts must delegate to segment count helpers, not query supabase directly',
  );
  assert.equal(
    /seo_opportunities|guides_queue|hold_expires_at/.test(codeOnly),
    false,
    'overview/route.ts must not reference non-existent tables or columns',
  );
});

test('overview route returns warnings[] alongside cards[]', () => {
  const routePath = path.resolve('app/api/cockpit/overview/route.ts');
  const src = fs.readFileSync(routePath, 'utf-8');
  assert.ok(src.includes('warnings'), 'overview/route.ts must surface warnings[] on helper failures');
});

test('SEO pending approval predicate matches DecisionsTab semantics', () => {
  assert.equal(SeoActuatorService.isPendingApprovalStatus('STAGED'), true);
  assert.equal(SeoActuatorService.isPendingApprovalStatus('VALIDATED'), true);
  assert.equal(SeoActuatorService.isPendingApprovalStatus('CANARY'), false);
  assert.equal(SeoActuatorService.isPendingApprovalStatus('APPLIED'), false);
  assert.equal(SeoActuatorService.isPendingApprovalStatus('PERMANENT'), false);
  assert.equal(SeoActuatorService.isPendingApprovalStatus('REJECTED'), false);
  assert.equal(SeoActuatorService.isPendingApprovalStatus('ROLLED_BACK'), false);
});

test('CRM expiring claims helper uses OPEN_CLAIM_STATUSES and expires_at', () => {
  assert.deepEqual([...OPEN_CLAIM_STATUSES], ['locked', 'offered']);
  const loaderPath = path.resolve('lib/crm/crm-loader.ts');
  const src = fs.readFileSync(loaderPath, 'utf-8');
  assert.ok(src.includes('OPEN_CLAIM_STATUSES'), 'crm-loader must filter using OPEN_CLAIM_STATUSES');
  assert.ok(src.includes("'expires_at'"), 'crm-loader must filter using expires_at column');
  assert.equal(src.includes('hold_expires_at'), false, 'crm-loader must not reference hold_expires_at');
});

console.log(`\nOverview invariants: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
