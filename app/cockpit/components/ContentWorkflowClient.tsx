'use client';

/**
 * Content Workflow - 4-step plain-English visual journey + collapsible
 * 7-node technical pipeline (mirrors research-publisher-graph.ts).
 */

import React from 'react';
import VisualJourneyCard, {
  type BucketConnection,
  type JourneyStep,
} from './VisualJourneyCard';
import type { VisualWorkflowStage } from './VisualWorkflowDiagram';

const CONTENT_WORKFLOW_STAGES: VisualWorkflowStage[] = [
  {
    id: 'load_memory_and_queue',
    stepNumber: '1/7',
    title: 'Load memory & queue',
    subtitle: 'Reads Karpathy memory and seo_topic_queue',
    kind: 'code',
    reads: 'data/agent-memory/graph2 + seo_topic_queue + live site index',
    writes: 'Snapshot into parent state',
    handsOffTo: 'select_topics',
    plainEnglish:
      'Pure TypeScript (0 tokens). Picks up the playbook, the current queue, and the list of live routes so the dedupe step has everything it needs.',
  },
  {
    id: 'select_topics',
    stepNumber: '2/7',
    title: 'Select topics',
    subtitle: 'Picks up to 2 highest-priority queued topics',
    kind: 'code',
    reads: 'queueSnapshot + optional targetSlug',
    writes: 'selectedTopics[]',
    handsOffTo: 'topic_publisher_subgraph (fan-out) or stage_pr',
    plainEnglish:
      'Deterministic pick: the top queued slug by priority_score, or an explicit slug when triggered from the cockpit. Hard-capped at 2 guides per run.',
  },
  {
    id: 'dedupe_check',
    stepNumber: '3/7',
    title: 'Dedupe check',
    subtitle: 'Cannibalisation guard before any LLM spend',
    kind: 'code',
    reads: 'live site index + queueSnapshot + draft folder',
    writes: 'PROCEED_NEW_GUIDE, REDIRECT_TO_G1_ADDITIVE, or SKIP',
    handsOffTo: 'research_topic (or reject_or_redirect_topic)',
    plainEnglish:
      'Pure TypeScript. If token overlap with an existing live route is >=0.72, the topic is kicked back to Graph 1 as an additive FAQ and the slug is suppressed for 60 days.',
  },
  {
    id: 'research_topic',
    stepNumber: '4/7',
    title: 'Research topic',
    subtitle: 'GOV.UK statute + HMRC grounding',
    kind: 'llm',
    reads: 'GOV.UK Search + HMRC EIM + statute pack',
    writes: 'GuideResearchBrief',
    handsOffTo: 'draft_guide',
    plainEnglish:
      'LLM call grounded in legislation.gov.uk and HMRC EIM. Produces a brief tied to the April 2026 statutory caps.',
  },
  {
    id: 'draft_guide',
    stepNumber: '5/7',
    title: 'Draft guide',
    subtitle: 'Writes UK guide + FAQs',
    kind: 'llm',
    reads: 'GuideResearchBrief + playbook',
    writes: 'GuideDraftDocument',
    handsOffTo: 'compliance_and_critic_gate',
    plainEnglish:
      'LLM call. Writes a 900 to 1,400 word Answer-First UK guide with zero em dashes, zero US terms, and zero fabricated statistics.',
  },
  {
    id: 'compliance_and_critic_gate',
    stepNumber: '6/7',
    title: 'Compliance & critic gate',
    subtitle: 'Deterministic checks then adversarial critic',
    kind: 'code',
    reads: 'GuideDraftDocument',
    writes: 'APPROVE, PATCH_FIELDS (Loop 1 up to 2 retries), or REJECT_TOPIC',
    handsOffTo: 'render_bundle or patch_draft_fields',
    plainEnglish:
      'Runs the SRA, CAP code, anti-AI-quality and statutory checks first (0 tokens). The adversarial critic only runs when deterministic checks pass. A failed gate asks for a surgical patch, not a full rewrite.',
  },
  {
    id: 'human_signoff_gate',
    stepNumber: '7/7',
    title: 'Human sign-off',
    subtitle: 'Preview, then approve or reject',
    kind: 'human',
    reads: 'Vercel preview + READY_FOR_PR outcomes',
    writes: 'needs-human-signoff PR + Day 0 cohort on merge',
    handsOffTo: 'content.published handshake to SEO',
    plainEnglish:
      'Nothing goes live without your click. Approving opens the PR with the needs-human-signoff label; merging it triggers Day 0 baseline capture. The content.published handshake is sent earlier, when the draft is ready. A daily SEO job then checks that the guide is being tracked once it is live.',
  },
];

