import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { resend } from '@/lib/resend';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_TIMESTAMP_DRIFT_SECONDS = 300;
const FORWARD_FROM_DEFAULT =
  'SettlementCheck Panel Inbox <team@panel.settlementcheck.co.uk>';
const FORWARD_TO_DEFAULT = 'digitallyswift@gmail.com';

const OPT_OUT_PATTERN =
  /\b(stop|unsubscribe|opt[\s-]?out|remove\s+(me|us|our\s+firm)|do\s+not\s+(contact|email))\b/i;

interface ResendWebhookEvent {
  type: string;
  created_at?: string;
  data?: {
    email_id?: string;
    message_id?: string;
    from?: string;
    to?: string | string[];
    subject?: string;
    text?: string;
    html?: string;
  };
}

function verifySvixSignature(
  rawBody: string,
  svixId: string | null,
  svixTimestamp: string | null,
  svixSignature: string | null,
  secret: string
): boolean {
  if (!svixId || !svixTimestamp || !svixSignature) return false;

  const ts = Number(svixTimestamp);
  if (!Number.isFinite(ts)) return false;
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - ts) > MAX_TIMESTAMP_DRIFT_SECONDS) return false;

  const secretBody = secret.startsWith('whsec_') ? secret.slice(6) : secret;
  const secretBytes = Buffer.from(secretBody, 'base64');
  const signedContent = `${svixId}.${svixTimestamp}.${rawBody}`;
  const expected = crypto
    .createHmac('sha256', secretBytes)
    .update(signedContent)
    .digest();

  const signatures = svixSignature.split(' ').filter(Boolean);
  for (const entry of signatures) {
    const [version, sigB64] = entry.split(',', 2);
    if (version !== 'v1' || !sigB64) continue;
    const candidate = Buffer.from(sigB64, 'base64');
    if (
      candidate.length === expected.length &&
      crypto.timingSafeEqual(candidate, expected)
    ) {
      return true;
    }
  }
  return false;
}

function extractEmailAddress(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const angleMatch = raw.match(/<([^>]+)>/);
  const candidate = (angleMatch ? angleMatch[1] : raw).trim().toLowerCase();
  if (!candidate.includes('@') || candidate.length < 3 || candidate.length > 320) {
    return null;
  }
  return candidate;
}

function normalizeRecipientList(to: string | string[] | undefined): string[] {
  const list = Array.isArray(to) ? to : to ? [to] : [];
  const emails: string[] = [];
  for (const item of list) {
    const parsed = extractEmailAddress(item);
    if (parsed) emails.push(parsed);
  }
  return [...new Set(emails)];
}

/**
 * Strip quoted reply history (lines starting with `>` and everything after
 * standard "On ... wrote:" markers) so our own unsubscribe footer in quoted
 * text never triggers a false-positive STOP opt-out.
 */
function extractNewReplyText(text: string): string {
  const lines = text.split(/\r?\n/);
  const kept: string[] = [];
  for (const line of lines) {
    if (/^On .+ wrote:\s*$/i.test(line.trim())) break;
    if (/^-{2,}\s*Original Message\s*-{2,}$/i.test(line.trim())) break;
    if (line.trimStart().startsWith('>')) continue;
    kept.push(line);
  }
  return kept.join('\n').trim();
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function suppressEmail(
  email: string,
  reason: 'opt_out' | 'bounce' | 'complaint'
): Promise<void> {
  const value = email.trim().toLowerCase();
  const { error } = await supabase
    .from('outreach_suppression')
    .upsert(
      { value, kind: 'email', reason },
      { onConflict: 'value', ignoreDuplicates: true }
    );
  if (error) {
    console.error('[resend-webhook] suppression insert failed', { reason, error });
  }
}

async function fetchReceivedEmailBody(emailId: string): Promise<{
  text: string;
  html: string;
}> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !emailId) return { text: '', html: '' };
  try {
    const res = await fetch(
      `https://api.resend.com/emails/receiving/${encodeURIComponent(emailId)}`,
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: 'application/json',
        },
      }
    );
    if (!res.ok) {
      console.warn('[resend-webhook] receiving fetch HTTP', res.status);
      return { text: '', html: '' };
    }
    const payload = (await res.json()) as { text?: string; html?: string };
    return {
      text: payload.text ?? '',
      html: payload.html ?? '',
    };
  } catch (err) {
    console.warn('[resend-webhook] receiving fetch error', err);
    return { text: '', html: '' };
  }
}

async function handleBounceOrComplaint(
  event: ResendWebhookEvent,
  reason: 'bounce' | 'complaint'
): Promise<void> {
  const recipients = normalizeRecipientList(event.data?.to);
  for (const email of recipients) {
    await suppressEmail(email, reason);
  }

  if (reason === 'bounce' && event.data?.email_id) {
    const { error } = await supabase
      .from('outreach_messages')
      .update({ send_status: 'bounced' })
      .eq('resend_message_id', event.data.email_id);
    if (error) {
      console.warn('[resend-webhook] message bounce update failed', error);
    }
  }
}

