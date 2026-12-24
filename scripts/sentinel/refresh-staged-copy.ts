#!/usr/bin/env tsx
/**
 * Rewrites descriptions, FAQs and in-prose snippets in
 * data/serp-actions/staging/latest-staged-actions.json AND in the Supabase
 * seo_autonomous_actions table for any VALIDATED / STAGED / PENDING_* row,
 * using the current ConversionCopywriterAgent deterministic topic router.
 *
 * Use after a copywriter change so the cockpit shows the new copy without
 * re-running the GSC/LLM pipeline.
 *
 * Usage:
 *   npx tsx scripts/sentinel/refresh-staged-copy.ts            // JSON + Supabase
 *   npx tsx scripts/sentinel/refresh-staged-copy.ts --json-only
 *   npx tsx scripts/sentinel/refresh-staged-copy.ts --dry-run  // no writes
 */

import fs from 'fs';
import path from 'path';
import { createClient } from '@supabase/supabase-js';
import { ConversionCopywriterAgent } from '../../lib/agentic-engine/agents/conversion-copywriter-agent';
import { STATUTORY_RATES_2026_27 } from '../../lib/statutory-rates';

const STAGED_PATH = path.resolve('data/serp-actions/staging/latest-staged-actions.json');
const REFRESHABLE_STATUSES = ['STAGED', 'VALIDATED', 'PENDING_REVIEW', 'PENDING_ADVERSARIAL_REVIEW', 'PENDING_ACTUATION'];

