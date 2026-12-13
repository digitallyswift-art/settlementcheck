#!/usr/bin/env tsx
/**
 * SettlementCheck Graph 2 — Human-in-the-Loop Guide Revision Runner
 *
 * Reconstructs a `GuideDraftDocument` from an existing PR branch's
 * `app/guides/<slug>/page.tsx` and `data/guides/<slug>.json`, applies the
 * founder's plain-English editorial feedback via `GuideDrafterAgent.patchGuideDraftFields()`,
 * re-validates through `AntiAiQualityGuard` (with 1 automatic Loop 1 self-patch),
 * and re-renders the updated TSX + registry JSON onto the same PR branch.
 *
 * Usage:
 *   npx tsx scripts/sentinel/run-graph2-revise.ts --slug=workplace-harassment-settlement-amounts-uk --feedback="Add a worked example and warmer intro"
 */

import fs from 'fs';
import path from 'path';
import { GuideDrafterAgent } from '../../lib/agentic-engine/agents/guide-drafter-agent';
import { AntiAiQualityGuard } from '../../lib/agentic-engine/guardrails/anti-ai-quality-guard';
import { CockpitJobsService } from '../../lib/agentic-engine/services/cockpit-jobs-service';
import { Graph2MemoryService } from '../../lib/agentic-engine/services/graph2-memory-service';
import { GuideTsxRenderer } from '../../lib/agentic-engine/services/guide-tsx-renderer';
import type { GuideDraftDocument, GuidePatchInstruction } from '../../lib/agentic-engine/types';
import { getAiGatewayStats, resetAiGatewayStats } from '../../lib/ai/gateway';
import type { AIProvider } from '../../lib/ai/types';

function loadLocalEnv(): void {
  const envPath = path.resolve('.env.local');
  if (!fs.existsSync(envPath)) return;
  try {
    const content = fs.readFileSync(envPath, 'utf-8');
    const regex = /^\s*([\w.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^#\r\n]+))/gm;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(content)) !== null) {
      const key = match[1];
      const val =
        match[2] !== undefined
          ? match[2]
          : match[3] !== undefined
            ? match[3]
            : match[4].trim();
      if (!process.env[key]) process.env[key] = val;
    }
  } catch {
    // Non-fatal in CI
  }
}

function getFlag(argv: string[], name: string): string | null {
  const prefix = `--${name}=`;
  const direct = argv.find((a) => a.startsWith(prefix));
  if (direct) return direct.slice(prefix.length).trim() || null;
  const idx = argv.indexOf(`--${name}`);
  if (idx >= 0 && argv[idx + 1] && !argv[idx + 1].startsWith('--')) {
    return argv[idx + 1].trim() || null;
  }
  return null;
}

function extractJsonConst<T>(source: string, constName: string, fallback: T): T {
  const re = new RegExp(`const\\s+${constName}[^=]*=\\s*([\\[{][\\s\\S]*?\\n[\\]}])\\s*;?\\n`);
  const match = source.match(re);
  if (!match?.[1]) return fallback;
  try {
    return JSON.parse(match[1]) as T;
  } catch {
    return fallback;
  }
}

function extractStringConst(source: string, regex: RegExp, fallback = ''): string {
  const match = source.match(regex);
  if (!match?.[1]) return fallback;
  try {
    return JSON.parse(`"${match[1].replace(/\\"/g, '"').replace(/"/g, '\\"')}"`);
  } catch {
    return match[1];
  }
}

function reconstructDraftFromBranch(slug: string): GuideDraftDocument {
  const pagePath = path.resolve(`app/guides/${slug}/page.tsx`);
  const regPath = path.resolve(`data/guides/${slug}.json`);

  if (!fs.existsSync(pagePath)) {
    throw new Error(`Guide page not found on PR branch: ${pagePath}`);
  }

  const pageSrc = fs.readFileSync(pagePath, 'utf-8');
  const reg = fs.existsSync(regPath)
    ? (JSON.parse(fs.readFileSync(regPath, 'utf-8')) as {
        eyebrow?: string;
        title?: string;
        description?: string;
        readTime?: string;
        archetype?: GuideDraftDocument['archetype'];
        primaryQuery?: string;
      })
    : {};

  const title = extractStringConst(pageSrc, /title:\s*"([^"]+)"/, reg.title || slug);
  const metaDescription = extractStringConst(
    pageSrc,
    /description:\s*"([^"]+)"/,
    reg.description || ''
  );
  const h1Match = pageSrc.match(/<h1[^>]*>\s*([\s\S]*?)\s*<\/h1>/);
  const h1 = h1Match?.[1]?.replace(/\s+/g, ' ').trim() || title;

  const summaryMatch = pageSrc.match(
    /Direct UK Answer<\/p>\s*<p[^>]*>\s*([\s\S]*?)\s*<\/p>/
  );
  const answerFirstSummary = summaryMatch?.[1]?.replace(/\s+/g, ' ').trim() || metaDescription;

  const keyTakeaways = extractJsonConst<string[]>(pageSrc, 'KEY_TAKEAWAYS', []);
  const sections = extractJsonConst<GuideDraftDocument['sections']>(pageSrc, 'SECTIONS', []);
  const faqs = extractJsonConst<GuideDraftDocument['faqs']>(pageSrc, 'FAQS', []);
  const statutoryCitations = extractJsonConst<GuideDraftDocument['statutoryCitations']>(
    pageSrc,
    'STATUTORY_CITATIONS',
    []
  );
  const relatedItems = extractJsonConst<
    Array<{ href: string; label?: string; title?: string; description?: string }>
  >(pageSrc, 'RELATED_ITEMS', []);

  const internalLinks = relatedItems.map((r) => ({
    href: r.href,
    label: r.title || r.label || r.href,
    context: r.description || 'Related UK settlement agreement guide',
  }));

  const embeddedTool: GuideDraftDocument['embeddedTool'] = pageSrc.includes(
    '<EmbeddedCalculatorCard'
  )
    ? 'calculator'
    : 'none';

  return {
    slug,
    primaryQuery: reg.primaryQuery || slug.replace(/-/g, ' '),
    archetype: reg.archetype || 'DISPUTE_SCENARIO',
    eyebrow: reg.eyebrow || 'UK Employment Guide · April 2026',
    breadcrumbLabel: title.slice(0, 48),
    readTime: reg.readTime || '7 min read',
    datePublished: new Date().toISOString().slice(0, 10),
    title,
    metaDescription,
    h1,
    answerFirstSummary,
    keyTakeaways,
    sections,
    faqs,
    internalLinks,
    statutoryCitations,
    embeddedTool,
  };
}

