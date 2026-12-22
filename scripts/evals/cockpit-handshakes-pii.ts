#!/usr/bin/env tsx
/**
 * Eval: handshake payloads must never carry employee PII.
 *
 * The PII hard rule (inventory §8, §9) says Outreach and SEO never receive
 * names, emails, phone numbers or free-text case notes from Leads. This eval
 * fails if any PII-typed key name appears in a handshake contract's payload
 * type.
 *
 * It greps the source of lib/cockpit/handshakes/contracts.ts for interface
 * blocks named `*Payload` and checks each one against PII_FIELD_BLOCKLIST.
 *
 * Runs in CI via npm run test:evals (append this script there in Phase 2 when
 * stable). Standalone: `npx tsx scripts/evals/cockpit-handshakes-pii.ts`.
 */

import { readFileSync } from 'fs';
import path from 'path';
import { PII_FIELD_BLOCKLIST } from '@/lib/cockpit/handshakes/contracts';

const CONTRACTS_PATH = path.resolve('lib/cockpit/handshakes/contracts.ts');

function extractPayloadInterfaces(src: string): Map<string, string> {
  // Match `export interface FooPayload { ... }` including multi-line bodies.
  // Use [\s\S] rather than the /s flag for pre-ES2018 regex-flag compat.
  const re = /export interface (\w+Payload)\s*\{([\s\S]*?)\}/gm;
  const out = new Map<string, string>();
  for (const match of src.matchAll(re)) {
    out.set(match[1], match[2]);
  }
  return out;
}

function fieldNamesIn(body: string): string[] {
  // Fields look like `  fieldName: Type;` or `  fieldName?: Type;`.
  const re = /^\s*(\w+)\??\s*:/gm;
  const names: string[] = [];
  for (const match of body.matchAll(re)) {
    names.push(match[1]);
  }
  return names;
}

function main(): void {
  const src = readFileSync(CONTRACTS_PATH, 'utf8');
  const interfaces = extractPayloadInterfaces(src);

  if (interfaces.size === 0) {
    console.error('[pii-eval] FAIL: no *Payload interfaces found in contracts.ts');
    process.exit(1);
  }

  const blocklistLower = new Set(PII_FIELD_BLOCKLIST.map((f) => f.toLowerCase()));
  const violations: Array<{ iface: string; field: string }> = [];

  for (const [iface, body] of interfaces.entries()) {
    const fields = fieldNamesIn(body);
    for (const field of fields) {
      if (blocklistLower.has(field.toLowerCase())) {
        violations.push({ iface, field });
      }
    }
  }

  console.log(`[pii-eval] scanned ${interfaces.size} Payload interfaces, blocklist has ${PII_FIELD_BLOCKLIST.length} field names.`);
  for (const [iface, body] of interfaces.entries()) {
    const fields = fieldNamesIn(body);
    console.log(`  ${iface}: ${fields.join(', ')}`);
  }

  if (violations.length > 0) {
    console.error(`\n[pii-eval] FAIL: ${violations.length} violation(s):`);
    for (const v of violations) {
      console.error(`  - ${v.iface}.${v.field} is on the PII blocklist`);
    }
    process.exit(1);
  }

  console.log('\n[pii-eval] PASS: no PII fields in any handshake payload.');
}

main();
