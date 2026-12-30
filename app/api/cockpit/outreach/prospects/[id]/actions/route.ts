import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/security/admin-auth';
import { supabase } from '@/lib/supabase';
import { buildOutreachGraph } from '@/lib/agentic-engine/langgraph/outreach/outreach-graph';
import type { OutreachGraphStateType } from '@/lib/agentic-engine/langgraph/outreach/state';
import {
  checkSraForGraph,
  draftOutreachMessage,
  loadProspectForGraph,
  sendOutreachEmail,
} from '@/lib/agentic-engine/langgraph/outreach/workers';

export const dynamic = 'force-dynamic';

type Action = 'draft' | 'approve' | 'reject';

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const authError = await verifyAdminRequest(request);
  if (authError) return authError;
  const prospectId = params.id;
  const body = (await request.json().catch(() => ({}))) as {
    action?: Action;
    editedBody?: string | null;
  };
  if (!body.action || !['draft', 'approve', 'reject'].includes(body.action)) {
    return NextResponse.json({ error: 'invalid action' }, { status: 400 });
  }

  if (body.action === 'reject') {
    const { data: draft, error } = await supabase
      .from('outreach_messages')
      .select('id')
      .eq('prospect_id', prospectId)
      .eq('direction', 'outbound')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (draft?.id) {
      await supabase
        .from('outreach_messages')
        .update({ send_status: 'failed' })
        .eq('id', draft.id);
    }
    await supabase
      .from('outreach_prospects')
      .update({ stage: 'closed', updated_at: new Date().toISOString() })
      .eq('id', prospectId);
    return NextResponse.json({ ok: true, stage: 'closed' });
  }

  const graph = buildOutreachGraph({
    loadProspect: loadProspectForGraph,
    checkSra: checkSraForGraph,
    draftMessage: draftOutreachMessage,
    sendEmail: sendOutreachEmail,
  });

  // For approve, start the run with approvedBy set so it falls through send_and_log.
  const initialState =
    body.action === 'approve'
      ? {
          prospectId,
          approvedBy: 'cockpit-owner',
          approvedAt: new Date().toISOString(),
          humanEditedBody: body.editedBody ?? null,
        }
      : { prospectId };

  const result = (await graph.invoke(initialState as never)) as unknown as OutreachGraphStateType;

  // Persist draft + compliance report.
  if (result.draftMessage) {
    const sendStatus = result.sendOutcome?.sent
      ? 'sent'
      : result.sendOutcome?.featureFlagState === 'true'
        ? 'failed'
        : result.awaitingApproval
          ? 'drafted'
          : result.sendOutcome
            ? 'suppressed_flag_off'
            : 'drafted';

    await supabase.from('outreach_messages').insert({
      prospect_id: prospectId,
      direction: 'outbound',
      channel: 'email',
      subject: result.draftMessage.subject,
      body: body.editedBody ?? result.draftMessage.body,
      from_identity: result.draftMessage.fromIdentity,
      to_address: result.draftMessage.toAddress,
      approved_by: body.action === 'approve' ? 'cockpit-owner' : null,
      approved_at: body.action === 'approve' ? new Date().toISOString() : null,
      sent_at: result.sendOutcome?.sent ? new Date().toISOString() : null,
      resend_message_id: result.sendOutcome?.resendMessageId ?? null,
      compliance_report: result.complianceReport,
      feature_flag_state: result.sendOutcome?.featureFlagState ?? process.env.OUTREACH_SEND_ENABLED ?? 'false',
      send_status: sendStatus,
    });
  }

  // Persist stage + fit score.
  const newStage = result.terminalStage ?? 'drafted';
  await supabase
    .from('outreach_prospects')
    .update({
      stage: newStage,
      fit_score: result.fitScore?.total ?? null,
      fit_score_breakdown: result.fitScore ? (result.fitScore as unknown as Record<string, unknown>) : null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', prospectId);

  return NextResponse.json({
    ok: true,
    stage: newStage,
    reason: result.terminalReason,
    sendOutcome: result.sendOutcome,
    awaitingApproval: result.awaitingApproval,
  });
}
