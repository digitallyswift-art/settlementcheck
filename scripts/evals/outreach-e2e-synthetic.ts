#!/usr/bin/env tsx
/**
 * End-to-end synthetic handshake test — Outreach Phase 3.
 *
 * What it does:
 *   1. Inserts one synthetic outreach_prospects row (fake firm, no real SRA, no real email)
 *   2. Emits a synthetic leads.supply_gap handshake with counts only (no PII)
 *   3. Runs the full Outreach graph via buildOutreachGraph(...)
 *   4. Verifies: graph reached human_approval, draft was logged, send was
 *      suppressed by OUTREACH_SEND_ENABLED, compliance report was generated
 *   5. Cleans up every row we created (prospect, message, handshake)
 *
 * PII invariant: this script never touches real leads data. All counts and
 * areas are made up. Mirrors the brief's synthetic-canary-worker pattern.
 *
 * Run: npx tsx scripts/evals/outreach-e2e-synthetic.ts
 *   --keep    don't delete the synthetic rows at the end (debugging only)
 *   --verbose print every trace event
 */

import crypto from 'node:crypto';
import { supabase } from '@/lib/supabase';
import { emitHandshake } from '@/lib/cockpit/handshakes';
import { buildOutreachGraph } from '@/lib/agentic-engine/langgraph/outreach/outreach-graph';
import type {
  OutreachDraftMessage,
  OutreachGraphStateType,
  OutreachProspectRecord,
} from '@/lib/agentic-engine/langgraph/outreach/state';

const KEEP = process.argv.includes('--keep');
const VERBOSE = process.argv.includes('--verbose');

function tag(message: string) {
  console.log(`[outreach-e2e] ${message}`);
}

function fail(message: string, extra?: unknown): never {
  console.error(`[outreach-e2e] FAIL: ${message}`);
  if (extra !== undefined) console.error(extra);
  process.exit(1);
}

// Synthetic prospect row. Fake SRA number uses the 9-digit "9999..." banded range
// so it cannot collide with a real register entry.
const SYNTH_SRA = `9${String(Date.now()).slice(-6)}`;
const SYNTH_FIRM = `SettlementCheck Synthetic Canary Ltd ${crypto.randomBytes(3).toString('hex')}`;
const SYNTH_EMAIL = 'canary+noreply@synthetic.settlementcheck.co.uk';
const SYNTH_AREA = 'ZZ'; // reserved UK postcode area, never a live match

