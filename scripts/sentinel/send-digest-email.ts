#!/usr/bin/env tsx
/**
 * Emails the result of the daily SEO check. Content and send rules live in digest-content.ts.
 *
 * Usage:
 *   npx tsx scripts/sentinel/send-digest-email.ts                  send if there is something to say
 *   npx tsx scripts/sentinel/send-digest-email.ts --force          send regardless
 *   npx tsx scripts/sentinel/send-digest-email.ts --to=a@b.com     send regardless, to this address
 *   npx tsx scripts/sentinel/send-digest-email.ts --preview=x.html write the email to a file, send nothing
 */

import dns from 'dns';
import fs from 'fs';
import path from 'path';
import { Resend } from 'resend';
import { GoogleSearchConsoleClient } from '../../lib/agentic-engine/services/gsc-client';
import { buildDigest, type DigestPrSummary } from './digest-content';

dns.setDefaultResultOrder('ipv4first');

const STAGING_DIR = path.resolve('data/serp-actions/staging');
const DEFAULT_RECIPIENTS = ['support@digitallyswift.com', 'digitallyswift@gmail.com'];

function loadLocalEnv(): void {
  const envPath = path.resolve('.env.local');
  if (!fs.existsSync(envPath)) return;
  const regex = /^\s*([\w.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^#\r\n]+))/gm;
  for (const match of fs.readFileSync(envPath, 'utf-8').matchAll(regex)) {
    if (!process.env[match[1]]) process.env[match[1]] = match[2] ?? match[3] ?? match[4].trim();
  }
}

function readJson<T>(fileName: string): T | null {
  const filePath = path.join(STAGING_DIR, fileName);
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
  } catch (err) {
    console.error(`Could not read ${fileName}:`, err);
    return null;
  }
}

/** The apply step's result, but only if it belongs to the latest run. */
function readRunSummary(): DigestPrSummary | null {
  const summary = readJson<DigestPrSummary>('latest-pr-summary.json');
  const run = readJson<{ timestamp?: string }>('latest-run-telemetry.json');
  if (!summary) return null;
  if (run?.timestamp && Date.parse(summary.runTimestamp) < Date.parse(run.timestamp) - 5000) return null;
  return summary;
}

function argValue(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.find(a => a.startsWith(prefix))?.slice(prefix.length);
}

function splitEmails(value: string): string[] {
  return value.split(',').map(e => e.trim()).filter(Boolean);
}

function resolveRecipients(): string[] {
  const to = argValue('to');
  if (to) return splitEmails(to);
  if (process.env.SEO_ALERT_EMAILS) return splitEmails(process.env.SEO_ALERT_EMAILS);
  return Array.from(new Set([...DEFAULT_RECIPIENTS, ...splitEmails(process.env.SEO_ALERT_EMAIL ?? '')]));
}

function isoDaysAgo(now: Date, days: number): string {
  return new Date(now.getTime() - days * 86_400_000).toISOString().slice(0, 10);
}

function ukDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

async function main(): Promise<void> {
  loadLocalEnv();
  const now = new Date();

  // Search Console runs about 2 days behind, so the 28-day window ends 2 days ago.
  const [start, end, priorStart, priorEnd] = [29, 2, 57, 30].map(d => isoDaysAgo(now, d));
  const [current, prior] = await Promise.all([
    GoogleSearchConsoleClient.fetchPerformanceRange(start, end),
    GoogleSearchConsoleClient.fetchPerformanceRange(priorStart, priorEnd),
  ]);

  const digest = buildDigest({
    now,
    summary: readRunSummary(),
    current,
    prior,
    rangeLabel: `${ukDate(start)} to ${ukDate(end)}`,
    autoMerged: process.env.AUTO_MERGED === 'true',
    prUrl: process.env.AUTO_PR_URL || 'https://github.com/digitallyswift-art/settlementcheck/pulls',
    force: process.argv.includes('--force') || Boolean(argValue('to')),
  });

  console.log(`Search data: ${current.source} (${start}..${end})`);
  console.log(`Subject: ${digest.subject}`);

  const preview = argValue('preview');
  if (preview) {
    fs.writeFileSync(path.resolve(preview), digest.html, 'utf-8');
    console.log(`Preview written to ${preview}. Would send today: ${digest.shouldSend}`);
    return;
  }
  if (!digest.shouldSend) {
    console.log('Nothing went live and nothing needs a decision. No email today.');
    return;
  }

  if (!process.env.RESEND_API_KEY) throw new Error('RESEND_API_KEY is missing.');
  const to = resolveRecipients();
  const res = await new Resend(process.env.RESEND_API_KEY).emails.send({
    from: 'SettlementCheck Sentinel <notifications@settlementcheck.co.uk>',
    to,
    subject: digest.subject,
    html: digest.html,
  });
  if (res.error) throw new Error(`Resend API error: ${JSON.stringify(res.error)}`);
  console.log(`Sent to ${to.length} recipient(s). Message ID: ${res.data?.id}`);
}

main().catch(err => {
  console.error('Failed to send SEO email:', err);
  process.exit(1);
});