const CONTENT_JOURNEY_STEPS: JourneyStep[] = [
  {
    number: '1',
    title: 'Pick top topic',
    shortCue: 'Selects the highest-demand topic and checks it is not a duplicate.',
    actor: 'Automatic',
    whatHappens:
      'Every Monday and Thursday at 07:00 UTC (or when you click Draft now), the system picks up to 2 top-priority topics from your Topic Queue and compares them against every live page on your site.',
    whyItProtectsYou:
      'If a topic overlaps heavily with an existing guide, it stops before spending AI tokens and redirects it to SEO as a small FAQ addition instead of creating competing pages.',
    realExample:
      'Picks "settlement agreement notice pay tax" from the queue, confirms no existing guide covers it, and passes it to research.',
    technicalNodes: 'Nodes 1 to 3 (Load queue, Select topics, Dedupe check)',
  },
  {
    number: '2',
    title: 'Research UK law & draft',
    shortCue: 'Grounds the guide in GOV.UK & HMRC rules, then writes a clear UK draft.',
    actor: 'AI + Safety rules',
    whatHappens:
      'A research step checks legislation.gov.uk and HMRC Employment Income Manual guidance, then a writer drafts a clear, empathetic 900 to 1,400 word UK guide with worked examples and FAQs.',
    whyItProtectsYou:
      'Every statutory figure is tied to April 2026 UK rates (such as the £751/week GB cap and £30,000 tax exemption), with zero US terminology and zero invented statistics.',
    realExample:
      'Drafts an Answer-First guide explaining PENP notice tax rules with a realistic UK redundancy example.',
    technicalNodes: 'Nodes 4 to 5 (Research topic, Draft guide)',
  },
  {
    number: '3',
    title: 'Compliance & legal checks',
    shortCue: 'Verifies SRA, FCA, brand voice, and statutory accuracy before you see it.',
    actor: 'Automatic',
    whatHappens:
      'Automated checks scan the draft for banned buzzwords, em dashes, legal accuracy, and SRA/CAP compliance. If anything fails, it patches the exact field automatically (up to 2 retries).',
    whyItProtectsYou:
      'You never waste time editing low-quality or non-compliant drafts. Only drafts that pass both hard-coded checks and an independent reviewer reach your inbox.',
    realExample:
      'Catches an outdated figure or stiff phrasing, fixes it automatically, and prepares a live Vercel preview link.',
    technicalNodes: 'Node 6 (Compliance & critic gate)',
  },
  {
    number: '4',
    title: 'Preview & publish',
    shortCue: 'You inspect the live preview page and decide whether to publish.',
    actor: 'You decide',
    highlight: true,
    whatHappens:
      'The finished draft appears in Sign-Off with a real preview URL. Clicking Approve & Publish deploys it live and starts Day 0 Google tracking automatically.',
    whyItProtectsYou:
      'Nothing goes live on settlementcheck.co.uk without your sign-off. You can also request revisions or decline a topic.',
    realExample:
      'You check the preview, click Approve & Publish, and the guide goes live with Day 7/14/28 Google tracking.',
    technicalNodes: 'Node 7 (Human sign-off & Day 0 baseline)',
    cta: { label: 'Open Sign-Off queue →', href: '/cockpit/content/' },
  },
];

const CONTENT_CONNECTIONS: BucketConnection[] = [
  {
    direction: 'Receives from SEO',
    title: 'Missing guide topics',
    detail: 'Searches with real UK demand but no matching page arrive in your Topic Queue automatically.',
    href: '/cockpit/content/queue/',
  },
  {
    direction: 'Sends to SEO',
    title: 'Newly published guides',
    detail: 'Starts Day 0 Google tracking and hands guides over to SEO Outcomes at Day 28.',
    href: '/cockpit/seo/outcomes/',
  },
  {
    direction: 'Reads from System',
    title: 'Editorial rules & lessons',
    detail: 'Uses your saved brand rules and legal compliance lessons on every draft.',
    href: '/cockpit/system/memory/',
  },
];

export default function ContentWorkflowClient() {
  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[#A64120]">
          Content · How It Works
        </span>
        <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#0B1F3A]">
          Content Workflow
        </h1>
        <p className="text-xs sm:text-sm text-[#475569]">
          How a queued UK topic turns into a legally checked, previewable guide waiting for your approval.
        </p>
      </header>

      <VisualJourneyCard
        heading="From topic idea to live UK guide"
        scheduleNote="Runs Mon & Thu at 07:00 UTC (or on demand)"
        steps={CONTENT_JOURNEY_STEPS}
        connections={CONTENT_CONNECTIONS}
        technicalDiagram={{
          toggleLabel: 'technical pipeline (7 engineering nodes)',
          heading: 'Research-publisher graph',
          subheading: 'Parent graph (nodes 1 to 2 and 7) with per-topic drafting subgraph (nodes 3 to 6).',
          stages: CONTENT_WORKFLOW_STAGES,
        }}
      />
    </div>
  );
}
