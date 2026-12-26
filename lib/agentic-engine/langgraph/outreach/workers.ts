/**
 * Production worker bindings for the Outreach graph.
 *
 * Kept separate from outreach-graph.ts so the graph's node specs remain unit-testable
 * with injected fakes (see scripts/evals/outreach-graph-drift.ts).
 */

import { INTRODUCTIONS_OPEN } from '@/lib/introductions';
import Anthropic from '@anthropic-ai/sdk';
import { extractJsonFromAiContent } from '@/lib/ai/extract-json';
import { supabase } from '@/lib/supabase';
import { resend } from '@/lib/resend';
import { claimHandshakes } from '@/lib/cockpit/handshakes';
import type {
  LeadsSupplyGapPayload,
  CrmCoverageChangedPayload,
} from '@/lib/cockpit/handshakes/contracts';
import { fetchSraRegisterStatus } from '@/lib/agentic-engine/workers/sra-practising-watchdog-worker';
import type {
  OutreachDemandSignal,
  OutreachDraftMessage,
  OutreachProspectRecord,
} from './state';

const SENDER_IDENTITY_DEFAULT = 'SettlementCheck Panel Team <team@panel.settlementcheck.co.uk>';
const REPLY_TO_DEFAULT = 'team@panel.settlementcheck.co.uk';
const UNSUBSCRIBE_LINE =
  "If you'd rather we didn't write again, reply with STOP and we'll remove your firm from the panel outreach list.";

export async function loadProspectForGraph(prospectId: string): Promise<{
  prospect: OutreachProspectRecord | null;
  demandSignals: OutreachDemandSignal[];
  coverageHoldAreas: string[];
}> {
  const { data: row, error } = await supabase
    .from('outreach_prospects')
    .select(
      'id, sra_number, firm_name, trading_name, website_url, contact_email, contact_phone, postcode_areas, practice_areas, firm_size, stage, source'
    )
    .eq('id', prospectId)
    .maybeSingle();
  if (error) {
    console.error('[outreach] loadProspect error', error);
    return { prospect: null, demandSignals: [], coverageHoldAreas: [] };
  }
  if (!row) return { prospect: null, demandSignals: [], coverageHoldAreas: [] };

  const prospect: OutreachProspectRecord = {
    id: row.id,
    sraNumber: row.sra_number,
    firmName: row.firm_name,
    tradingName: row.trading_name,
    websiteUrl: row.website_url,
    contactEmail: row.contact_email,
    contactPhone: row.contact_phone,
    postcodeAreas: row.postcode_areas ?? [],
    practiceAreas: row.practice_areas ?? [],
    firmSize: row.firm_size,
    stage: row.stage,
    source: row.source,
  };

  const demandSignals = await loadDemandSignalsForAreas(prospect.postcodeAreas);
  const coverageHoldAreas = await loadCoverageHoldAreas(prospect.postcodeAreas);

  return { prospect, demandSignals, coverageHoldAreas };
}

async function loadDemandSignalsForAreas(areas: string[]): Promise<OutreachDemandSignal[]> {
  if (areas.length === 0) return [];
  const { data: rows } = await claimHandshakesForAreas(areas, 'leads.supply_gap', 50);
  const signals: OutreachDemandSignal[] = [];
  for (const row of rows) {
    const p = row.payload as LeadsSupplyGapPayload;
    if (areas.includes(p.postcodeArea)) {
      signals.push({
        postcodeArea: p.postcodeArea,
        caseType: p.caseType,
        count: p.count,
        windowStart: p.windowStart,
        windowEnd: p.windowEnd,
      });
    }
  }
  return signals;
}

async function loadCoverageHoldAreas(areas: string[]): Promise<string[]> {
  if (areas.length === 0) return [];
  const { data: rows } = await claimHandshakesForAreas(areas, 'crm.coverage_changed', 50);
  const held = new Set<string>();
  for (const row of rows) {
    const p = row.payload as CrmCoverageChangedPayload;
    if (p.newCoverageState === 'paused' || p.newCoverageState === 'removed') {
      for (const a of p.postcodeAreas) {
        if (areas.includes(a)) held.add(a);
      }
    }
  }
  return [...held];
}

async function claimHandshakesForAreas(
  _areas: string[],
  kind: 'leads.supply_gap' | 'crm.coverage_changed',
  limit: number
): Promise<{
  data: Array<{ id: string; payload: unknown; status: string; created_at: string }>;
}> {
  const { data, error } = await supabase
    .from('segment_handshakes')
    .select('id, payload, status, created_at')
    .eq('kind', kind)
    .in('status', ['pending', 'accepted', 'done'])
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) {
    console.error('[outreach] claim handshakes error', kind, error);
    return { data: [] };
  }
  return { data: data ?? [] };
}

export async function checkSraForGraph(sraNumber: string): Promise<{
  status: 'unknown' | 'authorised' | 'lapsed' | 'intervened';
  detail?: string;
}> {
  const outcome = await fetchSraRegisterStatus(sraNumber);
  return { status: outcome.status, detail: outcome.detail };
}

