/**
 * Graph 2 Loop 2 — Semantic `draft.json` Differ
 *
 * Compares the AI's original canonical `data/guides/<slug>.draft.json` against the
 * human-approved merged `draft.json` field-by-field so Loop 2 learns concrete
 * editorial preferences rather than noisy TSX formatting line counts.
 */

import type { GuideDraftDocument } from '../types';

export interface SemanticDraftDiffResult {
  mode: 'semantic_draft_json';
  distance: number;
  changedFields: string[];
  changedUnitCount: number;
  totalUnitCount: number;
  editorialLessons: string[];
}

function norm(text: string | null | undefined): string {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
}

function pctDeltaLabel(beforeLen: number, afterLen: number): string {
  if (beforeLen <= 0) return 'added';
  const pct = Math.round(((afterLen - beforeLen) / beforeLen) * 100);
  if (pct <= -15) return `shortened by ${Math.abs(pct)}%`;
  if (pct >= 15) return `expanded by ${pct}%`;
  return 'rewrote wording';
}

/**
 * Pure deterministic semantic diff between an original AI draft and a human-edited draft.
 */
export function compareGuideDrafts(
  original: Partial<GuideDraftDocument>,
  merged: Partial<GuideDraftDocument>,
  archetype?: string
): SemanticDraftDiffResult {
  const changedFields: string[] = [];
  const editorialLessons: string[] = [];
  let changedUnits = 0;
  let totalUnits = 0;

  const archTag = archetype ? ` (${archetype})` : '';

  // 1. Scalar framing fields (title, metaDescription, h1, answerFirstSummary)
  const scalarChecks: Array<{ key: keyof GuideDraftDocument; label: string }> = [
    { key: 'title', label: 'SEO title' },
    { key: 'metaDescription', label: 'meta description' },
    { key: 'h1', label: 'H1 heading' },
    { key: 'answerFirstSummary', label: 'answerFirstSummary' },
  ];

  for (const { key, label } of scalarChecks) {
    const a = norm(original[key] as string | undefined);
    const b = norm(merged[key] as string | undefined);
    totalUnits++;
    if (a !== b) {
      changedUnits++;
      changedFields.push(String(key));
      const delta = pctDeltaLabel(a.length, b.length);
      editorialLessons.push(
        `Human ${delta} in \`${label}\`${archTag}; calibrate future drafts to match this tighter framing.`
      );
    }
  }

  // 2. Key Takeaways
  const origTakeaways = (original.keyTakeaways || []).map(norm);
  const mergedTakeaways = (merged.keyTakeaways || []).map(norm);
  const maxTakeaways = Math.max(origTakeaways.length, mergedTakeaways.length);
  if (maxTakeaways > 0) {
    let takeawayChanges = 0;
    for (let i = 0; i < maxTakeaways; i++) {
      totalUnits++;
      if (origTakeaways[i] !== mergedTakeaways[i]) {
        changedUnits++;
        takeawayChanges++;
      }
    }
    if (takeawayChanges > 0) {
      changedFields.push('keyTakeaways');
      editorialLessons.push(
        `Human edited ${takeawayChanges} of ${maxTakeaways} \`keyTakeaways\` bullet(s)${archTag}.`
      );
    }
  }

  // 3. Body Sections
  const origSections = original.sections || [];
  const mergedSections = merged.sections || [];
  const maxSections = Math.max(origSections.length, mergedSections.length);
  if (maxSections > 0) {
    let sectionChanges = 0;
    for (let i = 0; i < maxSections; i++) {
      totalUnits++;
      const a = origSections[i] ? JSON.stringify(origSections[i]) : '';
      const b = mergedSections[i] ? JSON.stringify(mergedSections[i]) : '';
      if (a !== b) {
        changedUnits++;
        sectionChanges++;
      }
    }
    if (sectionChanges > 0) {
      changedFields.push('sections');
      editorialLessons.push(
        `Human revised ${sectionChanges} of ${maxSections} body section(s)${archTag}; preserve tighter statutory clarity and UK employee tone.`
      );
    }
  }

  // 4. FAQs
  const origFaqs = original.faqs || [];
  const mergedFaqs = merged.faqs || [];
  const maxFaqs = Math.max(origFaqs.length, mergedFaqs.length);
  if (maxFaqs > 0) {
    let faqChanges = 0;
    for (let i = 0; i < maxFaqs; i++) {
      totalUnits++;
      const aQ = norm(origFaqs[i]?.q);
      const aA = norm(origFaqs[i]?.a);
      const bQ = norm(mergedFaqs[i]?.q);
      const bA = norm(mergedFaqs[i]?.a);
      if (aQ !== bQ || aA !== bA) {
        changedUnits++;
        faqChanges++;
      }
    }
    if (faqChanges > 0) {
      changedFields.push('faqs');
      editorialLessons.push(
        `Human updated ${faqChanges} of ${maxFaqs} FAQ item(s)${archTag}; keep FAQ answers direct and answer-first.`
      );
    }
  }

  // 5. Internal Links & Embedded Tool
  const origLinks = JSON.stringify(original.internalLinks || []);
  const mergedLinks = JSON.stringify(merged.internalLinks || []);
  totalUnits++;
  if (origLinks !== mergedLinks) {
    changedUnits++;
    changedFields.push('internalLinks');
    editorialLessons.push(
      `Human adjusted \`internalLinks\`${archTag}; ensure links point to exact live UK routes with trailing slashes.`
    );
  }

  const distance =
    totalUnits > 0 ? Number(Math.min(1, changedUnits / totalUnits).toFixed(3)) : 0;

  return {
    mode: 'semantic_draft_json',
    distance,
    changedFields,
    changedUnitCount: changedUnits,
    totalUnitCount: totalUnits,
    editorialLessons,
  };
}
