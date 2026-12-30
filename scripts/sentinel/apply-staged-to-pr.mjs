#!/usr/bin/env node
/**
 * SettlementCheck Autonomous Auto-PR Applier
 * Reads validated LOW_RISK packages from `data/serp-actions/staging/latest-staged-actions.json`,
 * applies safe, allowlisted SEO/copy/internal-link improvements to source files,
 * and writes a structured action summary to `data/serp-actions/staging/latest-pr-summary.md`.
 *
 * Usage:
 *   node scripts/sentinel/apply-staged-to-pr.mjs
 *   node scripts/sentinel/apply-staged-to-pr.mjs --dry-run
 */

import fs from 'fs';
import path from 'path';

const DRY_RUN = process.argv.includes('--dry-run');
const STAGED_JSON_PATH = path.resolve('data/serp-actions/staging/latest-staged-actions.json');
const PR_SUMMARY_PATH = path.resolve('data/serp-actions/staging/latest-pr-summary.md');
const PR_SUMMARY_JSON_PATH = path.resolve('data/serp-actions/staging/latest-pr-summary.json');

// Only low-risk content/guide routes may be auto-edited by the PR bot.
// Core calculator logic, statutory rates, auth, APIs, and config are strictly excluded.
const ALLOWLIST_PREFIXES = ['app/guides/', 'app/sectors/', 'app/scenarios/'];
const PROTECTED_PATHS = [
  'app/page.tsx',
  'app/calculator/',
  'app/results/',
  'app/get-matched/',
  'app/api/',
  'lib/calculations.ts',
  'lib/statutory-rates.ts',
  'next.config.js',
];

function isAllowlistedFile(relPath) {
  const normalized = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (PROTECTED_PATHS.some((p) => normalized === p || normalized.startsWith(p))) {
    return false;
  }
  return ALLOWLIST_PREFIXES.some((prefix) => normalized.startsWith(prefix)) && normalized.endsWith('.tsx');
}

function normalizeTrailingSlash(url) {
  if (!url || url === '/') return '/';
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  const [pathname, hash] = url.split('#');
  const withSlash = pathname.endsWith('/') ? pathname : `${pathname}/`;
  return hash ? `${withSlash}#${hash}` : withSlash;
}

/**
 * Converts markdown links `[anchor](url)` to JSX `<Link href="url">anchor</Link>`
 * when inserting into a Next.js TSX file that imports `Link` from `next/link`.
 */
function toJsxProse(text, hasNextLinkImport) {
  return text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_match, anchor, rawUrl) => {
    const href = normalizeTrailingSlash(rawUrl.trim());
    if (hasNextLinkImport) {
      return `<Link href="${href}" className="text-coral underline hover:opacity-80">${anchor}</Link>`;
    }
    return `<a href="${href}" className="text-coral underline hover:opacity-80">${anchor}</a>`;
  });
}