async function handleEmailReceived(event: ResendWebhookEvent): Promise<void> {
  const data = event.data;
  if (!data) return;

  const senderEmail = extractEmailAddress(data.from);
  if (!senderEmail) return;

  // Guard against forwarding loops from our own domains
  if (
    senderEmail.endsWith('@panel.settlementcheck.co.uk') ||
    senderEmail.endsWith('@settlementcheck.co.uk')
  ) {
    return;
  }

  const recipients = normalizeRecipientList(data.to);
  const subject = (data.subject ?? '(no subject)').trim();

  let bodyText = data.text ?? '';
  let bodyHtml = data.html ?? '';
  if (!bodyText && !bodyHtml && data.email_id) {
    const fetched = await fetchReceivedEmailBody(data.email_id);
    bodyText = fetched.text;
    bodyHtml = fetched.html;
  }

  const plainText = bodyText || (bodyHtml ? stripHtml(bodyHtml) : '');
  const newReplyText = extractNewReplyText(plainText);
  const isOptOut =
    OPT_OUT_PATTERN.test(newReplyText) || OPT_OUT_PATTERN.test(subject);

  if (isOptOut) {
    await suppressEmail(senderEmail, 'opt_out');
  }

  // Link inbound message to outreach_prospects if known
  const { data: prospect } = await supabase
    .from('outreach_prospects')
    .select('id, stage')
    .ilike('contact_email', senderEmail)
    .maybeSingle();

  if (prospect?.id) {
    const { error: msgErr } = await supabase.from('outreach_messages').insert({
      prospect_id: prospect.id,
      direction: 'inbound',
      channel: 'email',
      subject,
      body: plainText || '(empty body)',
      from_identity: data.from ?? senderEmail,
      to_address: recipients[0] ?? 'team@panel.settlementcheck.co.uk',
      resend_message_id: data.email_id ?? data.message_id ?? null,
      send_status: 'sent',
    });
    if (msgErr) {
      console.warn('[resend-webhook] inbound message insert failed', msgErr);
    }

    const nextStage = isOptOut ? 'closed' : 'replied';
    await supabase
      .from('outreach_prospects')
      .update({ stage: nextStage, updated_at: new Date().toISOString() })
      .eq('id', prospect.id);
  }

  // Forward to operations inbox so a human sees every reply (and opt-out confirmation)
  if (process.env.RESEND_API_KEY) {
    const forwardTo = process.env.OUTREACH_FORWARD_TO || FORWARD_TO_DEFAULT;
    const forwardFrom = process.env.OUTREACH_SENDER_IDENTITY || FORWARD_FROM_DEFAULT;
    const prefix = isOptOut ? '[OPT-OUT SUPPRESSED] ' : '[Panel Reply] ';

    const { error: fwdErr } = await resend.emails.send({
      from: forwardFrom,
      to: forwardTo,
      replyTo: senderEmail,
      subject: `${prefix}${subject}`,
      text: [
        `From: ${data.from ?? senderEmail}`,
        `To: ${recipients.join(', ') || 'team@panel.settlementcheck.co.uk'}`,
        isOptOut
          ? 'Action taken: Sender automatically added to outreach_suppression (opt_out).'
          : 'Action taken: Logged as inbound reply. Reply directly to respond to the firm.',
        '',
        '---',
        '',
        plainText || '(no plain-text body)',
      ].join('\n'),
    });
    if (fwdErr) {
      console.error('[resend-webhook] forward failed', fwdErr);
    }
  }
}

export async function POST(req: NextRequest) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) {
    console.error('[resend-webhook] RESEND_WEBHOOK_SECRET is not configured');
    return NextResponse.json(
      { error: 'Webhook secret not configured' },
      { status: 503 }
    );
  }

  const rawBody = await req.text();
  const valid = verifySvixSignature(
    rawBody,
    req.headers.get('svix-id'),
    req.headers.get('svix-timestamp'),
    req.headers.get('svix-signature'),
    secret
  );
  if (!valid) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  let event: ResendWebhookEvent;
  try {
    event = JSON.parse(rawBody) as ResendWebhookEvent;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  try {
    switch (event.type) {
      case 'email.bounced':
        await handleBounceOrComplaint(event, 'bounce');
        break;
      case 'email.complained':
        await handleBounceOrComplaint(event, 'complaint');
        break;
      case 'email.received':
        await handleEmailReceived(event);
        break;
      default:
        break;
    }
  } catch (err) {
    console.error('[resend-webhook] processing error', err);
    return NextResponse.json({ error: 'Processing error' }, { status: 500 });
  }

  return NextResponse.json({ received: true, type: event.type });
}
