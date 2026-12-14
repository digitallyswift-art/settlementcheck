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
import { AdversarialEditorialCriticAgent } from '../../lib/agentic-engine/agents/adversarial-editorial-critic-agent';
import { GuideDrafterAgent } from '../../lib/agentic-engine/agents/guide-drafter-agent';
import { AntiAiQualityGuard } from '../../lib/agentic-engine/guardrails/anti-ai-quality-guard';
import { CockpitJobsService } from '../../lib/agentic-engine/services/cockpit-jobs-service';
import { Graph2MemoryService } from '../../lib/agentic-engine/services/graph2-memory-service';
import { verifyRenderedGuideBundle } from '../../lib/agentic-engine/services/guide-bundle-verifier';
import { GuideTsxRenderer } from '../../lib/agentic-engine/services/guide-tsx-renderer';
import { buildSiteTopicIndex } from '../../lib/agentic-engine/tools/live-page-reader';
import type { GuideDraftDocument } from '../../lib/agentic-engine/types';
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

function reconstructDraftFromBranch(slug: string): { draft: GuideDraftDocument; source: 'canonical_draft_json' | 'legacy_tsx_scrape' } {
  const canonicalDraftPath = path.resolve(`data/guides/${slug}.draft.json`);
  if (fs.existsSync(canonicalDraftPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(canonicalDraftPath, 'utf-8')) as GuideDraftDocument;
      if (parsed && parsed.slug && Array.isArray(parsed.sections) && Array.isArray(parsed.faqs)) {
        return { draft: parsed, source: 'canonical_draft_json' };
      }
    } catch (err) {
      console.warn(`[run-graph2-revise] Could not parse ${canonicalDraftPath}; falling back to TSX extraction:`, err);
    }
  }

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
    source: 'legacy_tsx_scrape',
    draft: {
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
    },
  };
}

interface RevisionChangeItem {
  area: string;
  action: 'added' | 'updated' | 'removed';
  summary: string;
}

interface RevisionDiffSummary {
  wordsBefore: number;
  wordsAfter: number;
  wordDelta: number;
  sectionsChanged: number;
  faqsChanged: number;
  savedToPlaybook: boolean;
  changes: RevisionChangeItem[];
}