function formatPageName(relPath) {
  const slug = relPath
    .replace(/^app\//, '')
    .replace(/\/?page\.tsx$/, '')
    .split('/')
    .pop();
  if (!slug || slug === 'app') return 'Home page';
  return slug
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function tryApplyInProseUpgrade(pkg) {
  const placement = pkg.inProsePlacement;
  if (!placement || !placement.targetFilePath || !placement.matchedExcerpt || !placement.replacementExcerpt) {
    return { status: 'SKIPPED_NO_ACTION', reason: 'No link update needed.' };
  }

  const relPath = placement.targetFilePath.replace(/\\/g, '/');
  const pageName = formatPageName(relPath);
  const absPath = path.resolve(relPath);
  if (!fs.existsSync(absPath)) {
    return { status: 'SKIPPED_NO_ACTION', reason: `Page "${pageName}" does not exist.` };
  }

  const content = fs.readFileSync(absPath, 'utf-8');
  const hasNextLink = /import\s+Link\s+from\s+['"]next\/link['"]/.test(content);
  const jsxReplacement = toJsxProse(placement.replacementExcerpt, hasNextLink);

  // Check deterministically if the target link or upgraded text is already live on the page
  const targetRoute = normalizeTrailingSlash(pkg.seoTechnicalBrief?.internalLinkGraph?.destinationRoute || '/');
  const linkAlreadyPresent =
    content.includes(jsxReplacement) ||
    content.includes(`href="${targetRoute}"`) ||
    content.includes(`href='${targetRoute}'`);

  const occurrences = content.split(placement.matchedExcerpt).length - 1;
  if (occurrences === 0) {
    // Nothing to edit, so there is nothing for a person to decide either.
    return linkAlreadyPresent
      ? { status: 'ALREADY_LIVE', reason: `"${pageName}" already links to "${targetRoute}".` }
      : { status: 'SKIPPED_NO_ACTION', reason: `No sentence on "${pageName}" suits this link.` };
  }
  if (!isAllowlistedFile(relPath)) {
    return {
      status: 'NEEDS_ATTENTION',
      reason: `Decide whether "${pageName}" should link to "${targetRoute}" with the words "${placement.anchorText}". This page is never edited automatically.`,
    };
  }
  if (occurrences > 1) {
    return {
      status: 'NEEDS_ATTENTION',
      reason: `On "${pageName}", the same sentence appears ${occurrences} times. Choose which one should link to "${targetRoute}".`,
    };
  }

  const updated = content.replace(placement.matchedExcerpt, jsxReplacement);

  if (!DRY_RUN) {
    fs.writeFileSync(absPath, updated, 'utf-8');
  }

  return {
    status: 'APPLIED',
    applied: true,
    file: relPath,
    type: 'Guide Link & Copy',
    detail: `Updated a sentence on the "${pageName}" guide so readers can click "${placement.anchorText}" to go straight to the calculator.`,
  };
}

function tryApplyMetadataUpgrade(pkg) {
  if (pkg.actuationScope === 'ADDITIVE_CONTENT_AND_LINKS') {
    return { applied: false, reason: 'Metadata overwrite blocked by ADDITIVE_CONTENT_AND_LINKS scope.' };
  }

  const canonical = pkg.seoTechnicalBrief?.targetCanonicalUrl;
  if (!canonical) {
    return { applied: false, reason: 'Missing targetCanonicalUrl.' };
  }

  let routePath = canonical.replace(/^https?:\/\/[^/]+/, '').replace(/^\/+|\/+$/g, '');
  const relPath = routePath ? `app/${routePath}/page.tsx` : 'app/page.tsx';

  if (!isAllowlistedFile(relPath)) {
    return { applied: false, reason: `Route \`${relPath}\` is outside the low-risk metadata allowlist.` };
  }

  const absPath = path.resolve(relPath);
  if (!fs.existsSync(absPath)) {
    return { applied: false, reason: `Route file \`${relPath}\` not found.` };
  }

  const newTitle = pkg.copyPackage?.calibratedTitle;
  const newDesc = pkg.copyPackage?.calibratedMetaDescription;
  // Mirrors SeoWorkflowOrchestrator.validateActionPackage (50-60 char title budget, engineering rule 7)
  if (!newTitle || !newDesc || newTitle.length < 50 || newTitle.length > 60 || newDesc.length > 160) {
    return { applied: false, reason: 'Calibrated title/description missing or outside the 50-60 char title / 160 char meta budget.' };
  }
  if (/[\u2014]/.test(newTitle) || /[\u2014]/.test(newDesc)) {
    return { applied: false, reason: 'Calibrated copy contains an em dash (brand rule).' };
  }

  let content = fs.readFileSync(absPath, 'utf-8');

  // Scope edits to the static `export const metadata = { ... };` block so page body titles are never touched.
  const blockStart = content.search(/export\s+const\s+metadata\b/);
  const blockEnd = blockStart >= 0 ? content.indexOf('\n};', blockStart) : -1;
  if (blockStart < 0 || blockEnd < 0) {
    return { applied: false, reason: `No static metadata block in \`${relPath}\` (dynamic generateMetadata?).` };
  }
  const before = content.slice(0, blockStart);
  const block = content.slice(blockStart, blockEnd);
  const after = content.slice(blockEnd);

  const escapeForSingleQuotes = (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const safeTitle = escapeForSingleQuotes(newTitle);
  const safeDesc = escapeForSingleQuotes(newDesc);

  // Update root, openGraph and twitter titles/descriptions together so snippets stay consistent.
  const titleRe = /(\b(?:title|absolute):\s*)(['"`])((?:(?!\2)[^\\]|\\.)*)\2/g;
  const descRe = /(\bdescription:\s*)(['"`])((?:(?!\2)[^\\]|\\.)*)\2/g;
  const updatedBlock = block
    .replace(titleRe, (m, prefix, _q, value) => (value === newTitle ? m : `${prefix}'${safeTitle}'`))
    .replace(descRe, (m, prefix, _q, value) => (value === newDesc ? m : `${prefix}'${safeDesc}'`));

  if (updatedBlock === block) {
    return { applied: false, reason: `Metadata in \`${relPath}\` already matches.` };
  }
  content = before + updatedBlock + after;

  if (!DRY_RUN) {
    fs.writeFileSync(absPath, content, 'utf-8');
  }

  return {
    applied: true,
    file: relPath,
    type: 'Google Search Headline & Summary',
    detail: `Updated Google search headline (${newTitle.length} chars) and 2-line Google summary (${newDesc.length} chars) for \`${relPath}\` (page layout unchanged).`,
  };
}

function main() {
  console.log('================================================================');
  console.log(` SettlementCheck Auto-PR Applier ${DRY_RUN ? '(DRY RUN)' : ''}`);
  console.log('================================================================\n');

  if (!fs.existsSync(STAGED_JSON_PATH)) {
    console.log('No staged actions file found at data/serp-actions/staging/latest-staged-actions.json.');
    process.exit(0);
  }

  const packages = JSON.parse(fs.readFileSync(STAGED_JSON_PATH, 'utf-8'));
  const appliedActions = [];
  const needsAttention = [];
  const alreadyUpToDate = [];
  const autoRejected = [];
  const optional = [];

  for (const pkg of packages) {
    const isValidated = pkg.status === 'VALIDATED';
    const isLowRisk = pkg.deploymentRisk === 'LOW_RISK';
    const isCompliant =
      pkg.statutoryAudit?.isCompliant === true &&
      pkg.statutoryAudit?.sraBoundaryPassed === true &&
      pkg.antiAiQuality?.isLowEffort === false;

    // Failed our own checks: dropped, never shown to a person as a decision.
    if (!isValidated || !isCompliant) {
      const issues = pkg.statutoryAudit?.issues ?? [];
      autoRejected.push({
        query: pkg.query,
        reason: issues.length > 0 ? issues.join(' ') : 'Failed the title, wording or link checks.',
      });
      continue;
    }
    if (!isLowRisk) {
      needsAttention.push({
        query: pkg.query,
        reason: 'Passed every check, but it is a bigger change than the system may make alone. Approve or reject it in the cockpit.',
      });
      continue;
    }

    // Provenance for the outcomes ledger (SOURCE_PR baseline recorded after merge)
    const provenance = {
      packageId: pkg.id,
      strategy: pkg.actionType,
      targetCanonicalUrl: pkg.seoTechnicalBrief?.targetCanonicalUrl,
    };

    const before = appliedActions.length + needsAttention.length;
    const proseRes = tryApplyInProseUpgrade(pkg);
    if (proseRes.status === 'APPLIED') {
      appliedActions.push({ query: pkg.query, priority: pkg.priority, ...provenance, ...proseRes });
    } else if (proseRes.status === 'ALREADY_LIVE') {
      alreadyUpToDate.push({ query: pkg.query, reason: proseRes.reason });
    } else if (proseRes.status === 'NEEDS_ATTENTION') {
      needsAttention.push({ query: pkg.query, reason: proseRes.reason });
    }

    const metaRes = tryApplyMetadataUpgrade(pkg);
    if (metaRes.applied) {
      appliedActions.push({ query: pkg.query, priority: pkg.priority, ...provenance, ...metaRes });
    }
    // Passed every check but could not be applied here: it waits in the cockpit, optional.
    if (appliedActions.length + needsAttention.length === before) {
      optional.push({ query: pkg.query });
    }
  }

  const timestamp = new Date().toISOString();
  const summaryLines = [
    `## Autonomous Sentinel Action Summary`,
    ``,
    `- **Run Timestamp (UTC):** ${timestamp}`,
    `- **Mode:** ${DRY_RUN ? 'Dry Run (no files modified)' : 'Auto-PR Branch'}`,
    `- **Packages Evaluated:** ${packages.length}`,
    `- **Updates Applied Automatically:** ${appliedActions.length}`,
    `- **Already Up to Date:** ${alreadyUpToDate.length}`,
    `- **Needs Your Decision:** ${needsAttention.length}`,
    `- **Dropped by Our Own Checks:** ${autoRejected.length}`,
    `- **Optional, Waiting in Cockpit:** ${optional.length}`,
    ``,
    `### Actions Applied`,
    appliedActions.length > 0
      ? appliedActions.map((a) => `- **${a.type} ("${a.query}")**: ${a.detail}`).join('\n')
      : `- No new website edits were needed today (everything is already up to date).`,
    ``,
    `### Needs Your Decision`,
    needsAttention.length > 0
      ? needsAttention.map((s) => `- **For "${s.query}"**: ${s.reason}`).join('\n')
      : `- Nothing.`,
    ``,
    `### Deterministic Quality Gates`,
    `- \`npm run verify\` (\`tsc\`, \`evals\`, \`audit:legal\`, \`audit:copy\`, \`audit:titles\`, \`check:links\`, \`lint:audit\`) must pass.`,
    ``,
  ];

  const summaryMd = summaryLines.join('\n');
  const structuredPrSummary = {
    runTimestamp: timestamp,
    packagesEvaluated: packages.length,
    appliedCount: appliedActions.length,
    alreadyUpToDateCount: alreadyUpToDate.length,
    needsAttentionCount: needsAttention.length,
    autoRejectedCount: autoRejected.length,
    optionalCount: optional.length,
    appliedActions,
    alreadyUpToDate,
    needsAttention,
    autoRejected,
    optional,
  };

  if (!DRY_RUN) {
    fs.writeFileSync(PR_SUMMARY_PATH, summaryMd, 'utf-8');
    fs.writeFileSync(PR_SUMMARY_JSON_PATH, JSON.stringify(structuredPrSummary, null, 2), 'utf-8');
  }

  console.log(summaryMd);
  console.log(`Summary ${DRY_RUN ? 'previewed' : `written to ${path.relative(process.cwd(), PR_SUMMARY_PATH)}`}.`);
}

main();