export async function draftOutreachMessage(
  prospect: OutreachProspectRecord,
  demand: OutreachDemandSignal[],
  sequenceStep: 'initial' | 'follow_up_1' | 'follow_up_2'
): Promise<OutreachDraftMessage> {
  const fromIdentity = process.env.OUTREACH_SENDER_IDENTITY ?? SENDER_IDENTITY_DEFAULT;
  const toAddress = prospect.contactEmail ?? '';

  const totalLeads = demand.reduce((sum, d) => sum + d.count, 0);
  const areasWithDemand = demand.map((d) => d.postcodeArea).filter((v, i, a) => a.indexOf(v) === i);

  const anchorLine =
    totalLeads > 0
      ? `We've received ${totalLeads} verified employee enquiries in ${areasWithDemand.join(', ')} with no local panel firm to introduce them to.`
      : `We're mapping SRA-regulated firms covering ${prospect.postcodeAreas.join(', ')}.`;

  const fallbackDraft: OutreachDraftMessage = {
    subject: `${prospect.firmName}: panel invitation for employment settlement referrals`,
    body: [
      `Hello,`,
      ``,
      anchorLine,
      ``,
      `SettlementCheck is a UK platform that helps employees sanity-check settlement agreements against statutory baselines, then routes those who want independent advice to an SRA-regulated solicitor. Fees follow the standard employer contribution model (typically £350 to £500 + VAT upon completion).`,
      ``,
      `If panel membership is of interest, our terms and the application form are at https://settlementcheck.co.uk/for-solicitors/.`,
      ``,
      `Best regards,`,
      `SettlementCheck Panel Team`,
      ``,
      UNSUBSCRIBE_LINE,
    ].join('\n'),
    fromIdentity,
    toAddress,
    unsubscribeLine: UNSUBSCRIBE_LINE,
    sequenceStep,
  };

  if (!process.env.ANTHROPIC_API_KEY) {
    return fallbackDraft;
  }

  try {
    const client = new Anthropic();
    const model = process.env.OUTREACH_DRAFT_MODEL || 'claude-opus-5-5';
    const response = await client.messages.create({
      model,
      max_tokens: 1200,
      system:
        'You write SRA-compliant outreach emails for SettlementCheck, a UK employment settlement platform. ' +
        'Facts only from the input. UK English. No em dashes. No fabricated volumes. ' +
        'No prescriptive legal advice. Independent fee contribution framing only (£350 to £500 + VAT upon completion). ' +
        'Always include the unsubscribe line exactly. Return JSON with keys: subject, body.',
      messages: [
        {
          role: 'user',
          content: JSON.stringify({
            prospect: {
              firmName: prospect.firmName,
              postcodeAreas: prospect.postcodeAreas,
              practiceAreas: prospect.practiceAreas,
              firmSize: prospect.firmSize,
            },
            demand,
            sequenceStep,
            unsubscribeLine: UNSUBSCRIBE_LINE,
          }),
        },
      ],
    });
    const textBlock = response.content.find((b) => b.type === 'text');
    if (!textBlock || textBlock.type !== 'text') return fallbackDraft;
    const parsed = extractJsonFromAiContent(textBlock.text) as { subject?: string; body?: string };
    if (!parsed.subject || !parsed.body) return fallbackDraft;
    return {
      subject: parsed.subject,
      body: parsed.body.includes(UNSUBSCRIBE_LINE) ? parsed.body : `${parsed.body}\n\n${UNSUBSCRIBE_LINE}`,
      fromIdentity,
      toAddress,
      unsubscribeLine: UNSUBSCRIBE_LINE,
      sequenceStep,
    };
  } catch (err) {
    console.warn('[outreach] draft LLM failed, using fallback', err);
    return fallbackDraft;
  }
}

export async function sendOutreachEmail(
  message: OutreachDraftMessage
): Promise<{ sent: boolean; resendMessageId?: string; reason?: string }> {
  // These emails invite firms onto the referral panel, which is closed.
  if (!INTRODUCTIONS_OPEN) {
    return { sent: false, reason: 'INTRODUCTIONS_CLOSED' };
  }
  if (!process.env.RESEND_API_KEY) {
    return { sent: false, reason: 'RESEND_API_KEY_MISSING' };
  }
  if (!message.toAddress) {
    return { sent: false, reason: 'NO_RECIPIENT_ADDRESS' };
  }
  const replyTo = process.env.OUTREACH_REPLY_TO || REPLY_TO_DEFAULT;
  try {
    const { data, error } = await resend.emails.send({
      from: message.fromIdentity,
      to: message.toAddress,
      replyTo,
      subject: message.subject,
      text: message.body,
    });
    if (error) {
      return { sent: false, reason: error.message ?? 'resend error' };
    }
    return { sent: true, resendMessageId: data?.id };
  } catch (err) {
    return { sent: false, reason: err instanceof Error ? err.message : 'send error' };
  }
}
