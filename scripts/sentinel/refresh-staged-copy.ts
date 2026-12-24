#!/usr/bin/env tsx
/**
 * Rewrites descriptions, FAQs and in-prose snippets in
 * data/serp-actions/staging/latest-staged-actions.json using the current
 * ConversionCopywriterAgent deterministic topic router.
 *
 * Use after a copywriter change so the cockpit shows the new copy without
 * re-running the GSC/LLM pipeline.
 */

import fs from 'fs';
import path from 'path';
import { ConversionCopywriterAgent } from '../../lib/agentic-engine/agents/conversion-copywriter-agent';
import { STATUTORY_RATES_2026_27 } from '../../lib/statutory-rates';

const STAGED_PATH = path.resolve('data/serp-actions/staging/latest-staged-actions.json');

function run(): void {
  if (!fs.existsSync(STAGED_PATH)) {
    console.error(`[refresh-staged-copy] staging file not found: ${STAGED_PATH}`);
    process.exit(1);
  }

  const raw = fs.readFileSync(STAGED_PATH, 'utf-8');
  const packages = JSON.parse(raw) as any[];

  const weeklyCap = STATUTORY_RATES_2026_27.weeklyCapGB;
  const taxFree = STATUTORY_RATES_2026_27.taxFreeLimit;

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

    const oldMeta = copy.calibratedMetaDescription;
    const newMeta = ConversionCopywriterAgent.craftCalibratedMetaDescription(
      query,
      weeklyCap,
      taxFree,
      intent,
      dest,
    );
    const newFaq = ConversionCopywriterAgent.craftAnswerFirstFaq(
      query,
      intent,
      weeklyCap,
      taxFree,
      dest,
    );

    copy.calibratedMetaDescription = newMeta;
    copy.answerFirstFaq = {
      question: newFaq.question,
      answer: newFaq.answer,
      characterCount: newFaq.answer.length,
    };

    if (copy.contextualInternalLinkBlock) {
      const linkTarget = copy.contextualInternalLinkBlock.targetRoute || '/calculator/';
      copy.contextualInternalLinkBlock.surroundingText =
        `Check where you stand with our [${query}](${linkTarget}) before signing.`;
    }

    if (oldMeta !== newMeta) updated++;
    console.log(`[refresh] ${dest} :: ${query}`);
    console.log(`         meta (${newMeta.length}c): ${newMeta}`);
    console.log(`         faq  : ${newFaq.question}`);
  }

  fs.writeFileSync(STAGED_PATH, JSON.stringify(packages, null, 2) + '\n', 'utf-8');
  console.log(`\n[refresh-staged-copy] rewrote ${updated} of ${packages.length} meta descriptions.`);
}

run();
