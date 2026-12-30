/**
 * Decides whether the SEO email is worth sending, and writes it.
 * Pure: no network, files or environment, so it can be tested offline.
 */
import type { GscRangeMetrics } from '../../lib/agentic-engine/services/gsc-client';

interface Item {
  query: string;
  reason?: string;
  detail?: string;
}

export interface DigestPrSummary {
  runTimestamp: string;
  appliedActions: Item[];
  needsAttention: Item[];
  autoRejected?: Item[];
  optional?: Item[];
}

export interface DigestInput {
  now: Date;
  /** This run's result, or null when it is missing or stale. */
  summary: DigestPrSummary | null;
  current: GscRangeMetrics;
  prior: GscRangeMetrics;
  rangeLabel: string;
  autoMerged: boolean;
  prUrl: string;
  /** Send even when there is nothing to report. */
  force?: boolean;
}

export interface Digest {
  shouldSend: boolean;
  subject: string;
  html: string;
}

const COCKPIT_URL = 'https://settlementcheck.co.uk/cockpit/seo/opportunities/';
const RUNS_URL =
  'https://github.com/digitallyswift-art/settlementcheck/actions/workflows/sentinel-cron.yml';
const SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const SERIF = "Georgia, 'Times New Roman', serif";

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

function changeLabel(now: number, before: number): string {
  if (before <= 0) return 'No earlier figure to compare';
  const pct = ((now - before) / before) * 100;
  if (Math.abs(pct) < 0.05) return 'Same as the 28 days before';
  return `${pct > 0 ? 'Up' : 'Down'} ${Math.abs(pct).toFixed(1)}% on the 28 days before`;
}

function positionLabel(now: number, before: number): string {
  if (before <= 0) return 'No earlier figure to compare';
  const gain = before - now;
  if (Math.abs(gain) < 0.05) return 'Same as the 28 days before';
  return `${Math.abs(gain).toFixed(1)} places ${gain > 0 ? 'better' : 'worse'}`;
}

function section(title: string, body: string): string {
  return `<tr><td style="padding:24px 0 0 0;">
    <div style="font-family:${SANS};font-size:15px;font-weight:700;color:#0B1F3A;margin-bottom:8px;">${escapeHtml(title)}</div>
    ${body}
  </td></tr>`;
}

function paragraph(text: string): string {
  return `<p style="font-family:${SANS};font-size:14px;line-height:1.55;color:#334155;margin:0 0 8px 0;">${escapeHtml(text)}</p>`;
}

function list(items: Item[]): string {
  const rows = items
    .map(i => {
      const note = i.reason || i.detail;
      return `<li style="margin-bottom:8px;"><strong style="color:#0B1F3A;">${escapeHtml(i.query)}</strong>${note ? `<br />${escapeHtml(note)}` : ''}</li>`;
    })
    .join('');
  return `<ul style="margin:0;padding-left:18px;font-family:${SANS};font-size:14px;line-height:1.5;color:#334155;">${rows}</ul>`;
}

function searchSection(input: DigestInput): string {
  const { current, prior } = input;
  if (current.source !== 'GSC_LIVE_API') {
    return section(
      'Google search',
      paragraph('We could not reach Google Search Console, so there are no figures in this email.')
    );
  }
  const hasPrior = prior.source === 'GSC_LIVE_API';
  const cell = (label: string, value: string, note: string) =>
    `<td width="33%" valign="top" style="padding:14px 12px;font-family:${SANS};">
      <div style="font-size:12px;color:#64748B;">${label}</div>
      <div style="font-size:22px;font-weight:700;color:#0B1F3A;margin:4px 0;">${value}</div>
      <div style="font-size:12px;line-height:1.4;color:#475569;">${hasPrior ? note : 'No earlier figure to compare'}</div>
    </td>`;
  return section(
    `Google search, ${input.rangeLabel}`,
    `<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FFFFFF;border:1px solid #E5DFD3;border-radius:8px;"><tr>
      ${cell('Clicks', current.totalClicks.toLocaleString('en-GB'), changeLabel(current.totalClicks, prior.totalClicks))}
      ${cell('Times shown', current.totalImpressions.toLocaleString('en-GB'), changeLabel(current.totalImpressions, prior.totalImpressions))}
      ${cell('Average position', current.avgPosition.toFixed(1), positionLabel(current.avgPosition, prior.avgPosition))}
    </tr></table>`
  );
}