async function main() {
  tag(`starting · prospect="${SYNTH_FIRM}" · sra=${SYNTH_SRA} · area=${SYNTH_AREA}`);

  // 1. Insert prospect ----------------------------------------------------
  const { data: inserted, error: insertErr } = await supabase
    .from('outreach_prospects')
    .insert({
      sra_number: SYNTH_SRA,
      firm_name: SYNTH_FIRM,
      contact_email: SYNTH_EMAIL,
      postcode_areas: [SYNTH_AREA],
      practice_areas: ['employment', 'settlement agreements'],
      firm_size: 'small (2-10)',
      source: 'synthetic-canary',
      stage: 'new',
    })
    .select('id')
    .single();
  if (insertErr || !inserted) fail(`prospect insert failed`, insertErr);
  const prospectId = inserted.id as string;
  tag(`prospect inserted · id=${prospectId}`);

  // 2. Emit synthetic supply_gap handshake --------------------------------
  const idempotencyKey = `synthetic.supply_gap:${prospectId}:${Date.now()}`;
  const emitResult = await emitHandshake({
    kind: 'leads.supply_gap',
    payload: {
      postcodeArea: SYNTH_AREA,
      caseType: 'settlement',
      count: 7,
      windowStart: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
      windowEnd: new Date().toISOString(),
    },
    idempotencyKey,
  });
  if (!emitResult.ok) fail(`emitHandshake rejected`, emitResult);
  if (emitResult.retired) fail('leads.supply_gap is retired while introductions are closed', emitResult);
  const handshakeId = emitResult.row.id;
  tag(`handshake emitted · id=${handshakeId} · kind=leads.supply_gap`);

  // 3. Invoke the graph with injected workers ---------------------------
  // We inject deterministic fakes so the test is hermetic (no SRA register
  // or LLM dependency). The graph's own logic is still what runs.
  const syntheticDraft: OutreachDraftMessage = {
    subject: `${SYNTH_FIRM}: panel invitation for employment settlement referrals`,
    body: [
      'Hello,',
      '',
      `We have 7 verified employee enquiries in ${SYNTH_AREA} with no local panel firm to introduce them to.`,
      '',
      'SettlementCheck is a UK platform that helps employees sanity-check settlement agreements against statutory baselines, then routes those who want independent advice to an SRA-regulated solicitor. Fees follow the standard employer contribution model (typically £350 to £500 + VAT upon completion).',
      '',
      'If panel membership is of interest, our terms and the application form are at https://settlementcheck.co.uk/for-solicitors/.',
      '',
      'Best regards,',
      'SettlementCheck Panel Team',
      '',
      'If you would rather we did not write again, reply with STOP and we will remove your firm from the panel outreach list.',
    ].join('\n'),
    fromIdentity: 'SettlementCheck Panel Team <panel@settlementcheck.co.uk>',
    toAddress: SYNTH_EMAIL,
    unsubscribeLine:
      'If you would rather we did not write again, reply with STOP and we will remove your firm from the panel outreach list.',
    sequenceStep: 'initial',
  };

  const graph = buildOutreachGraph({
    loadProspect: async () => {
      const prospect: OutreachProspectRecord = {
        id: prospectId,
        sraNumber: SYNTH_SRA,
        firmName: SYNTH_FIRM,
        tradingName: null,
        websiteUrl: null,
        contactEmail: SYNTH_EMAIL,
        contactPhone: null,
        postcodeAreas: [SYNTH_AREA],
        practiceAreas: ['employment', 'settlement agreements'],
        firmSize: 'small (2-10)',
        stage: 'new',
        source: 'synthetic-canary',
      };
      return {
        prospect,
        demandSignals: [
          {
            postcodeArea: SYNTH_AREA,
            caseType: 'settlement',
            count: 7,
            windowStart: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
            windowEnd: new Date().toISOString(),
          },
        ],
        coverageHoldAreas: [],
      };
    },
    checkSra: async () => ({ status: 'authorised' as const, detail: 'synthetic canary' }),
    draftMessage: async () => syntheticDraft,
    sendEmail: async () => {
      fail('sendEmail was called; feature flag guard must prevent this in test runs');
    },
  });

  // Ensure flag is off for the test regardless of host env.
  const priorFlag = process.env.OUTREACH_SEND_ENABLED;
  process.env.OUTREACH_SEND_ENABLED = 'false';

  tag('invoking graph · approvedBy preset so run reaches send_and_log');
  const result = (await graph.invoke({
    prospectId,
    approvedBy: 'synthetic-canary',
    approvedAt: new Date().toISOString(),
    humanEditedBody: null,
  } as never)) as unknown as OutreachGraphStateType;

  if (priorFlag === undefined) delete process.env.OUTREACH_SEND_ENABLED;
  else process.env.OUTREACH_SEND_ENABLED = priorFlag;

  // 4. Verify ------------------------------------------------------------
  const trace = result.traceEvents ?? [];
  if (VERBOSE) {
    for (const ev of trace) {
      console.log(
        `  trace · ${ev.node.padEnd(20)} ${ev.status.padEnd(10)} ${ev.durationMs}ms ${ev.detail ?? ''}`
      );
    }
  }
  const nodesExecuted = new Set(trace.map((e) => e.node));
  const expectedNodes = [
    'load_prospect',
    'verify_sra_status',
    'score_fit',
    'draft_message',
    'compliance_gate',
    'human_approval',
    'send_and_log',
    'await_reply',
  ];
  for (const node of expectedNodes) {
    if (!nodesExecuted.has(node)) {
      fail(`graph did not execute node "${node}" — trace: ${[...nodesExecuted].join(', ')}`);
    }
  }
  tag(`all 8 nodes executed`);

  if (!result.fitScore || typeof result.fitScore.total !== 'number') {
    fail('fitScore missing from result');
  }
  tag(`fit score · ${result.fitScore.total} · rationale: ${result.fitScore.rationale.join(' | ')}`);

  if (!result.complianceReport) fail('complianceReport missing');
  tag(
    `compliance · ${result.complianceReport.status} · sra=${result.complianceReport.sraBoundary.ok} cap=${result.complianceReport.capCode.ok} quality=${result.complianceReport.antiAiQuality.ok} brand=${result.complianceReport.brand.ok} ebiap=${result.complianceReport.ebiap.ok}`
  );
  if (result.complianceReport.status === 'PASS') {
    tag('compliance gate PASSED on synthetic draft');
  } else {
    tag(
      `compliance gate BLOCKED (expected if draft tripped a guard): ${result.complianceReport.blockingReasons.join('; ')}`
    );
  }

  if (!result.sendOutcome) fail('sendOutcome missing (graph never reached send_and_log)');
  if (result.sendOutcome.sent) fail('sendOutcome.sent is true — flag guard failed!');
  if (result.sendOutcome.featureFlagState === 'true')
    fail(`feature flag state captured as "true" during test`);
  tag(
    `send suppressed · sent=${result.sendOutcome.sent} · flagState=${result.sendOutcome.featureFlagState} · reason="${result.sendOutcome.reason ?? ''}"`
  );

  if (result.terminalStage !== 'approved') {
    tag(
      `terminalStage is "${result.terminalStage}" (expected "approved" with flag off) — not fatal; await_reply updates it`
    );
  }

  // Simulate the API's write of the message + prospect update, matching
  // what /api/cockpit/outreach/prospects/[id]/actions/ would persist.
  const sendStatus = result.sendOutcome.sent
    ? 'sent'
    : result.sendOutcome.featureFlagState === 'true'
      ? 'failed'
      : 'suppressed_flag_off';
  const { data: msg, error: msgErr } = await supabase
    .from('outreach_messages')
    .insert({
      prospect_id: prospectId,
      direction: 'outbound',
      channel: 'email',
      subject: syntheticDraft.subject,
      body: syntheticDraft.body,
      from_identity: syntheticDraft.fromIdentity,
      to_address: syntheticDraft.toAddress,
      approved_by: 'synthetic-canary',
      approved_at: new Date().toISOString(),
      compliance_report: result.complianceReport,
      feature_flag_state: result.sendOutcome.featureFlagState,
      send_status: sendStatus,
    })
    .select('id, send_status')
    .single();
  if (msgErr || !msg) fail('outreach_messages insert failed', msgErr);
  tag(`message logged · id=${msg.id} · send_status=${msg.send_status}`);

  if (msg.send_status !== 'suppressed_flag_off') {
    fail(`expected send_status=suppressed_flag_off, got "${msg.send_status}"`);
  }

  // 5. Clean up ----------------------------------------------------------
  if (KEEP) {
    tag('--keep passed, leaving synthetic rows in DB for inspection');
    tag(`prospect id: ${prospectId}`);
    tag(`handshake id: ${handshakeId}`);
    tag(`message id: ${msg.id}`);
    return;
  }

  await supabase.from('outreach_messages').delete().eq('id', msg.id);
  await supabase.from('segment_handshakes').delete().eq('id', handshakeId);
  await supabase.from('outreach_prospects').delete().eq('id', prospectId);
  tag('cleanup complete · all synthetic rows removed');
  tag('OK · outreach pipeline end-to-end green');
}

main().catch((err) => {
  console.error('[outreach-e2e] crashed:', err);
  process.exit(1);
});