function countDraftWords(draft: GuideDraftDocument): number {
  const parts: string[] = [
    draft.title,
    draft.metaDescription,
    draft.h1,
    draft.answerFirstSummary,
    ...draft.keyTakeaways,
    ...draft.sections.flatMap((s) => [
      s.heading,
      ...s.paragraphs,
      ...(s.bullets || []),
      s.calloutTitle || '',
      s.calloutBody || '',
    ]),
    ...draft.faqs.flatMap((f) => [f.q, f.a]),
  ];
  return parts
    .join(' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function buildRevisionDiffSummary(
  before: GuideDraftDocument,
  after: GuideDraftDocument,
  savedToPlaybook: boolean
): RevisionDiffSummary {
  const changes: RevisionChangeItem[] = [];
  const wordsBefore = countDraftWords(before);
  const wordsAfter = countDraftWords(after);

  if (before.title !== after.title) {
    changes.push({
      area: 'Page Title',
      action: 'updated',
      summary: `"${before.title}" -> "${after.title}"`,
    });
  }
  if (before.metaDescription !== after.metaDescription) {
    changes.push({
      area: 'Meta Description',
      action: 'updated',
      summary: `Updated search snippet (${after.metaDescription.length} chars)`,
    });
  }
  if (before.answerFirstSummary !== after.answerFirstSummary) {
    changes.push({
      area: 'Direct UK Answer (Intro)',
      action: 'updated',
      summary: after.answerFirstSummary.slice(0, 140) + (after.answerFirstSummary.length > 140 ? '…' : ''),
    });
  }

  const beforeTakeaways = new Set(before.keyTakeaways);
  const addedTakeaways = after.keyTakeaways.filter((t) => !beforeTakeaways.has(t));
  if (JSON.stringify(before.keyTakeaways) !== JSON.stringify(after.keyTakeaways)) {
    changes.push({
      area: 'Key Takeaways',
      action: addedTakeaways.length > 0 && after.keyTakeaways.length > before.keyTakeaways.length ? 'added' : 'updated',
      summary:
        after.keyTakeaways.length > before.keyTakeaways.length
          ? `Expanded from ${before.keyTakeaways.length} to ${after.keyTakeaways.length} key takeaways`
          : `Refined ${Math.max(1, addedTakeaways.length)} takeaway bullet(s)`,
    });
  }

  let sectionsChanged = 0;
  const beforeSectionById = new Map(before.sections.map((s) => [s.id || s.heading, s]));
  const afterSectionById = new Map(after.sections.map((s) => [s.id || s.heading, s]));

  for (const sec of after.sections) {
    const key = sec.id || sec.heading;
    const prev = beforeSectionById.get(key);
    if (!prev) {
      sectionsChanged++;
      changes.push({
        area: 'Section',
        action: 'added',
        summary: `Added "${sec.heading}" (${sec.paragraphs.length} paragraph(s)${sec.bullets?.length ? `, ${sec.bullets.length} bullet(s)` : ''})`,
      });
    } else if (JSON.stringify(prev) !== JSON.stringify(sec)) {
      sectionsChanged++;
      const details: string[] = [];
      if (prev.heading !== sec.heading) details.push(`renamed to "${sec.heading}"`);
      const paraDelta = sec.paragraphs.length - prev.paragraphs.length;
      if (paraDelta > 0) details.push(`+${paraDelta} paragraph(s)`);
      else if (JSON.stringify(prev.paragraphs) !== JSON.stringify(sec.paragraphs)) details.push('revised prose');
      if (JSON.stringify(prev.bullets || []) !== JSON.stringify(sec.bullets || [])) details.push('updated bullets');
      if (prev.calloutBody !== sec.calloutBody && sec.calloutBody) details.push('added/updated callout box');
      changes.push({
        area: 'Section',
        action: 'updated',
        summary: `"${sec.heading}" (${details.join(', ') || 'revised content'})`,
      });
    }
  }

  for (const prev of before.sections) {
    const key = prev.id || prev.heading;
    if (!afterSectionById.has(key)) {
      sectionsChanged++;
      changes.push({
        area: 'Section',
        action: 'removed',
        summary: `Removed "${prev.heading}"`,
      });
    }
  }

  let faqsChanged = 0;
  const beforeFaqByQ = new Map(before.faqs.map((f) => [f.q.trim().toLowerCase(), f]));
  for (const faq of after.faqs) {
    const prev = beforeFaqByQ.get(faq.q.trim().toLowerCase());
    if (!prev) {
      faqsChanged++;
      changes.push({
        area: 'FAQ',
        action: 'added',
        summary: `Added Q: "${faq.q}"`,
      });
    } else if (prev.a !== faq.a) {
      faqsChanged++;
      changes.push({
        area: 'FAQ',
        action: 'updated',
        summary: `Updated answer for "${faq.q}"`,
      });
    }
  }

  if (JSON.stringify(before.internalLinks) !== JSON.stringify(after.internalLinks)) {
    changes.push({
      area: 'Related Links',
      action: 'updated',
      summary: `Updated Related Guides & Calculators (${after.internalLinks.length} links)`,
    });
  }

  if (JSON.stringify(before.calculatorCopy || null) !== JSON.stringify(after.calculatorCopy || null)) {
    changes.push({
      area: 'Calculator Card Copy',
      action: before.calculatorCopy ? 'updated' : 'added',
      summary: after.calculatorCopy?.title
        ? `Aligned calculator headline to "${after.calculatorCopy.title}"`
        : 'Updated embedded calculator copy',
    });
  }

  if (savedToPlaybook) {
    changes.push({
      area: 'Editorial Playbook',
      action: 'added',
      summary: 'Saved your preference to data/agent-memory/graph2/editorial-playbook.md for future guides',
    });
  }

  return {
    wordsBefore,
    wordsAfter,
    wordDelta: wordsAfter - wordsBefore,
    sectionsChanged,
    faqsChanged,
    savedToPlaybook,
    changes: changes.slice(0, 12),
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
  const siteIndex = buildSiteTopicIndex();
  const availableInternalRoutes = siteIndex
    .filter((entry) => !entry.isNoIndex && entry.canonicalRoute !== `/guides/${slug}/`)
    .map((entry) => ({
      href: entry.canonicalRoute.endsWith('/') ? entry.canonicalRoute : `${entry.canonicalRoute}/`,
      title: entry.h1 || entry.title || entry.slug.replace(/-/g, ' '),
      category: entry.category,
    }));

  const { draft: currentDraft, source: draftSource } = reconstructDraftFromBranch(slug);
  const beforeSignature = JSON.stringify({
    title: currentDraft.title,
    metaDescription: currentDraft.metaDescription,
    answerFirstSummary: currentDraft.answerFirstSummary,
    keyTakeaways: currentDraft.keyTakeaways,
    sections: currentDraft.sections,
    faqs: currentDraft.faqs,
    internalLinks: currentDraft.internalLinks,
    calculatorCopy: currentDraft.calculatorCopy || null,
    statutoryCitations: currentDraft.statutoryCitations,
  });

  if (jobId) {
    await CockpitJobsService.updateStep(jobId, 'reconstruct', {
      status: 'done',
      detail: `Loaded ${currentDraft.sections.length} sections, ${currentDraft.faqs.length} FAQs & ${availableInternalRoutes.length} live internal routes (${draftSource === 'canonical_draft_json' ? 'canonical draft.json' : 'legacy TSX'})`,
    });
    await CockpitJobsService.updateStep(jobId, 'revise', {
      status: 'running',
      detail: `Applying Editorial Co-Editor revision via ${providerOverride || 'AI Gateway'}`,
    });
  }

  let revisedDraft: GuideDraftDocument;
  let providerUsed: string;
  try {
    const res = await GuideDrafterAgent.reviseGuideDraft(
      currentDraft,
      feedback.trim(),
      memory,
      {
        strict: true,
        provider: providerOverride,
        availableInternalRoutes,
      }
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
    internalLinks: revisedDraft.internalLinks,
    calculatorCopy: revisedDraft.calculatorCopy || null,
    statutoryCitations: revisedDraft.statutoryCitations,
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
      cacheReadTokens: statsAfterRevise.cacheReadTokens || undefined,
      cacheCreationTokens: statsAfterRevise.cacheCreationTokens || undefined,
      metadata: {
        promptCache: {
          cacheReadTokens: statsAfterRevise.cacheReadTokens,
          cacheCreationTokens: statsAfterRevise.cacheCreationTokens,
          cacheHitRatePct: statsAfterRevise.cacheHitRatePct,
        },
        ...(statsAfterRevise.providerAlerts.length > 0
          ? { providerAlerts: statsAfterRevise.providerAlerts }
          : {}),
      },
    });
    await CockpitJobsService.updateStep(jobId, 'legal_gates', {
      status: 'running',
      detail: 'Running 7 UK legal, statutory & anti-AI checks',
    });
  }

  // Run deterministic compliance + 580px title + brand buzzword guard (with up to 2 automatic Loop 1 self-patches)
  let audit = AntiAiQualityGuard.auditLongFormGuideDraft(revisedDraft);
  for (let detAttempt = 0; detAttempt < 2 && !audit.passed && audit.patchInstructions.length > 0; detAttempt++) {
    console.log(
      `Loop 1 caught ${audit.violations.length} compliance item(s) after revision; running deterministic self-patch #${detAttempt + 1}...`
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

  // Run Adversarial Editorial Critic once deterministic checks pass (max 1 critic patch)
  let criticDecision = 'SKIPPED';
  let criticScore: number | null = null;
  if (audit.passed) {
    try {
      const criticVerdict = await AdversarialEditorialCriticAgent.reviewDraft({
        draft: revisedDraft,
        deterministicAudit: audit,
        memory,
      });
      criticDecision = criticVerdict.decision;
      criticScore = criticVerdict.overallScore;
      console.log(`Post-revision Adversarial Critic: ${criticDecision} (${criticScore}/100)`);

      if (criticVerdict.decision === 'PATCH_FIELDS' && criticVerdict.patchInstructions.length > 0) {
        console.log(`Applying 1 bounded Adversarial Critic patch (${criticVerdict.patchInstructions.length} instruction(s))...`);
        const criticPatched = await GuideDrafterAgent.patchGuideDraftFields(
          revisedDraft,
          criticVerdict.patchInstructions,
          memory,
          { strict: true, provider: providerOverride }
        );
        const postCriticAudit = AntiAiQualityGuard.auditLongFormGuideDraft(criticPatched.draft);
        // Monotonic quality guard: only adopt critic patch if it preserves deterministic compliance
        if (postCriticAudit.passed) {
          revisedDraft = criticPatched.draft;
          audit = postCriticAudit;
        } else {
          console.warn('Critic patch introduced deterministic violation(s); keeping clean pre-critic revised draft.');
        }
      }
    } catch (criticErr: any) {
      console.warn('[run-graph2-revise] Non-fatal Adversarial Critic error:', criticErr?.message || criticErr);
    }
  }

  // Render & run deterministic bundle + inline Markdown link verification (max 1 bounded self-heal pass)
  let bundle = GuideTsxRenderer.renderBundle(revisedDraft);
  let verifyResult = verifyRenderedGuideBundle(bundle, siteIndex);
  if (!verifyResult.passed && verifyResult.patchInstructions.length > 0) {
    console.log(
      `Bundle verifier caught ${verifyResult.errors.length} link/structure issue(s): ${verifyResult.errors.join(' | ')}; running bounded self-heal patch...`
    );
    const healed = await GuideDrafterAgent.patchGuideDraftFields(
      revisedDraft,
      verifyResult.patchInstructions,
      memory,
      { strict: true, provider: providerOverride }
    );
    revisedDraft = healed.draft;
    audit = AntiAiQualityGuard.auditLongFormGuideDraft(revisedDraft);
    bundle = GuideTsxRenderer.renderBundle(revisedDraft);
    verifyResult = verifyRenderedGuideBundle(bundle, siteIndex);
  }

  console.log(
    `Post-revision audit: passed=${audit.passed} verify_bundle=${verifyResult.passed} (checked ${verifyResult.checkedInternalLinks} links) authenticity=${audit.authenticityScore}/100 critic=${criticDecision}(${criticScore ?? 'N/A'}) words=${audit.wordCount} violations=${audit.violations.length}`
  );

  // Fail-closed gate: never silently write and push a revision that still fails critical compliance or link checks
  if (!audit.passed || !verifyResult.passed) {
    const criticalMsgs = audit.violations
      .filter((v) => v.severity === 'CRITICAL')
      .map((v) => `[${v.code}] ${v.message}`);
    const failureReasons = [...criticalMsgs, ...verifyResult.errors];
    const errMsg = `Revision failed quality/link gates after bounded self-patching: ${failureReasons.join(' | ') || `authenticity ${audit.authenticityScore}/100`}`;
    if (jobId) {
      await CockpitJobsService.failJob(jobId, errMsg, 'legal_gates');
    }
    throw new Error(errMsg);
  }

  const finalStats = getAiGatewayStats();
  const revisionSummary = buildRevisionDiffSummary(
    currentDraft,
    revisedDraft,
    rememberInPlaybook
  );
  console.log(
    `Revision diff summary: ${revisionSummary.wordsBefore} -> ${revisionSummary.wordsAfter} words (${revisionSummary.wordDelta >= 0 ? '+' : ''}${revisionSummary.wordDelta}), ${revisionSummary.changes.length} change(s)`
  );
  for (const c of revisionSummary.changes) {
    console.log(`  [${c.action.toUpperCase()}] ${c.area}: ${c.summary}`);
  }

  if (jobId) {
    const gateDeltaIn = Math.max(0, finalStats.promptTokens - statsAfterRevise.promptTokens);
    const gateDeltaOut = Math.max(0, finalStats.completionTokens - statsAfterRevise.completionTokens);
    const gateDeltaCacheRead = Math.max(0, finalStats.cacheReadTokens - statsAfterRevise.cacheReadTokens);
    const gateDeltaCacheCreate = Math.max(0, finalStats.cacheCreationTokens - statsAfterRevise.cacheCreationTokens);
    await CockpitJobsService.updateStep(jobId, 'legal_gates', {
      status: 'done',
      detail: `Authenticity ${audit.authenticityScore}/100 · Critic ${criticDecision} · ${audit.wordCount} words · ${verifyResult.checkedInternalLinks} links verified`,
      provider: providerUsed,
      tokensIn: gateDeltaIn || undefined,
      tokensOut: gateDeltaOut || undefined,
      cacheReadTokens: gateDeltaCacheRead || undefined,
      cacheCreationTokens: gateDeltaCacheCreate || undefined,
      metadata: {
        revisionSummary,
        draftSource,
        criticDecision,
        criticScore,
        checkedInternalLinks: verifyResult.checkedInternalLinks,
        promptCache: {
          cacheReadTokens: finalStats.cacheReadTokens,
          cacheCreationTokens: finalStats.cacheCreationTokens,
          cacheHitRatePct: finalStats.cacheHitRatePct,
        },
        ...(finalStats.providerAlerts.length > 0
          ? { providerAlerts: finalStats.providerAlerts }
          : {}),
      },
    });
  }

  GuideTsxRenderer.writeBundleToDisk(bundle);
  console.log(`Re-rendered ${bundle.pageRelativePath} & ${bundle.registryRelativePath}`);

  if (rememberInPlaybook) {
    const playbookPath = path.resolve('data/agent-memory/graph2/editorial-playbook.md');
    if (fs.existsSync(playbookPath)) {
      const dateTag = new Date().toISOString().slice(0, 10);
      const normalized = feedback.trim().replace(/—/g, '-').replace(/\s+/g, ' ');
      const maxLen = 380;
      let cleanNote = normalized;
      if (normalized.length > maxLen) {
        const slice = normalized.slice(0, maxLen);
        const sentenceCut = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('! '), slice.lastIndexOf('? '));
        if (sentenceCut >= Math.floor(maxLen * 0.55)) {
          cleanNote = slice.slice(0, sentenceCut + 1).trim();
        } else {
          const wordCut = slice.lastIndexOf(' ');
          cleanNote = `${(wordCut > 0 ? slice.slice(0, wordCut) : slice).trim().replace(/["'([{]+$/, '')}...`;
        }
      }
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