function loadLocalEnv(): void {
  const envPath = path.resolve('.env.local');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf-8');
  const regex = /^\s*([\w.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^#\r\n]+))/gm;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(content)) !== null) {
    const key = m[1];
    const val = m[2] ?? m[3] ?? (m[4] ?? '').trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

function craft(query: string, dest: string, intent: string | undefined) {
  const weeklyCap = STATUTORY_RATES_2026_27.weeklyCapGB;
  const taxFree = STATUTORY_RATES_2026_27.taxFreeLimit;
  const meta = ConversionCopywriterAgent.craftCalibratedMetaDescription(query, weeklyCap, taxFree, intent, dest);
  const faq = ConversionCopywriterAgent.craftAnswerFirstFaq(query, intent, weeklyCap, taxFree, dest);
  return { meta, faq };
}

function refreshJson(dryRun: boolean): void {
  if (!fs.existsSync(STAGED_PATH)) {
    console.warn(`[refresh-staged-copy] staging file not found: ${STAGED_PATH} (skipping JSON refresh).`);
    return;
  }
  const raw = fs.readFileSync(STAGED_PATH, 'utf-8');
  const packages = JSON.parse(raw) as any[];

  let updated = 0;
  for (const pkg of packages) {
    const brief = pkg.seoTechnicalBrief;
    const copy = pkg.copyPackage;
    if (!brief || !copy) continue;

    const query = brief.query as string;
    const canonical = (brief.targetCanonicalUrl as string) || '';
    const dest =
      (brief.internalLinkGraph?.destinationRoute as string) ||
      canonical.replace(/^https?:\/\/[^/]+/, '') ||
      '/';
    const intent = brief.searchIntent as string | undefined;
    const { meta, faq } = craft(query, dest, intent);

    const oldMeta = copy.calibratedMetaDescription;
    copy.calibratedMetaDescription = meta;
    copy.answerFirstFaq = {
      question: faq.question,
      answer: faq.answer,
      characterCount: faq.answer.length,
    };
    if (copy.contextualInternalLinkBlock) {
      const linkTarget = copy.contextualInternalLinkBlock.targetRoute || '/calculator/';
      copy.contextualInternalLinkBlock.surroundingText = `Check where you stand with our [${query}](${linkTarget}) before signing.`;
    }

    if (oldMeta !== meta) updated++;
    console.log(`[refresh-json] ${dest} :: ${query}`);
    console.log(`              meta (${meta.length}c): ${meta}`);
    console.log(`              faq  : ${faq.question}`);
  }

  if (!dryRun) {
    fs.writeFileSync(STAGED_PATH, JSON.stringify(packages, null, 2) + '\n', 'utf-8');
  }
  console.log(`\n[refresh-staged-copy] JSON: rewrote ${updated} of ${packages.length} meta descriptions${dryRun ? ' (dry-run)' : ''}.`);
}

async function refreshSupabase(dryRun: boolean): Promise<void> {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.warn('[refresh-staged-copy] SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set; skipping Supabase.');
    return;
  }
  const supabase = createClient(url, key, { auth: { persistSession: false } });

  const { data, error } = await supabase
    .from('seo_autonomous_actions')
    .select('id, query, status, target_canonical_url, seo_brief, copy_package, contextual_link_snippet')
    .in('status', REFRESHABLE_STATUSES);
  if (error) {
    console.error('[refresh-staged-copy] Supabase select failed:', error.message);
    return;
  }
  if (!data || data.length === 0) {
    console.log('[refresh-staged-copy] Supabase: no refreshable rows found.');
    return;
  }

  console.log(`\n[refresh-staged-copy] Supabase: refreshing ${data.length} row(s)...`);
  let written = 0;
  let counterRewrites = 0;
  for (const row of data) {
    const brief = ((row as any).seo_brief || {}) as any;
    const copyPackage = ((row as any).copy_package || {}) as any;
    const query = row.query as string;
    const canonical = (row.target_canonical_url as string) || '';
    const dest =
      (brief?.internalLinkGraph?.destinationRoute as string) ||
      canonical.replace(/^https?:\/\/[^/]+/, '') ||
      '/';
    const intent = brief?.searchIntent as string | undefined;
    const { meta, faq } = craft(query, dest, intent);

    const linkTarget = copyPackage?.contextualInternalLinkBlock?.targetRoute || '/calculator/';
    const snippet = `Check where you stand with our [${query}](${linkTarget}) before signing.`;

    // Keep the copy_package jsonb consistent with the top-level columns.
    const newCopyPackage = {
      ...copyPackage,
      calibratedMetaDescription: meta,
      answerFirstFaq: {
        ...(copyPackage?.answerFirstFaq || {}),
        question: faq.question,
        answer: faq.answer,
        characterCount: faq.answer.length,
      },
      contextualInternalLinkBlock: copyPackage?.contextualInternalLinkBlock
        ? { ...copyPackage.contextualInternalLinkBlock, surroundingText: snippet }
        : copyPackage?.contextualInternalLinkBlock,
    };

    // Rewrite the adversarial critic's counter-proposal inside seo_brief so the
    // cockpit's "Safer version" preview shows topic-tailored copy, not the stale
    // generic template. The critic's own title and scope are left as-is; only the
    // meta description, FAQ and link snippet are regenerated.
    let newBrief = brief;
    const cp = brief?.adversarialReview?.counterProposal;
    if (cp && typeof cp === 'object') {
      newBrief = {
        ...brief,
        adversarialReview: {
          ...brief.adversarialReview,
          counterProposal: {
            ...cp,
            calibratedMetaDescription: meta,
            faqQuestion: faq.question,
            faqAnswer: faq.answer,
            contextualLinkSnippet: snippet,
          },
        },
      };
      counterRewrites++;
    }

    console.log(`  [${row.status}] ${row.id} :: ${query} -> (${meta.length}c) ${meta.slice(0, 80)}...`);
    if (dryRun) continue;

    const { error: upErr } = await supabase
      .from('seo_autonomous_actions')
      .update({
        calibrated_meta_description: meta,
        faq_question: faq.question,
        faq_answer: faq.answer,
        contextual_link_snippet: snippet,
        copy_package: newCopyPackage,
        seo_brief: newBrief,
        updated_at: new Date().toISOString(),
      })
      .eq('id', row.id);
    if (upErr) {
      console.error(`    ! update failed: ${upErr.message}`);
    } else {
      written++;
    }
  }
  console.log(
    `[refresh-staged-copy] Supabase: wrote ${written} row(s) (${counterRewrites} counter-proposals rewritten)${dryRun ? ' (dry-run)' : ''}.`,
  );
}

async function main(): Promise<void> {
  loadLocalEnv();
  const dryRun = process.argv.includes('--dry-run');
  const jsonOnly = process.argv.includes('--json-only');

  refreshJson(dryRun);
  if (!jsonOnly) {
    await refreshSupabase(dryRun);
  }
}

main().catch(err => {
  console.error('[refresh-staged-copy] fatal:', err);
  process.exit(1);
});