async function main(): Promise<void> {
  loadLocalEnv();
  resetAiGatewayStats();
  const argv = process.argv.slice(2);
  const slug = getFlag(argv, 'slug');
  const jobId = getFlag(argv, 'job-id') || process.env.COCKPIT_JOB_ID || null;
  const providerFlag = (getFlag(argv, 'provider') || process.env.COCKPIT_PROVIDER || '').toLowerCase();
  const providerOverride: AIProvider | undefined =
    providerFlag === 'gemini' || providerFlag === 'anthropic' || providerFlag === 'openai'
      ? providerFlag
      : undefined;
  const feedback = getFlag(argv, 'feedback') || process.env.REVISION_FEEDBACK || '';
  const rememberInPlaybook =
    argv.includes('--remember') || process.env.REMEMBER_IN_PLAYBOOK === 'true';

  if (!slug) {
    throw new Error('Missing required --slug flag.');
  }
  if (!feedback.trim()) {
    throw new Error('Missing required editorial feedback (--feedback or REVISION_FEEDBACK).');
  }

  console.log('================================================================');
  console.log(` SettlementCheck · Graph 2 AI Revision (${slug})`);
  console.log('================================================================');
  console.log(` Feedback: ${feedback.trim()}`);
  console.log(` Provider: ${providerOverride || 'auto'}`);
  console.log(` Remember in Playbook: ${rememberInPlaybook ? 'YES' : 'NO'}`);
  console.log('----------------------------------------------------------------');

  if (jobId) {
    await CockpitJobsService.updateStep(jobId, 'reconstruct', {
      status: 'running',
      detail: `Loading /guides/${slug}/ from PR branch`,
    });
  }

  const memory = Graph2MemoryService.loadMemory();
  const currentDraft = reconstructDraftFromBranch(slug);
  const beforeSignature = JSON.stringify({
    title: currentDraft.title,
    metaDescription: currentDraft.metaDescription,
    answerFirstSummary: currentDraft.answerFirstSummary,
    keyTakeaways: currentDraft.keyTakeaways,
    sections: currentDraft.sections,
    faqs: currentDraft.faqs,
  });

  if (jobId) {
    await CockpitJobsService.updateStep(jobId, 'reconstruct', {
      status: 'done',
      detail: `Loaded ${currentDraft.sections.length} sections and ${currentDraft.faqs.length} FAQs`,
    });
    await CockpitJobsService.updateStep(jobId, 'revise', {
      status: 'running',
      detail: `Applying editorial instructions via ${providerOverride || 'AI Gateway'}`,
    });
  }

  const humanInstruction: GuidePatchInstruction[] = [
    {
      fieldPath: 'editorial_revision',
      issue: 'Founder / Editor requested specific improvements to this draft.',
      fixInstruction: `Apply the editor's requested improvements carefully across the relevant fields (answerFirstSummary, sections, faqs, keyTakeaways, title, or metaDescription) while strictly preserving UK employment law accuracy (April 2026 £751/wk GB cap, £30,000 ITEPA 2003 s.403, s.203(3) ERA 1996), zero em dashes, zero banned buzzwords (no "leverage", "don't worry", "reach out"), and title <= 39 chars so "title | SettlementCheck" stays under 570px. EDITOR REQUEST: ${feedback.trim()}`,
    },
  ];

  let revisedDraft: GuideDraftDocument;
  let providerUsed: string;
  try {
    const res = await GuideDrafterAgent.patchGuideDraftFields(
      currentDraft,
      humanInstruction,
      memory,
      { strict: true, provider: providerOverride }
    );
    revisedDraft = res.draft;
    providerUsed = res.providerUsed;
  } catch (err: any) {
    const msg = err?.message || String(err);
    if (jobId) {
      await CockpitJobsService.failJob(jobId, msg, 'revise');
    }
    throw err;
  }

  const afterSignature = JSON.stringify({
    title: revisedDraft.title,
    metaDescription: revisedDraft.metaDescription,
    answerFirstSummary: revisedDraft.answerFirstSummary,
    keyTakeaways: revisedDraft.keyTakeaways,
    sections: revisedDraft.sections,
    faqs: revisedDraft.faqs,
  });

  if (beforeSignature === afterSignature) {
    const errMsg = `AI revision (${providerUsed}) produced zero changes to /guides/${slug}/. Failing instead of silently exiting.`;
    if (jobId) {
      await CockpitJobsService.failJob(jobId, errMsg, 'revise');
    }
    throw new Error(errMsg);
  }

  console.log(`Applied human revision via ${providerUsed}.`);
  const statsAfterRevise = getAiGatewayStats();
  if (jobId) {
    await CockpitJobsService.updateStep(jobId, 'revise', {
      status: 'done',
      detail: `Applied edits via ${providerUsed}`,
      provider: providerUsed,
      tokensIn: statsAfterRevise.promptTokens,
      tokensOut: statsAfterRevise.completionTokens,
    });
    await CockpitJobsService.updateStep(jobId, 'legal_gates', {
      status: 'running',
      detail: 'Running 7 UK legal, statutory & anti-AI checks',
    });
  }

  // Run deterministic compliance + 580px title + brand buzzword guard (with 1 automatic Loop 1 self-patch)
  let audit = AntiAiQualityGuard.auditLongFormGuideDraft(revisedDraft);
  if (!audit.passed && audit.patchInstructions.length > 0) {
    console.log(
      `Loop 1 caught ${audit.violations.length} compliance item(s) after revision; running automatic self-patch...`
    );
    const patched = await GuideDrafterAgent.patchGuideDraftFields(
      revisedDraft,
      audit.patchInstructions,
      memory,
      { strict: true, provider: providerOverride }
    );
    revisedDraft = patched.draft;
    audit = AntiAiQualityGuard.auditLongFormGuideDraft(revisedDraft);
  }

  console.log(
    `Post-revision audit: passed=${audit.passed} authenticity=${audit.authenticityScore}/100 words=${audit.wordCount} violations=${audit.violations.length}`
  );

  const finalStats = getAiGatewayStats();
  if (jobId) {
    await CockpitJobsService.updateStep(jobId, 'legal_gates', {
      status: 'done',
      detail: `Authenticity ${audit.authenticityScore}/100 · ${audit.wordCount} words · ${audit.violations.length} warning(s)`,
      provider: providerUsed,
      tokensIn: finalStats.promptTokens,
      tokensOut: finalStats.completionTokens,
    });
  }

  const bundle = GuideTsxRenderer.renderBundle(revisedDraft);
  GuideTsxRenderer.writeBundleToDisk(bundle);
  console.log(`Re-rendered ${bundle.pageRelativePath} & ${bundle.registryRelativePath}`);

  if (rememberInPlaybook) {
    const playbookPath = path.resolve('data/agent-memory/graph2/editorial-playbook.md');
    if (fs.existsSync(playbookPath)) {
      const dateTag = new Date().toISOString().slice(0, 10);
      const cleanNote = feedback.trim().replace(/—/g, '-').replace(/\s+/g, ' ').slice(0, 220);
      const entry = `\n- [${dateTag} · Founder Preference (${slug})]: ${cleanNote}\n`;
      fs.appendFileSync(playbookPath, entry, 'utf-8');
      console.log('Appended founder preference to data/agent-memory/graph2/editorial-playbook.md');
    }
  }
}

main().catch((err) => {
  console.error('[run-graph2-revise] Fatal error:', err);
  process.exit(1);
});