export function buildDigest(input: DigestInput): Digest {
  const { summary } = input;
  const applied = summary?.appliedActions ?? [];
  const decisions = summary?.needsAttention ?? [];
  const dropped = summary?.autoRejected ?? [];
  const optional = summary?.optional ?? [];
  const live = input.autoMerged ? applied : [];
  const inPr = input.autoMerged ? [] : applied;
  const todo = decisions.length + (inPr.length > 0 ? 1 : 0);

  const isMonday = input.now.getUTCDay() === 1;
  const shouldSend = Boolean(input.force) || isMonday || todo > 0 || live.length > 0;

  let headline = 'Nothing needs you';
  let intro = 'The daily SEO check ran and there is nothing for you to do.';
  let button = { label: 'Open the cockpit', url: COCKPIT_URL };
  if (!summary) {
    headline = 'The daily SEO check left no result';
    intro = 'It may not have finished. Open the run log to see what happened.';
    button = { label: 'Open the run log', url: RUNS_URL };
  } else if (todo > 0) {
    headline = `${plural(todo, 'decision')} for you`;
    intro = 'Nothing changes on the site until you decide. Each item below says what to do.';
    if (inPr.length > 0) button = { label: 'Review the changes', url: input.prUrl };
  } else if (live.length > 0) {
    headline = `${plural(live.length, 'small change')} went live`;
    intro = 'All checks passed. You do not need to do anything.';
    button = { label: 'See what changed', url: input.prUrl };
  }

  const sections: string[] = [];
  if (inPr.length > 0) {
    sections.push(
      section(
        'Changes waiting for your approval',
        paragraph('Open the changes on GitHub. Merge them to publish, or close them to discard.') + list(inPr)
      )
    );
  }
  if (decisions.length > 0) sections.push(section('Your decision', list(decisions)));
  if (live.length > 0) sections.push(section('Now live', list(live)));
  if (optional.length > 0) {
    sections.push(
      section(
        'Optional ideas',
        paragraph(
          `${plural(optional.length, 'idea')} passed the checks and ${optional.length === 1 ? 'is' : 'are'} in the cockpit. Approve any you like, or ignore them.`
        ) + list(optional)
      )
    );
  }
  sections.push(searchSection(input));
  if (dropped.length > 0) {
    sections.push(
      section(
        'Dropped automatically',
        paragraph(
          `${plural(dropped.length, 'draft')} failed our own checks and ${dropped.length === 1 ? 'was' : 'were'} thrown away. No action needed.`
        ) + list(dropped.map(d => ({ query: d.query })))
      )
    );
  }

  const html = `<!DOCTYPE html>
<html lang="en-GB">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><title>${escapeHtml(headline)}</title></head>
<body style="margin:0;padding:0;background-color:#F7F4EE;">
  <div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(intro)}</div>
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F7F4EE;"><tr><td align="center" style="padding:24px 14px 32px 14px;">
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">
      <tr><td style="background:#0B1F3A;border-radius:10px;padding:24px 22px;">
        <div style="font-family:${SERIF};font-size:24px;font-weight:700;line-height:1.25;color:#FFFFFF;margin-bottom:10px;">${escapeHtml(headline)}</div>
        <p style="font-family:${SANS};font-size:15px;line-height:1.55;color:#E2E8F0;margin:0 0 18px 0;">${escapeHtml(intro)}</p>
        <a href="${escapeHtml(button.url)}" style="display:inline-block;background:#D9603B;color:#FFFFFF;font-family:${SANS};font-size:14px;font-weight:700;text-decoration:none;padding:12px 18px;border-radius:6px;">${escapeHtml(button.label)}</a>
      </td></tr>
      ${sections.join('\n')}
      <tr><td style="padding:28px 0 0 0;font-family:${SANS};font-size:12px;line-height:1.5;color:#64748B;">
        SettlementCheck daily SEO check. You get this every Monday, and on other days only when something went live or needs you.
        <a href="${RUNS_URL}" style="color:#0B1F3A;">Run log</a>
      </td></tr>
    </table>
  </td></tr></table>
</body>
</html>`;

  return { shouldSend, subject: `SEO check: ${headline.charAt(0).toLowerCase()}${headline.slice(1)}`, html };
}
